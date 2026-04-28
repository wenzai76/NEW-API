//go:build windows

package service

import "golang.org/x/sys/windows"

func getDiskSpaceWindows(path string) (total, free uint64, err error) {
	pathPtr, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0, 0, err
	}
	err = windows.GetDiskFreeSpaceEx(pathPtr, &free, &total, nil)
	if err != nil {
		return 0, 0, err
	}
	return total, free, nil
}

func getDiskSpaceUnix(_ string) (uint64, uint64, error) {
	return 0, 0, nil
}
