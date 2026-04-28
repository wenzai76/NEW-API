package controller

import (
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/url"
	"sort"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/QuantumNous/new-api/types"
	"github.com/gin-gonic/gin"
)

const (
	image2OptionAllowedTokenGroups = "Image2AllowedTokenGroups"
	image2OptionDefaultModel       = "Image2DefaultModel"
	image2FallbackDefaultModel     = "gpt-image-2"
	image2MaxReferenceImages       = 16
	image2MaxReferenceImageBytes   = int64(25 * 1024 * 1024)
)

type image2TokenItem struct {
	Id             int    `json:"id"`
	Name           string `json:"name"`
	Group          string `json:"group"`
	EffectiveGroup string `json:"effective_group"`
	ExpiredTime    int64  `json:"expired_time"`
	RemainQuota    int    `json:"remain_quota"`
	UnlimitedQuota bool   `json:"unlimited_quota"`
}

func GetImage2Config(c *gin.Context) {
	_, allowedGroupsList := getImage2AllowedGroups()
	defaultModel := getImage2DefaultModel()
	common.ApiSuccess(c, gin.H{
		"enabled":              common.Image2Enabled,
		"default_model":        defaultModel,
		"allowed_token_groups": allowedGroupsList,
	})
}

func GetImage2Tokens(c *gin.Context) {
	if !common.Image2Enabled {
		common.ApiErrorMsg(c, "Image2 is disabled")
		return
	}

	userId := c.GetInt("id")
	userCache, err := model.GetUserCache(userId)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if userCache.Status != common.UserStatusEnabled {
		common.ApiErrorMsg(c, "user is disabled")
		return
	}

	total, err := model.CountUserTokens(userId)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	fetchCount := int(total)
	if fetchCount <= 0 {
		fetchCount = 1
	}
	if fetchCount > 5000 {
		fetchCount = 5000
	}
	tokens, err := model.GetAllUserTokens(userId, 0, fetchCount)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	allowedGroupsSet, allowedGroupsList := getImage2AllowedGroups()
	now := common.GetTimestamp()
	items := make([]*image2TokenItem, 0, len(tokens))

	for _, token := range tokens {
		if token == nil {
			continue
		}
		if token.Status != common.TokenStatusEnabled {
			continue
		}
		if token.ExpiredTime != -1 && token.ExpiredTime > 0 && token.ExpiredTime < now {
			continue
		}
		if !token.UnlimitedQuota && token.RemainQuota <= 0 {
			continue
		}
		effectiveGroup := getEffectiveTokenGroup(token, userCache.Group)
		if !isAllowedGroup(allowedGroupsSet, effectiveGroup) {
			continue
		}
		items = append(items, &image2TokenItem{
			Id:             token.Id,
			Name:           token.Name,
			Group:          token.Group,
			EffectiveGroup: effectiveGroup,
			ExpiredTime:    token.ExpiredTime,
			RemainQuota:    token.RemainQuota,
			UnlimitedQuota: token.UnlimitedQuota,
		})
	}

	if len(items) == 0 {
		autoToken, err := ensureImage2AutoToken(userId, userCache, allowedGroupsSet, allowedGroupsList)
		if err != nil {
			common.ApiErrorMsg(c, fmt.Sprintf("no usable Image2 token found and auto-create failed: %v", err))
			return
		}
		effectiveGroup := getEffectiveTokenGroup(autoToken, userCache.Group)
		items = append(items, &image2TokenItem{
			Id:             autoToken.Id,
			Name:           autoToken.Name,
			Group:          autoToken.Group,
			EffectiveGroup: effectiveGroup,
			ExpiredTime:    autoToken.ExpiredTime,
			RemainQuota:    autoToken.RemainQuota,
			UnlimitedQuota: autoToken.UnlimitedQuota,
		})
	}

	common.ApiSuccess(c, gin.H{
		"tokens":               items,
		"default_model":        getImage2DefaultModel(),
		"allowed_token_groups": allowedGroupsList,
	})
}
func GenerateImage2(c *gin.Context) {
	if !common.Image2Enabled {
		common.ApiErrorMsg(c, "Image2 is disabled")
		return
	}

	var requestPayload map[string]any
	if err := common.UnmarshalBodyReusable(c, &requestPayload); err != nil {
		common.ApiErrorMsg(c, "invalid request payload")
		return
	}

	tokenId, err := parseTokenId(requestPayload["token_id"])
	if err != nil || tokenId <= 0 {
		common.ApiErrorMsg(c, "invalid token_id")
		return
	}
	delete(requestPayload, "token_id")

	if !hasNonEmptyString(requestPayload, "model") {
		requestPayload["model"] = getImage2DefaultModel()
	}
	modelName := parseImage2ModelValue(requestPayload["model"])
	if modelName == "" {
		modelName = getImage2DefaultModel()
		requestPayload["model"] = modelName
	}

	requestBytes, err := common.Marshal(requestPayload)
	if err != nil {
		common.ApiErrorMsg(c, "failed to build request payload")
		return
	}

	// Replace request body storage so Relay reads payload without token_id.
	common.CleanupBodyStorage(c)
	newStorage, err := common.CreateBodyStorage(requestBytes)
	if err != nil {
		common.ApiErrorMsg(c, "failed to prepare request body")
		return
	}
	c.Set(common.KeyBodyStorage, newStorage)
	c.Request.Body = io.NopCloser(newStorage)
	c.Request.ContentLength = int64(len(requestBytes))
	c.Request.Header.Set("Content-Type", "application/json")

	userId := c.GetInt("id")
	token, err := model.GetTokenByIds(tokenId, userId)
	if err != nil {
		common.ApiErrorMsg(c, "token not found or not owned by current user")
		return
	}
	if err := validateImage2Token(token); err != nil {
		common.ApiError(c, err)
		return
	}

	userCache, err := model.GetUserCache(userId)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if userCache.Status != common.UserStatusEnabled {
		common.ApiErrorMsg(c, "user is disabled")
		return
	}

	allowedGroupsSet, _ := getImage2AllowedGroups()
	effectiveGroup := getEffectiveTokenGroup(token, userCache.Group)
	if !isAllowedGroup(allowedGroupsSet, effectiveGroup) {
		common.ApiErrorMsg(c, "token group is not allowed for Image2")
		return
	}

	if err = setupImage2TokenContext(c, userCache, token); err != nil {
		common.ApiError(c, err)
		return
	}
	if err = prepareImage2RelayContext(c, modelName); err != nil {
		common.ApiError(c, err)
		return
	}

	c.Set("relay_mode", relayconstant.RelayModeImagesGenerations)
	c.Request.URL.Path = "/v1/images/generations"
	c.Request.URL.RawPath = ""
	c.Request.URL.RawQuery = ""
	c.Request.URL.ForceQuery = false
	c.Request.RequestURI = "/v1/images/generations"

	Relay(c, types.RelayFormatOpenAIImage)
}
func EditImage2(c *gin.Context) {
	if !common.Image2Enabled {
		common.ApiErrorMsg(c, "Image2 is disabled")
		return
	}

	tokenId, err := getImage2TokenID(c)
	if err != nil || tokenId <= 0 {
		common.ApiErrorMsg(c, "invalid token_id")
		return
	}
	if err = validateImage2EditFiles(c); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}

	modelName := strings.TrimSpace(c.PostForm("model"))
	if modelName == "" {
		modelName = getImage2DefaultModel()
		if c.Request.PostForm == nil {
			c.Request.PostForm = make(url.Values)
		}
		c.Request.PostForm.Set("model", modelName)
		if c.Request.MultipartForm != nil {
			c.Request.MultipartForm.Value["model"] = []string{modelName}
		}
	}

	// If token_id comes from multipart form field, remove it before relaying to upstream.
	if c.Request.MultipartForm != nil {
		delete(c.Request.MultipartForm.Value, "token_id")
	}

	userId := c.GetInt("id")
	token, err := model.GetTokenByIds(tokenId, userId)
	if err != nil {
		common.ApiErrorMsg(c, "token not found or not owned by current user")
		return
	}
	if err := validateImage2Token(token); err != nil {
		common.ApiError(c, err)
		return
	}

	userCache, err := model.GetUserCache(userId)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if userCache.Status != common.UserStatusEnabled {
		common.ApiErrorMsg(c, "user is disabled")
		return
	}

	allowedGroupsSet, _ := getImage2AllowedGroups()
	effectiveGroup := getEffectiveTokenGroup(token, userCache.Group)
	if !isAllowedGroup(allowedGroupsSet, effectiveGroup) {
		common.ApiErrorMsg(c, "token group is not allowed for Image2")
		return
	}

	if err = setupImage2TokenContext(c, userCache, token); err != nil {
		common.ApiError(c, err)
		return
	}
	if err = prepareImage2RelayContext(c, modelName); err != nil {
		common.ApiError(c, err)
		return
	}

	c.Set("relay_mode", relayconstant.RelayModeImagesEdits)
	c.Request.URL.Path = "/v1/images/edits"
	c.Request.URL.RawPath = ""
	c.Request.URL.RawQuery = ""
	c.Request.URL.ForceQuery = false
	c.Request.RequestURI = "/v1/images/edits"

	Relay(c, types.RelayFormatOpenAIImage)
}

