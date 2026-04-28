package model

import (
	"fmt"
	"sort"
	"strings"
	"unicode"

	"github.com/QuantumNous/new-api/common"
)

type GeneratedImage struct {
	Id        int    `json:"id" gorm:"primaryKey;autoIncrement"`
	UserId    int    `json:"user_id" gorm:"index"`
	TokenId   int    `json:"token_id" gorm:"index"`
	ChannelId int    `json:"channel_id"`
	ModelName string `json:"model_name" gorm:"type:varchar(100)"`
	FileName  string `json:"file_name" gorm:"type:varchar(255)"`
	FileSize  int64  `json:"file_size"`
	MimeType  string `json:"mime_type" gorm:"type:varchar(50)"`
	CreatedAt int64  `json:"created_at" gorm:"index"`
}

type ImageEditLeaderboardItem struct {
	UserId         int    `json:"user_id"`
	Username       string `json:"username"`
	QQNumber       string `json:"-"`
	QQName         string `json:"qq_name"`
	QQAvatar       string `json:"qq_avatar"`
	GeneratedCount int64  `json:"generated_count"`
}

func (GeneratedImage) TableName() string {
	return "generated_images"
}

func InsertGeneratedImage(image *GeneratedImage) error {
	if image.CreatedAt == 0 {
		image.CreatedAt = common.GetTimestamp()
	}
	return DB.Create(image).Error
}

func GetGeneratedImages(offset, limit int) ([]*GeneratedImage, int64, error) {
	var images []*GeneratedImage
	var total int64
	err := DB.Model(&GeneratedImage{}).Count(&total).Error
	if err != nil {
		return nil, 0, err
	}
	err = DB.Order("created_at DESC").Offset(offset).Limit(limit).Find(&images).Error
	return images, total, err
}

func GetGeneratedImagesByUserId(userId, offset, limit int) ([]*GeneratedImage, int64, error) {
	var images []*GeneratedImage
	var total int64
	query := DB.Model(&GeneratedImage{}).Where("user_id = ?", userId)
	err := query.Count(&total).Error
	if err != nil {
		return nil, 0, err
	}
	err = query.Order("created_at DESC").Offset(offset).Limit(limit).Find(&images).Error
	return images, total, err
}

func DeleteGeneratedImageById(id int) (*GeneratedImage, error) {
	var image GeneratedImage
	err := DB.First(&image, id).Error
	if err != nil {
		return nil, err
	}
	err = DB.Delete(&image).Error
	return &image, err
}

func DeleteOldestGeneratedImages(count int) ([]GeneratedImage, error) {
	var images []GeneratedImage
	err := DB.Order("created_at ASC").Limit(count).Find(&images).Error
	if err != nil {
		return nil, err
	}
	if len(images) == 0 {
		return nil, nil
	}
	ids := make([]int, len(images))
	for i, img := range images {
		ids[i] = img.Id
	}
	err = DB.Where("id IN ?", ids).Delete(&GeneratedImage{}).Error
	return images, err
}

func GetGeneratedImageStorageTotal() (int64, error) {
	var total int64
	err := DB.Model(&GeneratedImage{}).Select("COALESCE(SUM(file_size), 0)").Scan(&total).Error
	return total, err
}

func CountGeneratedImages() (int64, error) {
	var count int64
	err := DB.Model(&GeneratedImage{}).Count(&count).Error
	return count, err
}

func GetImageEditLeaderboard(since int64, limit int) ([]*ImageEditLeaderboardItem, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	sinceDate := common.FormatDateInAppLocation(since)
	fetchLimit := limit * 5
	if fetchLimit < limit {
		fetchLimit = limit
	}
	if fetchLimit > 1000 {
		fetchLimit = 1000
	}

	statItems, err := queryImageEditLeaderboardFromStats(sinceDate, fetchLimit)
	if err != nil {
		return nil, err
	}
	generatedItems, err := queryImageEditLeaderboardFromGenerated(since, fetchLimit)
	if err != nil {
		return nil, err
	}

	items := mergeLeaderboardItems(statItems, generatedItems)
	sort.Slice(items, func(i, j int) bool {
		if items[i].GeneratedCount == items[j].GeneratedCount {
			return items[i].UserId < items[j].UserId
		}
		return items[i].GeneratedCount > items[j].GeneratedCount
	})
	if len(items) > limit {
		items = items[:limit]
	}
	applyLeaderboardDisplayFields(items)
	return items, nil
}

func queryImageEditLeaderboardFromStats(sinceDate string, limit int) ([]*ImageEditLeaderboardItem, error) {
	var items []*ImageEditLeaderboardItem
	err := DB.Table("image_edit_stats AS ies").
		Select("u.id AS user_id, u.username AS username, u.qq_number AS qq_number, u.qq_name AS qq_name, u.qq_avatar AS qq_avatar, SUM(ies.generated_count) AS generated_count").
		Joins("JOIN users u ON u.id = ies.user_id").
		Where("ies.stat_date >= ?", sinceDate).
		Group("u.id, u.username, u.qq_number, u.qq_name, u.qq_avatar").
		Order("generated_count DESC, u.id ASC").
		Limit(limit).
		Scan(&items).Error
	return items, err
}

