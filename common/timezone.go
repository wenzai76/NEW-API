package common

import (
	"os"
	"strings"
	"sync"
	"time"
)

const defaultAppTimezone = "Asia/Shanghai"

var (
	appLocationOnce sync.Once
	appLocation     *time.Location
)

func GetAppLocation() *time.Location {
	appLocationOnce.Do(func() {
		timezone := strings.TrimSpace(os.Getenv("APP_TIMEZONE"))
		if timezone == "" {
			timezone = strings.TrimSpace(os.Getenv("TZ"))
		}
		if timezone == "" {
			timezone = defaultAppTimezone
		}

		location, err := time.LoadLocation(timezone)
		if err != nil {
			SysLog("invalid APP_TIMEZONE/TZ: " + timezone + ", fallback to " + defaultAppTimezone)
			location, err = time.LoadLocation(defaultAppTimezone)
			if err != nil {
				location = time.Local
			}
		}
		appLocation = location
	})

	if appLocation == nil {
		return time.Local
	}
	return appLocation
}

func FormatDateInAppLocation(ts int64) string {
	if ts <= 0 {
		ts = GetTimestamp()
	}
	return time.Unix(ts, 0).In(GetAppLocation()).Format("2006-01-02")
}

func StartOfDayUnixInAppLocation(ts int64) int64 {
	if ts <= 0 {
		ts = GetTimestamp()
	}
	location := GetAppLocation()
	t := time.Unix(ts, 0).In(location)
	dayStart := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, location)
	return dayStart.Unix()
}