func parseImage2ModelValue(value any) string {
	switch v := value.(type) {
	case string:
		return strings.TrimSpace(v)
	case json.Number:
		return strings.TrimSpace(v.String())
	default:
		return ""
	}
}

func prepareImage2RelayContext(c *gin.Context, modelName string) error {
	modelName = strings.TrimSpace(modelName)
	if modelName == "" {
		return fmt.Errorf("model is required")
	}

	common.SetContextKey(c, constant.ContextKeyOriginalModel, modelName)
	c.Set("original_model", modelName)

	modelLimitEnabled := common.GetContextKeyBool(c, constant.ContextKeyTokenModelLimitEnabled)
	if modelLimitEnabled {
		s, ok := common.GetContextKey(c, constant.ContextKeyTokenModelLimit)
		if !ok {
			return fmt.Errorf("token model limit context missing")
		}
		tokenModelLimit, ok := s.(map[string]bool)
		if !ok {
			tokenModelLimit = map[string]bool{}
		}
		matchName := ratio_setting.FormatMatchingModelName(modelName)
		if _, ok = tokenModelLimit[matchName]; !ok {
			return fmt.Errorf("婵炲濮伴崐妤佹櫠濠靛瀚夋い蹇撴噹閹村潡鏌℃径濠傛殲閼垛晠鏌?%s", modelName)
		}
	}

	usingGroup := common.GetContextKeyString(c, constant.ContextKeyUsingGroup)
	channel, _, err := service.CacheGetRandomSatisfiedChannel(&service.RetryParam{
		Ctx:        c,
		ModelName:  modelName,
		TokenGroup: usingGroup,
		Retry:      common.GetPointer(0),
	})
	if err != nil {
		return fmt.Errorf("闂佸吋鍎抽崲鑼躲亹閸ヮ灛鐔煎灳瀹曞洠鍋?%s 闂佸憡鐟崹鎶藉极閵堝懌鈧帡鎮╃拋鍐差棜婵犮垺鍎肩划鍓ф喆? %w", modelName, err)
	}
	if channel == nil {
		return fmt.Errorf("no available channel for model %s", modelName)
	}
	if setupErr := middleware.SetupContextForSelectedChannel(c, channel, modelName); setupErr != nil {
		return setupErr
	}
	return nil
}

