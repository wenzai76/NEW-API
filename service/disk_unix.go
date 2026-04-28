//go:build !windows

package service

import "syscall"

func getDiskSpaceUnix(path string) (total, free uint64, err error) {
	var stat syscall.Statfs_t
	err = syscall.Statfs(path, &stat)
	if err != nil {
		return 0, 0, err
	}
	total = stat.Blocks * uint64(stat.Bsize)
	free = stat.Bavail * uint64(stat.Bsize)
	return
}

func getDiskSpaceWindows(_ string) (uint64, uint64, error) {
	return 0, 0, nil
}
