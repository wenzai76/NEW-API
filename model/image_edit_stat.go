package model

import (
	"fmt"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ImageEditStat stores per-user daily generated image counts.
// It is independent from generated_images retention, so leaderboard data
// remains available even when old image records are cleaned up.
type ImageEditStat struct {
	Id             int    `json:"id" gorm:"primaryKey;autoIncrement"`
	UserId         int    `json:"user_id" gorm:"index:idx_image_edit_stat_user_date,unique"`
	StatDate       string `json:"stat_date" gorm:"type:varchar(10);index:idx_image_edit_stat_user_date,unique;index"`
	GeneratedCount int64  `json:"generated_count" gorm:"type:bigint;default:0"`
	CreatedAt      int64  `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt      int64  `json:"updated_at" gorm:"autoUpdateTime"`
}

func (ImageEditStat) TableName() string {
	return "image_edit_stats"
}

func dateFromUnix(ts int64) string {
	if ts <= 0 {
		ts = common.GetTimestamp()
	}
	return common.FormatDateInAppLocation(ts)
}

func IncrementImageEditStat(userId int, createdAt int64, delta int64) error {
	if userId <= 0 || delta <= 0 {
		return nil
	}
	now := common.GetTimestamp()
	statDate := dateFromUnix(createdAt)

	record := &ImageEditStat{
		UserId:         userId,
		StatDate:       statDate,
		GeneratedCount: delta,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	return DB.Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "user_id"},
			{Name: "stat_date"},
		},
		DoUpdates: clause.Assignments(map[string]any{
			"generated_count": gorm.Expr("generated_count + ?", delta),
			"updated_at":      now,
		}),
	}).Create(record).Error
}

func BackfillImageEditStatsIfEmpty() error {
	if !DB.Migrator().HasTable(&GeneratedImage{}) {
		return nil
	}

	var statCount int64
	if err := DB.Model(&ImageEditStat{}).Count(&statCount).Error; err != nil {
		return err
	}
	if statCount > 0 {
		return nil
	}

	var generatedCount int64
	if err := DB.Model(&GeneratedImage{}).Count(&generatedCount).Error; err != nil {
		return err
	}
	if generatedCount == 0 {
		return nil
	}

	dateExpr := "DATE(created_at, 'unixepoch')"
	if common.UsingMySQL {
		dateExpr = "DATE(FROM_UNIXTIME(created_at))"
	} else if common.UsingPostgreSQL {
		dateExpr = "TO_CHAR(TO_TIMESTAMP(created_at), 'YYYY-MM-DD')"
	}

	type groupedStat struct {
		UserId         int    `json:"user_id"`
		StatDate       string `json:"stat_date"`
		GeneratedCount int64  `json:"generated_count"`
	}

	var grouped []groupedStat
	query := DB.Table("generated_images").
		Select(fmt.Sprintf("user_id, %s AS stat_date, COUNT(*) AS generated_count", dateExpr)).
		Group(fmt.Sprintf("user_id, %s", dateExpr))
	if err := query.Scan(&grouped).Error; err != nil {
		return err
	}
	if len(grouped) == 0 {
		return nil
	}

	now := common.GetTimestamp()
	records := make([]*ImageEditStat, 0, len(grouped))
	for _, item := range grouped {
		if item.UserId <= 0 || item.StatDate == "" || item.GeneratedCount <= 0 {
			continue
		}
		records = append(records, &ImageEditStat{
			UserId:         item.UserId,
			StatDate:       item.StatDate,
			GeneratedCount: item.GeneratedCount,
			CreatedAt:      now,
			UpdatedAt:      now,
		})
	}
	if len(records) == 0 {
		return nil
	}

	return DB.CreateInBatches(records, 1000).Error
}