func setupImage2TokenContext(c *gin.Context, userCache *model.UserBase, token *model.Token) error {
	if userCache == nil || token == nil {
		return fmt.Errorf("user cache or token is nil")
	}
	userCache.WriteContext(c)

	usingGroup := userCache.Group
	if token.Group != "" {
		if !service.GroupInUserUsableGroups(userCache.Group, token.Group) {
			return fmt.Errorf("token group %s is not in user usable groups", token.Group)
		}
		if token.Group != "auto" && !ratio_setting.ContainsGroupRatio(token.Group) {
			return fmt.Errorf("token group %s is not configured in group ratio", token.Group)
		}
		usingGroup = token.Group
	}
	common.SetContextKey(c, constant.ContextKeyUsingGroup, usingGroup)

	return middleware.SetupContextForToken(c, token)
}
func validateImage2Token(token *model.Token) error {
	if token == nil {
		return fmt.Errorf("token is required")
	}
	if token.Status != common.TokenStatusEnabled {
		return fmt.Errorf("token is disabled")
	}
	now := common.GetTimestamp()
	if token.ExpiredTime != -1 && token.ExpiredTime > 0 && token.ExpiredTime < now {
		return fmt.Errorf("token expired")
	}
	if !token.UnlimitedQuota && token.RemainQuota <= 0 {
		return fmt.Errorf("token quota exhausted")
	}
	return nil
}
func getEffectiveTokenGroup(token *model.Token, userGroup string) string {
	if token == nil {
		return userGroup
	}
	if token.Group != "" {
		return token.Group
	}
	return userGroup
}