func queryImageEditLeaderboardFromGenerated(since int64, limit int) ([]*ImageEditLeaderboardItem, error) {
	var items []*ImageEditLeaderboardItem
	err := DB.Table("generated_images AS gi").
		Select("u.id AS user_id, u.username AS username, u.qq_number AS qq_number, u.qq_name AS qq_name, u.qq_avatar AS qq_avatar, COUNT(*) AS generated_count").
		Joins("JOIN users u ON u.id = gi.user_id").
		Where("gi.created_at >= ?", since).
		Group("u.id, u.username, u.qq_number, u.qq_name, u.qq_avatar").
		Order("generated_count DESC, u.id ASC").
		Limit(limit).
		Scan(&items).Error
	return items, err
}

func mergeLeaderboardItems(primary []*ImageEditLeaderboardItem, secondary []*ImageEditLeaderboardItem) []*ImageEditLeaderboardItem {
	resultMap := make(map[int]*ImageEditLeaderboardItem, len(primary)+len(secondary))
	upsert := func(item *ImageEditLeaderboardItem) {
		if item == nil || item.UserId <= 0 {
			return
		}
		existing, ok := resultMap[item.UserId]
		if !ok {
			copyItem := *item
			resultMap[item.UserId] = &copyItem
			return
		}
		if item.GeneratedCount > existing.GeneratedCount {
			existing.GeneratedCount = item.GeneratedCount
		}
		if existing.Username == "" && item.Username != "" {
			existing.Username = item.Username
		}
		if existing.QQNumber == "" && item.QQNumber != "" {
			existing.QQNumber = item.QQNumber
		}
		if existing.QQName == "" && item.QQName != "" {
			existing.QQName = item.QQName
		}
		if existing.QQAvatar == "" && item.QQAvatar != "" {
			existing.QQAvatar = item.QQAvatar
		}
	}
	for _, item := range primary {
		upsert(item)
	}
	for _, item := range secondary {
		upsert(item)
	}

	items := make([]*ImageEditLeaderboardItem, 0, len(resultMap))
	for _, item := range resultMap {
		items = append(items, item)
	}
	return items
}

func applyLeaderboardDisplayFields(items []*ImageEditLeaderboardItem) {
	for _, item := range items {
		if item == nil {
			continue
		}
		maskedUsername := maskLeaderboardUsername(item.Username)
		item.Username = maskedUsername
		if item.QQName == "" {
			if maskedUsername != "" {
				item.QQName = maskedUsername
			} else {
				item.QQName = item.QQNumber
			}
		}
		if item.QQAvatar == "" && item.QQNumber != "" {
			item.QQAvatar = buildRankingQQAvatarURL(item.QQNumber)
		}
	}
}

func buildRankingQQAvatarURL(qqNumber string) string {
	return fmt.Sprintf("https://q.qlogo.cn/headimg_dl?dst_uin=%s&spec=640&img_type=jpg", qqNumber)
}

func maskLeaderboardUsername(username string) string {
	username = strings.TrimSpace(username)
	if username == "" {
		return ""
	}

	if strings.Contains(username, "@") {
		parts := strings.SplitN(username, "@", 2)
		local := parts[0]
		domain := ""
		if len(parts) > 1 {
			domain = parts[1]
		}
		return maskRunes(local, 1, 0) + "@" + domain
	}

	if isAllDigits(username) {
		length := len(username)
		if length >= 11 {
			return username[:3] + strings.Repeat("*", length-5) + username[length-2:]
		}
		if length >= 7 {
			return username[:2] + strings.Repeat("*", length-4) + username[length-2:]
		}
	}

	return maskRunes(username, 1, 1)
}

func maskRunes(value string, leftKeep, rightKeep int) string {
	rs := []rune(value)
	length := len(rs)
	if length == 0 {
		return ""
	}
	if leftKeep < 0 {
		leftKeep = 0
	}
	if rightKeep < 0 {
		rightKeep = 0
	}
	if leftKeep+rightKeep >= length {
		if length == 1 {
			return "*"
		}
		return string(rs[0]) + strings.Repeat("*", length-1)
	}
	maskedLen := length - leftKeep - rightKeep
	return string(rs[:leftKeep]) + strings.Repeat("*", maskedLen) + string(rs[length-rightKeep:])
}

func isAllDigits(value string) bool {
	if value == "" {
		return false
	}
	for _, r := range value {
		if !unicode.IsDigit(r) {
			return false
		}
	}
	return true
}
