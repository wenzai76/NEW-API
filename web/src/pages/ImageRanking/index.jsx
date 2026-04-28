import React, { useContext, useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  Card,
  Radio,
  Space,
  Table,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess, stringToColor } from '../../helpers';
import { StatusContext } from '../../context/Status';

const { Title, Text } = Typography;

const PERIOD_OPTIONS = [
  { label: '每日', value: 'daily' },
  { label: '每周', value: 'weekly' },
  { label: '每月', value: 'monthly' },
];

const ImageRanking = ({ publicMode = false }) => {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const [period, setPeriod] = useState('daily');
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);

  const status = useMemo(() => {
    if (statusState?.status) return statusState.status;
    const stored = localStorage.getItem('status');
    if (!stored) return {};
    try {
      return JSON.parse(stored) || {};
    } catch (error) {
      return {};
    }
  }, [statusState?.status]);

  const rankingEnabled = status.enable_image_ranking !== false;
  const shareLink = useMemo(() => `${window.location.origin}/排行榜`, []);

  const fetchData = async (nextPeriod) => {
    if (!rankingEnabled) return;
    setLoading(true);
    try {
      const res = await API.get(
        `/api/ranking/image-edit?period=${nextPeriod}&limit=100`,
      );
      const { success, message, data } = res.data;
      if (!success) {
        showError(message || t('加载失败'));
        setItems([]);
      } else {
        setItems(data?.items || []);
      }
    } catch (error) {
      showError(error?.message || t('加载失败'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(period);
  }, [period, rankingEnabled]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      showSuccess(t('复制成功'));
    } catch (error) {
      showError(t('复制失败'));
    }
  };

  const columns = [
    {
      title: t('排名'),
      dataIndex: 'rank',
      width: 80,
      render: (_, __, index) => index + 1,
    },
    {
      title: t('QQ信息'),
      dataIndex: 'qq_name',
      render: (_, record) => {
        const hasQQAvatar = Boolean(record.qq_avatar);
        return (
          <Space>
            <Avatar
              src={hasQQAvatar ? record.qq_avatar : undefined}
              size='small'
              color={
                hasQQAvatar
                  ? undefined
                  : stringToColor(record.username || `${record.user_id || 'U'}`)
              }
            >
              {(record.qq_name || record.username || 'U')
                .slice(0, 1)
                .toUpperCase()}
            </Avatar>
            <Text>{record.qq_name || record.username || '-'}</Text>
          </Space>
        );
      },
    },
    {
      title: t('用户名'),
      dataIndex: 'username',
      width: 160,
      render: (value) => <Text>{value || '-'}</Text>,
    },
    {
      title: t('用户ID'),
      dataIndex: 'user_id',
      width: 120,
    },
    {
      title: t('生成数量'),
      dataIndex: 'generated_count',
      width: 120,
    },
  ];

  if (!rankingEnabled) {
    return (
      <div style={{ padding: publicMode ? '24px' : 0 }}>
        <Card>
          <Title heading={4}>{t('修图排行榜')}</Title>
          <Text>{t('排行榜功能已关闭')}</Text>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: publicMode ? '24px' : 0 }}>
      <Card>
        <Space vertical align='start' style={{ width: '100%' }}>
          <Title heading={4}>{t('修图排行榜')}</Title>
          <Radio.Group
            type='button'
            buttonSize='default'
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            {PERIOD_OPTIONS.map((item) => (
              <Radio key={item.value} value={item.value}>
                {t(item.label)}
              </Radio>
            ))}
          </Radio.Group>
          <Space>
            <Text type='secondary'>{shareLink}</Text>
            <Button size='small' onClick={handleCopyShareLink}>
              {t('复制公开链接')}
            </Button>
          </Space>
          <Table
            rowKey='user_id'
            columns={columns}
            dataSource={items}
            loading={loading}
            pagination={false}
          />
        </Space>
      </Card>
    </div>
  );
};

export default ImageRanking;