func getImage2DefaultModel() string {
	value := getOptionValue(image2OptionDefaultModel)
	if strings.TrimSpace(value) == "" {
		return image2FallbackDefaultModel
	}
	return strings.TrimSpace(value)
}

func getImage2AllowedGroups() (map[string]struct{}, []string) {
	raw := getOptionValue(image2OptionAllowedTokenGroups)
	return parseGroupSet(raw)
}

func ensureImage2AutoToken(
	userId int,
	userCache *model.UserBase,
	allowedGroupsSet map[string]struct{},
	allowedGroupsList []string,
) (*model.Token, error) {
	if userCache == nil {
		return nil, fmt.Errorf("user cache is nil")
	}

	maxTokens := operation_setting.GetMaxUserTokens()
	count, err := model.CountUserTokens(userId)
	if err != nil {
		return nil, err
	}
	if int(count) >= maxTokens {
		return nil, fmt.Errorf("user token count reached max limit (%d)", maxTokens)
	}

	tokenGroup, err := pickImage2AutoTokenGroup(userCache.Group, allowedGroupsList)
	if err != nil {
		return nil, err
	}

	key, err := common.GenerateKey()
	if err != nil {
		return nil, err
	}
	now := common.GetTimestamp()
	token := &model.Token{
		UserId:             userId,
		Key:                key,
		Status:             common.TokenStatusEnabled,
		Name:               fmt.Sprintf("Image2 Auto Token %d", now),
		CreatedTime:        now,
		AccessedTime:       now,
		ExpiredTime:        -1,
		RemainQuota:        500000,
		UnlimitedQuota:     true,
		ModelLimitsEnabled: false,
		ModelLimits:        "",
		Group:              tokenGroup,
		CrossGroupRetry:    false,
	}
	if err := token.Insert(); err != nil {
		return nil, err
	}

	effectiveGroup := getEffectiveTokenGroup(token, userCache.Group)
	if !isAllowedGroup(allowedGroupsSet, effectiveGroup) {
		return nil, fmt.Errorf("auto-created token group %s is not allowed", effectiveGroup)
	}
	return token, nil
}

func pickImage2AutoTokenGroup(userGroup string, allowedGroupsList []string) (string, error) {
	// No Image2 group restriction: keep token.Group empty to follow user default group.
	if len(allowedGroupsList) == 0 {
		return "", nil
	}

	for _, group := range allowedGroupsList {
		group = strings.TrimSpace(group)
		if group == "" {
			continue
		}
		if !service.GroupInUserUsableGroups(userGroup, group) {
			continue
		}
		if group != "auto" && !ratio_setting.ContainsGroupRatio(group) {
			continue
		}
		return group, nil
	}

	return "", fmt.Errorf("no allowed Image2 token group is usable for current user")
}

func getOptionValue(key string) string {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	return strings.TrimSpace(common.OptionMap[key])
}

func parseGroupSet(raw string) (map[string]struct{}, []string) {
	groupSet := make(map[string]struct{})
	if strings.TrimSpace(raw) == "" {
		return groupSet, []string{}
	}

	parts := strings.Split(raw, ",")
	for _, part := range parts {
		group := strings.TrimSpace(part)
		if group == "" {
			continue
		}
		if group == "*" || strings.EqualFold(group, "all") {
			return make(map[string]struct{}), []string{}
		}
		groupSet[group] = struct{}{}
	}

	list := make([]string, 0, len(groupSet))
	for group := range groupSet {
		list = append(list, group)
	}
	sort.Strings(list)
	return groupSet, list
}

