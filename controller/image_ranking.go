package controller

import (
	"net/http"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
)

func GetImageEditLeaderboard(c *gin.Context) {
	if !common.ImageRankingEnabled {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "修图排行榜功能未开启",
		})
		return
	}

	period := c.DefaultQuery("period", "daily")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "100"))
	if limit <= 0 || limit > 200 {
		limit = 100
	}

	now := common.GetTimestamp()
	todayStart := common.StartOfDayUnixInAppLocation(now)
	since := todayStart
	switch period {
	case "daily":
		since = todayStart
	case "weekly":
		since = todayStart - 6*24*60*60
	case "monthly":
		since = todayStart - 29*24*60*60
	default:
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "period 参数仅支持 daily/weekly/monthly",
		})
		return
	}

	items, err := model.GetImageEditLeaderboard(since, limit)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"period":   period,
			"since":    since,
			"now":      now,
			"timezone": common.GetAppLocation().String(),
			"items":    items,
		},
	})
}
