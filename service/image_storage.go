package service

import (
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

var (
	imageStoragePath string
	imageStorageOnce sync.Once
)

func getImageStoragePath() string {
	imageStorageOnce.Do(func() {
		imageStoragePath = filepath.Join("data", "images")
		if err := os.MkdirAll(imageStoragePath, 0755); err != nil {
			common.SysError("failed to create image storage directory: " + err.Error())
		}
	})
	return imageStoragePath
}

func SaveGeneratedImage(userId, tokenId, channelId int, modelName, mimeType, base64Data string) {
	go func() {
		if err := saveGeneratedImageSync(userId, tokenId, channelId, modelName, mimeType, base64Data); err != nil {
			common.SysError(fmt.Sprintf("failed to save generated image: %v", err))
		}
	}()
}

func saveGeneratedImageSync(userId, tokenId, channelId int, modelName, mimeType, base64Data string) error {
	decoded, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return fmt.Errorf("decode base64: %w", err)
	}

	ext := ".png"
	switch mimeType {
	case "image/jpeg", "image/jpg":
		ext = ".jpg"
	case "image/webp":
		ext = ".webp"
	case "image/gif":
		ext = ".gif"
	}

	now := time.Now()
	subDir := filepath.Join(getImageStoragePath(), now.Format("2006-01"))
	if err := os.MkdirAll(subDir, 0755); err != nil {
		return fmt.Errorf("create subdir: %w", err)
	}

	fileName := fmt.Sprintf("%d_%s%s", now.UnixMilli(), common.GetUUID()[:8], ext)
	filePath := filepath.Join(subDir, fileName)

	if err := os.WriteFile(filePath, decoded, 0644); err != nil {
		return fmt.Errorf("write file: %w", err)
	}

	relPath, _ := filepath.Rel(getImageStoragePath(), filePath)

	record := &model.GeneratedImage{
		UserId:    userId,
		TokenId:   tokenId,
		ChannelId: channelId,
		ModelName: modelName,
		FileName:  filepath.ToSlash(relPath),
		FileSize:  int64(len(decoded)),
		MimeType:  mimeType,
		CreatedAt: common.GetTimestamp(),
	}
	if err := model.InsertGeneratedImage(record); err != nil {
		return err
	}
	if err := model.IncrementImageEditStat(userId, record.CreatedAt, 1); err != nil {
		common.SysError(fmt.Sprintf("failed to update image edit stat: %v", err))
	}
	return nil
}

type DiskUsageInfo struct {
	Total        uint64  `json:"total"`
	Used         uint64  `json:"used"`
	Free         uint64  `json:"free"`
	UsagePercent float64 `json:"usage_percent"`
	ImageStorage int64   `json:"image_storage"`
	ImageCount   int64   `json:"image_count"`
}

func GetImageDiskUsage() (*DiskUsageInfo, error) {
	info := &DiskUsageInfo{}

	imageTotal, err := model.GetGeneratedImageStorageTotal()
	if err != nil {
		return nil, err
	}
	info.ImageStorage = imageTotal

	imageCount, err := model.CountGeneratedImages()
	if err != nil {
		return nil, err
	}
	info.ImageCount = imageCount

	diskTotal, diskFree, diskErr := getDiskSpace(getImageStoragePath())
	if diskErr == nil {
		info.Total = diskTotal
		info.Free = diskFree
		info.Used = diskTotal - diskFree
		if diskTotal > 0 {
			info.UsagePercent = float64(info.Used) / float64(diskTotal) * 100
		}
	}

	return info, nil
}

func CleanupOldestImages(count int) (int, error) {
	if count <= 0 {
		count = 50
	}
	images, err := model.DeleteOldestGeneratedImages(count)
	if err != nil {
		return 0, err
	}
	deleted := 0
	for _, img := range images {
		filePath := filepath.Join(getImageStoragePath(), filepath.FromSlash(img.FileName))
		if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
			common.SysError(fmt.Sprintf("failed to remove image file %s: %v", filePath, err))
		} else {
			deleted++
		}
	}
	return deleted, nil
}

func DeleteImageFile(image *model.GeneratedImage) {
	filePath := filepath.Join(getImageStoragePath(), filepath.FromSlash(image.FileName))
	if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
		common.SysError(fmt.Sprintf("failed to remove image file %s: %v", filePath, err))
	}
}

func GetImageFilePath(image *model.GeneratedImage) string {
	return filepath.Join(getImageStoragePath(), filepath.FromSlash(image.FileName))
}

func StartImageAutoCleanup() {
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			checkAndCleanup()
		}
	}()
	common.SysLog("image auto-cleanup started (threshold: 85%)")
}

func checkAndCleanup() {
	total, free, err := getDiskSpace(getImageStoragePath())
	if err != nil || total == 0 {
		return
	}
	usagePercent := float64(total-free) / float64(total) * 100
	if usagePercent < 85 {
		return
	}
	common.SysLog(fmt.Sprintf("disk usage %.1f%% exceeds 85%%, cleaning up images...", usagePercent))
	for i := 0; i < 20; i++ {
		cleaned, err := CleanupOldestImages(50)
		if err != nil || cleaned == 0 {
			break
		}
		total2, free2, err2 := getDiskSpace(getImageStoragePath())
		if err2 != nil || total2 == 0 {
			break
		}
		newUsage := float64(total2-free2) / float64(total2) * 100
		common.SysLog(fmt.Sprintf("cleaned %d images, disk usage now %.1f%%", cleaned, newUsage))
		if newUsage < 80 {
			break
		}
	}
}

func getDiskSpace(path string) (total, free uint64, err error) {
	if runtime.GOOS == "windows" {
		return getDiskSpaceWindows(path)
	}
	return getDiskSpaceUnix(path)
}