func isAllowedGroup(groupSet map[string]struct{}, group string) bool {
	if len(groupSet) == 0 {
		return true
	}
	_, ok := groupSet[group]
	return ok
}

func validateImage2EditFiles(c *gin.Context) error {
	if c == nil || c.Request == nil {
		return fmt.Errorf("invalid request")
	}
	if c.Request.MultipartForm == nil {
		if _, err := c.MultipartForm(); err != nil {
			return fmt.Errorf("failed to parse multipart form: %w", err)
		}
	}
	form := c.Request.MultipartForm
	if form == nil {
		return fmt.Errorf("multipart form is required")
	}

	files := collectImage2MultipartImages(form)
	if len(files) == 0 {
		return fmt.Errorf("at least 1 reference image is required")
	}
	if len(files) > image2MaxReferenceImages {
		return fmt.Errorf("at most %d reference images are supported", image2MaxReferenceImages)
	}

	var totalSize int64
	for i, file := range files {
		if file == nil {
			continue
		}
		totalSize += file.Size
		if file.Size > image2MaxReferenceImageBytes {
			return fmt.Errorf("reference image #%d exceeds 25MB (current: %s)", i+1, formatImage2FileSize(file.Size))
		}
	}

	if constant.MaxRequestBodyMB > 0 {
		maxBodyBytes := int64(constant.MaxRequestBodyMB) << 20
		if totalSize > maxBodyBytes {
			return fmt.Errorf(
				"total reference image size is %s, exceeds MAX_REQUEST_BODY_MB=%dMB; reduce image count/size or increase MAX_REQUEST_BODY_MB",
				formatImage2FileSize(totalSize),
				constant.MaxRequestBodyMB,
			)
		}
	}

	return nil
}

func formatImage2FileSize(bytes int64) string {
	if bytes < 1024 {
		return fmt.Sprintf("%d B", bytes)
	}
	kb := float64(bytes) / 1024
	if kb < 1024 {
		return fmt.Sprintf("%.1f KB", kb)
	}
	mb := kb / 1024
	if mb < 1024 {
		return fmt.Sprintf("%.2f MB", mb)
	}
	gb := mb / 1024
	return fmt.Sprintf("%.2f GB", gb)
}

func collectImage2MultipartImages(form *multipart.Form) []*multipart.FileHeader {
	if form == nil || form.File == nil {
		return nil
	}
	result := make([]*multipart.FileHeader, 0)
	for fieldName, fileHeaders := range form.File {
		if fieldName != "image" && fieldName != "image[]" && !strings.HasPrefix(fieldName, "image[") {
			continue
		}
		for _, fileHeader := range fileHeaders {
			if fileHeader == nil {
				continue
			}
			result = append(result, fileHeader)
		}
	}
	return result
}

func parseTokenId(value any) (int, error) {
	switch v := value.(type) {
	case float64:
		return int(v), nil
	case int:
		return v, nil
	case int64:
		return int(v), nil
	case json.Number:
		id, err := strconv.Atoi(v.String())
		if err != nil {
			return 0, err
		}
		return id, nil
	case string:
		return strconv.Atoi(strings.TrimSpace(v))
	default:
		return 0, fmt.Errorf("invalid token id")
	}
}

func hasNonEmptyString(payload map[string]any, key string) bool {
	if payload == nil {
		return false
	}
	value, ok := payload[key]
	if !ok || value == nil {
		return false
	}
	str, ok := value.(string)
	return ok && strings.TrimSpace(str) != ""
}

func getImage2TokenID(c *gin.Context) (int, error) {
	if value := strings.TrimSpace(c.Query("token_id")); value != "" {
		return strconv.Atoi(value)
	}
	// Fall back to multipart/form field to support direct API calls.
	if value := strings.TrimSpace(c.PostForm("token_id")); value != "" {
		return strconv.Atoi(value)
	}
	return 0, fmt.Errorf("token id is required")
}
