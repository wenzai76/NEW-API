package service

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/transform"
)

type QQProfile struct {
	Number string
	Name   string
	Avatar string
}

func FetchQQProfile(qqNumber string) (*QQProfile, error) {
	qqNumber = strings.TrimSpace(qqNumber)
	if qqNumber == "" {
		return nil, errors.New("qq number is empty")
	}

	// Default fallback profile to avoid hard-blocking registration
	// when upstream QQ endpoints are unstable or blocked.
	fallback := &QQProfile{
		Number: qqNumber,
		Name:   qqNumber,
		Avatar: buildQQAvatarURL(qqNumber),
	}

	client := GetHttpClient()
	if client == nil {
		client = &http.Client{}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()

	endpoints := []string{
		fmt.Sprintf("https://users.qzone.qq.com/fcg-bin/cgi_get_portrait.fcg?uins=%s&get_nick=1", qqNumber),
		fmt.Sprintf("https://r.qzone.qq.com/fcg-bin/cgi_get_portrait.fcg?uins=%s&get_nick=1", qqNumber),
		fmt.Sprintf("https://users.qzone.qq.com/fcg-bin/cgi_get_portrait.fcg?uins=%s", qqNumber),
		fmt.Sprintf("https://r.qzone.qq.com/fcg-bin/cgi_get_portrait.fcg?uins=%s", qqNumber),
	}

	var lastErr error
	for _, endpoint := range endpoints {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		if err != nil {
			lastErr = err
			continue
		}
		req.Header.Set("User-Agent", "Mozilla/5.0 (new-api)")
		req.Header.Set("Referer", "https://qzone.qq.com/")

		resp, err := client.Do(req)
		if err != nil {
			lastErr = err
			continue
		}

		bodyBytes, readErr := io.ReadAll(resp.Body)
		resp.Body.Close()
		if readErr != nil {
			lastErr = readErr
			continue
		}
		if resp.StatusCode != http.StatusOK {
			lastErr = fmt.Errorf("qq profile status code: %d", resp.StatusCode)
			continue
		}

		name, parseErr := parseQQNickname(bodyBytes, qqNumber)
		if parseErr != nil {
			lastErr = parseErr
			continue
		}
		if name != "" {
			fallback.Name = name
			return fallback, nil
		}
	}

	// Return fallback profile instead of hard failure.
	// This prevents valid QQ users from being blocked by temporary upstream errors.
	if lastErr != nil {
		return fallback, nil
	}
	return fallback, nil
}

func buildQQAvatarURL(qqNumber string) string {
	return fmt.Sprintf("https://q.qlogo.cn/headimg_dl?dst_uin=%s&spec=640&img_type=jpg", qqNumber)
}

func parseQQNickname(rawBytes []byte, qqNumber string) (string, error) {
	candidates := decodeQQResponseCandidates(rawBytes)
	if len(candidates) == 0 {
		return "", errors.New("empty qq profile response")
	}

	var lastErr error
	for _, raw := range candidates {
		name, err := parseQQNicknameFromRaw(raw, qqNumber)
		if err == nil && name != "" {
			return name, nil
		}
		if err != nil {
			lastErr = err
		}
	}
	if lastErr == nil {
		lastErr = errors.New("qq nickname not found")
	}
	return "", lastErr
}

func decodeQQResponseCandidates(rawBytes []byte) []string {
	result := make([]string, 0, 2)
	utf8Text := strings.TrimSpace(string(rawBytes))
	if utf8Text != "" {
		result = append(result, utf8Text)
	}

	gbReader := transform.NewReader(bytes.NewReader(rawBytes), simplifiedchinese.GB18030.NewDecoder())
	gbBytes, err := io.ReadAll(gbReader)
	if err == nil {
		gbText := strings.TrimSpace(string(gbBytes))
		if gbText != "" && gbText != utf8Text {
			result = append(result, gbText)
		}
	}
	return result
}

func parseQQNicknameFromRaw(raw string, qqNumber string) (string, error) {
	raw = strings.TrimSpace(raw)
	start := strings.Index(raw, "(")
	end := strings.LastIndex(raw, ")")
	if start == -1 || end == -1 || end <= start {
		return "", errors.New("invalid qq profile response")
	}

	payloadText := strings.TrimSpace(raw[start+1 : end])
	if payloadText == "" {
		return "", errors.New("empty qq profile payload")
	}

	var payload any
	if err := json.Unmarshal([]byte(payloadText), &payload); err != nil {
		return "", err
	}

	if payloadMap, ok := payload.(map[string]any); ok {
		if name := findNicknameByQQKey(payloadMap, qqNumber); name != "" {
			return name, nil
		}
	}

	name := findNicknameInPayload(payload, qqNumber)
	if name == "" {
		return "", errors.New("qq nickname not found")
	}
	return name, nil
}

func isLikelyNickname(s string, qqNumber string) bool {
	s = strings.TrimSpace(s)
	if s == "" {
		return false
	}
	lower := strings.ToLower(s)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
		return false
	}
	// Filter out fields that are obviously not names.
	if s == qqNumber || strings.Contains(lower, "portrait") || strings.Contains(lower, "qlogo") {
		return false
	}

	// Common garbage case from wrong decode path: single non-ASCII latin letter.
	if utf8.RuneCountInString(s) == 1 {
		r, _ := utf8.DecodeRuneInString(s)
		if unicode.In(r, unicode.Latin) && r > 127 {
			return false
		}
	}
	return true
}

func findNicknameByQQKey(payload map[string]any, qqNumber string) string {
	value, ok := payload[qqNumber]
	if !ok {
		return ""
	}
	items, ok := value.([]any)
	if !ok {
		return ""
	}

	// For portraitCallBack payload, nickname is usually at index 6.
	if len(items) > 6 {
		if s, ok := items[6].(string); ok && isLikelyNickname(s, qqNumber) {
			return strings.TrimSpace(s)
		}
	}

	for _, item := range items {
		if s, ok := item.(string); ok && isLikelyNickname(s, qqNumber) {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

func findNicknameInPayload(payload any, qqNumber string) string {
	var walk func(v any) string
	walk = func(v any) string {
		switch val := v.(type) {
		case string:
			if isLikelyNickname(val, qqNumber) {
				return strings.TrimSpace(val)
			}
			return ""
		case []any:
			for _, item := range val {
				if got := walk(item); got != "" {
					return got
				}
			}
			return ""
		case map[string]any:
			// Prioritize commonly used nickname keys.
			for _, key := range []string{"nickname", "nick", "name"} {
				if item, ok := val[key]; ok {
					if got := walk(item); got != "" {
						return got
					}
				}
			}
			for _, item := range val {
				if got := walk(item); got != "" {
					return got
				}
			}
			return ""
		default:
			return ""
		}
	}

	if got := walk(payload); got != "" {
		return got
	}
	return ""
}

// BuildQQProfileFallback returns a safe profile that does not depend on upstream QQ endpoint.
func BuildQQProfileFallback(qqNumber string) *QQProfile {
	qqNumber = strings.TrimSpace(qqNumber)
	return &QQProfile{
		Number: qqNumber,
		Name:   qqNumber,
		Avatar: buildQQAvatarURL(qqNumber),
	}
}
