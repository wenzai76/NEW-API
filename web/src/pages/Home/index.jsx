/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Button, Input, Typography } from '@douyinfe/semi-ui';
import { IconCopy, IconFile, IconPlay } from '@douyinfe/semi-icons';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { marked } from 'marked';
import { API, copy, showError, showSuccess } from '../../helpers';
import { API_ENDPOINTS } from '../../constants/common.constant';
import { StatusContext } from '../../context/Status';
import { useActualTheme } from '../../context/Theme';
import { useIsMobile } from '../../hooks/common/useIsMobile';
import NoticeModal from '../../components/layout/NoticeModal';

const { Text } = Typography;

const Home = () => {
  const { t, i18n } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const actualTheme = useActualTheme();
  const isMobile = useIsMobile();

  const [noticeVisible, setNoticeVisible] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [homePageContent, setHomePageContent] = useState('');
  const [endpointIndex, setEndpointIndex] = useState(0);

  const docsLink = statusState?.status?.docs_link || '';
  const serverAddress =
    statusState?.status?.server_address || window.location.origin;

  const endpointItems = useMemo(() => API_ENDPOINTS.map((e) => e.value), []);
  const currentEndpoint = endpointItems[endpointIndex] || '/v1';

  const fetchHomePageContent = async () => {
    const cachedContent = localStorage.getItem('home_page_content') || '';
    setHomePageContent(cachedContent);

    try {
      const res = await API.get('/api/home_page_content');
      const { success, message, data } = res.data;
      if (!success) {
        showError(message);
        return;
      }

      const content = data.startsWith('https://') ? data : marked.parse(data);
      setHomePageContent(content);
      localStorage.setItem('home_page_content', content);
    } catch (error) {
      console.error('Failed to load home page content:', error);
    } finally {
      // Always release loading so the home page never gets stuck blank.
      setContentLoaded(true);
    }
  };

  const handleCopyBaseURL = async () => {
    const ok = await copy(serverAddress);
    if (ok) {
      showSuccess('复制成功');
    }
  };

  useEffect(() => {
    fetchHomePageContent().catch((error) => {
      console.error('Failed to initialize home page content:', error);
      setContentLoaded(true);
    });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setEndpointIndex((prev) => (prev + 1) % endpointItems.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [endpointItems.length]);

  useEffect(() => {
    const checkNoticeAndShow = async () => {
      const lastCloseDate = localStorage.getItem('notice_close_date');
      const today = new Date().toDateString();
      if (lastCloseDate === today) {
        return;
      }

      try {
        const res = await API.get('/api/notice');
        const { success, data } = res.data;
        if (success && data && data.trim() !== '') {
          setNoticeVisible(true);
        }
      } catch (error) {
        console.error('Failed to load notice:', error);
      }
    };

    checkNoticeAndShow().catch(console.error);
  }, []);

  useEffect(() => {
    if (!homePageContent.startsWith('https://')) {
      return;
    }

    const iframe = document.querySelector('iframe');
    if (!iframe) {
      return;
    }

    iframe.onload = () => {
      iframe.contentWindow?.postMessage({ themeMode: actualTheme }, '*');
      iframe.contentWindow?.postMessage({ lang: i18n.language }, '*');
    };
  }, [homePageContent, actualTheme, i18n.language]);

  const renderDefaultLanding = () => (
    <div className='w-full min-h-[calc(100vh-64px)] flex items-center justify-center px-4'>
      <div className='w-full max-w-3xl text-center'>
        <h1 className='text-4xl md:text-5xl font-bold text-semi-color-text-0'>
          统一的 AI 网关
        </h1>
        <Text className='block mt-4 text-base md:text-lg text-semi-color-text-1'>
          一个入口对接多家模型，兼容 OpenAI 风格 API。
        </Text>

        <div className='mt-8 flex flex-col items-center gap-3'>
          <Input
            readOnly
            value={`${serverAddress}${currentEndpoint}`}
            size={isMobile ? 'default' : 'large'}
            style={{ maxWidth: 760 }}
            suffix={
              <Button
                theme='solid'
                type='tertiary'
                icon={<IconCopy />}
                onClick={handleCopyBaseURL}
              />
            }
          />
          <Text type='tertiary'>
            接口后缀每 3 秒切换一次，方便快速复制。
          </Text>
        </div>

        <div className='mt-8 flex items-center justify-center gap-3'>
          <Link to='/console'>
            <Button type='primary' icon={<IconPlay />}>
              进入控制台
            </Button>
          </Link>
          {docsLink && (
            <Button
              icon={<IconFile />}
              onClick={() => window.open(docsLink, '_blank')}
            >
              文档
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  const shouldRenderDefaultLanding = contentLoaded && homePageContent === '';

  return (
    <div className='w-full overflow-x-hidden'>
      <NoticeModal
        visible={noticeVisible}
        onClose={() => setNoticeVisible(false)}
        isMobile={isMobile}
      />

      {!contentLoaded ? (
        renderDefaultLanding()
      ) : shouldRenderDefaultLanding ? (
        renderDefaultLanding()
      ) : homePageContent.startsWith('https://') ? (
        <iframe src={homePageContent} className='w-full h-screen border-none' />
      ) : (
        <div className='overflow-x-hidden w-full mt-[60px]'>
          <div dangerouslySetInnerHTML={{ __html: homePageContent }} />
        </div>
      )}
    </div>
  );
};

export default Home;
