package controller

import (
	"net/http"
	"os"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

func GetGeneratedImages(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	userId := c.GetInt("id")
	role := c.GetInt("role")

	var images []*model.GeneratedImage
	var total int64
	var err error

	if role >= common.RoleAdminUser {
		images, total, err = model.GetGeneratedImages(offset, pageSize)
	} else {
		images, total, err = model.GetGeneratedImagesByUserId(userId, offset, pageSize)
	}

	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"images":    images,
			"total":     total,
			"page":      page,
			"page_size": pageSize,
		},
	})
}

func GetImageDiskUsage(c *gin.Context) {
	info, err := service.GetImageDiskUsage()
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": info})
}

func ServeGeneratedImage(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "invalid id"})
		return
	}
	var image model.GeneratedImage
	if err := model.DB.First(&image, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "image not found"})
		return
	}

	userId := c.GetInt("id")
	role := c.GetInt("role")
	if role < common.RoleAdminUser && image.UserId != userId {
		c.JSON(http.StatusForbidden, gin.H{"success": false, "message": "no permission"})
		return
	}

	filePath := service.GetImageFilePath(&image)
	data, err := os.ReadFile(filePath)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "file not found"})
		return
	}
	c.Header("Cache-Control", "public, max-age=86400")
	c.Data(http.StatusOK, image.MimeType, data)
}

func DeleteGeneratedImage(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "invalid id"})
		return
	}

	var image model.GeneratedImage
	if err := model.DB.First(&image, id).Error; err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": "image not found"})
		return
	}

	userId := c.GetInt("id")
	role := c.GetInt("role")
	if role < common.RoleAdminUser && image.UserId != userId {
		c.JSON(http.StatusForbidden, gin.H{"success": false, "message": "no permission"})
		return
	}

	if err := model.DB.Delete(&image).Error; err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": err.Error()})
		return
	}
	service.DeleteImageFile(&image)
	c.JSON(http.StatusOK, gin.H{"success": true, "message": ""})
}

func CleanupGeneratedImages(c *gin.Context) {
	count, _ := strconv.Atoi(c.DefaultQuery("count", "50"))
	deleted, err := service.CleanupOldestImages(count)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"deleted": deleted}})
}
