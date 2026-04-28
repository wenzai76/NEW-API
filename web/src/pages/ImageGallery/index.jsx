import React, { useEffect, useState, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Progress,
  Typography,
  Space,
  Popconfirm,
  Image,
  Tag,
  Spin,
} from '@douyinfe/semi-ui';
import { IconDelete, IconRefresh, IconDownload } from '@douyinfe/semi-icons';
import { useTranslation } from 'react-i18next';
import { API, isAdmin, showError, showSuccess } from '../../helpers';

const { Title, Text } = Typography;

const AuthImage = ({ imageId, width, height, style }) => {
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let revoke = null;
    API.get(`/api/images/${imageId}/file`, { responseType: 'blob' })
      .then((res) => {
        const url = URL.createObjectURL(res.data);
        setBlobUrl(url);
        revoke = url;
      })
      .catch(() => setError(true));
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [imageId]);

  if (error) return <div style={{ width, height, background: '#f5f5f5', borderRadius: 4 }} />;
  if (!blobUrl) return <Spin size='small' />;
  return <Image src={blobUrl} width={width} height={height} style={style} preview />;
};

const ImageGallery = () => {
  const { t } = useTranslation();
  const [images, setImages] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [diskInfo, setDiskInfo] = useState(null);
  const [cleaningUp, setCleaningUp] = useState(false);
  const admin = isAdmin();

  const loadImages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/api/images/?page=${page}&page_size=${pageSize}`);
      if (res.data.success) {
        setImages(res.data.data.images || []);
        setTotal(res.data.data.total);
      }
    } catch (e) {
      showError(e.message);
    }
    setLoading(false);
  }, [page, pageSize]);

  const loadDiskInfo = useCallback(async () => {
    if (!admin) return;
    try {
      const res = await API.get('/api/images/disk');
      if (res.data.success) {
        setDiskInfo(res.data.data);
      }
    } catch (e) {
      // non-admin will get 403, ignore
    }
  }, [admin]);

  useEffect(() => {
    loadImages();
    loadDiskInfo();
  }, [loadImages, loadDiskInfo]);

  const handleDelete = async (id) => {
    try {
      const res = await API.delete(`/api/images/${id}`);
      if (res.data.success) {
        showSuccess(t('删除成功'));
        loadImages();
        loadDiskInfo();
      } else {
        showError(res.data.message);
      }
    } catch (e) {
      showError(e.message);
    }
  };

  const handleDownload = async (record) => {
    try {
      const res = await API.get(`/api/images/${record.id}/file`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${record.model_name}_${record.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      showError(e.message);
    }
  };

  const handleCleanup = async () => {
    setCleaningUp(true);
    try {
      const res = await API.post('/api/images/cleanup?count=100');
      if (res.data.success) {
        showSuccess(t('清理完成') + `: ${res.data.data.deleted} ` + t('张'));
        loadImages();
        loadDiskInfo();
      } else {
        showError(res.data.message);
      }
    } catch (e) {
      showError(e.message);
    }
    setCleaningUp(false);
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatTime = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  const getDiskColor = (percent) => {
    if (percent >= 85) return 'red';
    if (percent >= 70) return 'orange';
    return 'green';
  };

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 60,
    },
    {
      title: t('预览'),
      dataIndex: 'preview',
      width: 80,
      render: (_, record) => (
        <AuthImage
          imageId={record.id}
          width={50}
          height={50}
          style={{ objectFit: 'cover', borderRadius: 4 }}
        />
      ),
    },
    {
      title: t('模型'),
      dataIndex: 'model_name',
      width: 200,
      render: (text) => <Tag>{text}</Tag>,
    },
    {
      title: t('大小'),
      dataIndex: 'file_size',
      width: 100,
      render: (size) => formatBytes(size),
    },
    ...(admin
      ? [
          {
            title: t('用户ID'),
            dataIndex: 'user_id',
            width: 80,
          },
          {
            title: t('令牌ID'),
            dataIndex: 'token_id',
            width: 80,
          },
        ]
      : []),
    {
      title: t('生成时间'),
      dataIndex: 'created_at',
      width: 180,
      render: (ts) => formatTime(ts),
    },
    {
      title: t('操作'),
      width: 120,
      render: (_, record) => (
        <Space>
          <Button
            icon={<IconDownload />}
            size='small'
            theme='light'
            onClick={() => handleDownload(record)}
          />
          <Popconfirm
            title={t('确认删除？')}
            onConfirm={() => handleDelete(record.id)}
          >
            <Button icon={<IconDelete />} type='danger' size='small' theme='light' />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: '24px' }}>
      <Title heading={3} style={{ marginBottom: 16 }}>
        {t('图片管理')}
      </Title>

      {admin && diskInfo && (
        <Card style={{ marginBottom: 16 }}>
          <Space vertical align='start' style={{ width: '100%' }}>
            <Space>
              <Text strong>{t('磁盘使用')}: </Text>
              {diskInfo.total > 0 ? (
                <Text>
                  {formatBytes(diskInfo.used)} / {formatBytes(diskInfo.total)}
                  ({diskInfo.usage_percent.toFixed(1)}%)
                </Text>
              ) : (
                <Text type='tertiary'>{t('无法获取磁盘信息')}</Text>
              )}
            </Space>
            {diskInfo.total > 0 && (
              <Progress
                percent={Math.min(diskInfo.usage_percent, 100)}
                showInfo
                stroke={getDiskColor(diskInfo.usage_percent)}
                style={{ width: '100%' }}
              />
            )}
            <Space>
              <Text strong>{t('图片存储')}: </Text>
              <Text>
                {formatBytes(diskInfo.image_storage)} / {diskInfo.image_count} {t('张')}
              </Text>
            </Space>
            {diskInfo.usage_percent >= 85 && (
              <Tag color='red' size='large'>
                {t('磁盘使用率超过85%，将自动清理旧图片')}
              </Tag>
            )}
          </Space>
        </Card>
      )}

      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Button
            icon={<IconRefresh />}
            onClick={() => { loadImages(); loadDiskInfo(); }}
          >
            {t('刷新')}
          </Button>
          {admin && (
            <Popconfirm
              title={t('确认清理最旧的100张图片？')}
              onConfirm={handleCleanup}
            >
              <Button type='warning' loading={cleaningUp}>
                {t('手动清理')}
              </Button>
            </Popconfirm>
          )}
        </Space>

        <Table
          columns={columns}
          dataSource={images}
          rowKey='id'
          loading={loading}
          pagination={{
            currentPage: page,
            pageSize: pageSize,
            total: total,
            onPageChange: (p) => setPage(p),
            showTotal: true,
          }}
        />
      </Card>
    </div>
  );
};

export default ImageGallery;
