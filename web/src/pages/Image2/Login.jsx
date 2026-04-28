import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Turnstile from 'react-turnstile';
import { Button, Card, Input, Space, Typography } from '@douyinfe/semi-ui';
import { IconKey, IconLock, IconUser } from '@douyinfe/semi-icons';
import {
  API,
  setUserData,
  showError,
  showInfo,
  showSuccess,
  updateAPI,
} from '../../helpers';
import { UserContext } from '../../context/User';
import './styles.css';

const { Title, Text } = Typography;

const initialStatus = {
  turnstile_check: false,
  turnstile_site_key: '',
  self_use_mode_enabled: false,
};

const resolveRedirectPath = (stateFrom) => {
  if (typeof stateFrom === 'string') return stateFrom;
  if (stateFrom && typeof stateFrom === 'object') {
    const pathname =
      typeof stateFrom.pathname === 'string' ? stateFrom.pathname : '/image2';
    const search = typeof stateFrom.search === 'string' ? stateFrom.search : '';
    return `${pathname}${search}`;
  }
  return '/image2';
};

const Image2LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [, userDispatch] = useContext(UserContext);

  const [status, setStatus] = useState(initialStatus);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loading2FA, setLoading2FA] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [formData, setFormData] = useState({ username: '', password: '' });
  const [require2FA, setRequire2FA] = useState(false);
  const [twoFACode, setTwoFACode] = useState('');

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await API.get('/api/status');
        const data = res?.data?.data || {};
        setStatus({
          turnstile_check: !!data.turnstile_check,
          turnstile_site_key: data.turnstile_site_key || '',
          self_use_mode_enabled: !!data.self_use_mode_enabled,
        });
      } catch {
        // ignore and use defaults
      } finally {
        setLoadingStatus(false);
      }
    };

    fetchStatus();
  }, []);

  useEffect(() => {
    const expired = new URLSearchParams(window.location.search).get('expired');
    if (expired) {
      showInfo('登录状态已过期，请重新登录');
    }
  }, []);

  const canSubmit = useMemo(() => {
    if (!formData.username.trim() || !formData.password) return false;
    if (status.turnstile_check && !turnstileToken) return false;
    return true;
  }, [
    formData.username,
    formData.password,
    status.turnstile_check,
    turnstileToken,
  ]);

  const canSubmit2FA = useMemo(() => twoFACode.trim().length > 0, [twoFACode]);

  const finalizeLogin = (data) => {
    userDispatch({ type: 'login', payload: data });
    setUserData(data);
    updateAPI();

    const redirectPath = resolveRedirectPath(location.state?.from);
    navigate(redirectPath.startsWith('/image2') ? redirectPath : '/image2');
    showSuccess('登录成功');
  };

  const handleSubmit = async () => {
    if (!formData.username.trim() || !formData.password) {
      showInfo('请输入用户名和密码');
      return;
    }
    if (status.turnstile_check && !turnstileToken) {
      showInfo('请先完成人机验证');
      return;
    }

    setLoadingLogin(true);
    try {
      const res = await API.post(
        `/api/user/login?turnstile=${encodeURIComponent(turnstileToken)}`,
        {
          username: formData.username.trim(),
          password: formData.password,
        },
      );

      const { success, message, data } = res.data || {};
      if (!success) {
        showError(message || '登录失败');
        return;
      }

      if (data?.require_2fa) {
        setRequire2FA(true);
        showInfo('检测到二次验证，请输入验证码继续');
        return;
      }

      finalizeLogin(data);
    } catch (error) {
      showError(error?.response?.data?.message || error?.message || '登录失败');
    } finally {
      setLoadingLogin(false);
    }
  };

  const handle2FASubmit = async () => {
    if (!twoFACode.trim()) {
      showInfo('请输入二次验证码');
      return;
    }

    setLoading2FA(true);
    try {
      const res = await API.post('/api/user/login/2fa', {
        code: twoFACode.trim(),
      });
      const { success, message, data } = res.data || {};
      if (!success) {
        showError(message || '二次验证失败');
        return;
      }
      finalizeLogin(data);
    } catch (error) {
      showError(error?.response?.data?.message || error?.message || '二次验证失败');
    } finally {
      setLoading2FA(false);
    }
  };

  return (
    <div className='i2-shell'>
      <div className='i2-orb i2-orb-one' />
      <div className='i2-orb i2-orb-two' />
      <div className='i2-orb i2-orb-three' />

      <div className='i2-auth-grid'>
        <section className='i2-hero i2-fade-up'>
          <span className='i2-hero-badge'>IMAGE2</span>
          <h1 className='i2-hero-title'>图像工坊</h1>
          <p className='i2-hero-subtitle'>
            只保留图片生成相关能力，没有模型广场、文档导航和主站菜单。登录后即可直接开始创作。
          </p>
          <ul className='i2-hero-list'>
            <li>复用你在系统里的账号体系和权限</li>
            <li>自动读取你已创建的令牌进行生成</li>
            <li>独立界面，适配手机和桌面访问</li>
          </ul>
        </section>

        <Card className='i2-auth-card i2-fade-up i2-delay-1'>
          <Space vertical spacing={14} style={{ width: '100%' }}>
            <div>
              <Title heading={3} className='i2-form-title'>
                登录图像工坊
              </Title>
              <Text className='i2-form-desc'>使用站点用户名或邮箱登录。</Text>
            </div>

            <Input
              className='i2-input'
              value={formData.username}
              prefix={<IconUser />}
              placeholder='用户名或邮箱'
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, username: value }))
              }
              disabled={loadingStatus || require2FA}
            />
            <Input
              className='i2-input'
              mode='password'
              value={formData.password}
              prefix={<IconLock />}
              placeholder='登录密码'
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, password: value }))
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canSubmit) {
                  handleSubmit();
                }
              }}
              disabled={loadingStatus || require2FA}
            />

            {!require2FA && status.turnstile_check && status.turnstile_site_key && (
              <div className='i2-turnstile-wrap'>
                <Turnstile
                  sitekey={status.turnstile_site_key}
                  onVerify={(token) => setTurnstileToken(token)}
                />
              </div>
            )}

            {require2FA && (
              <Input
                className='i2-input'
                value={twoFACode}
                prefix={<IconKey />}
                placeholder='二次验证码（6位或备用码）'
                onChange={(value) => setTwoFACode(value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && canSubmit2FA) {
                    handle2FASubmit();
                  }
                }}
              />
            )}

            <Button
              className='i2-primary-btn'
              theme='solid'
              type='primary'
              onClick={require2FA ? handle2FASubmit : handleSubmit}
              loading={require2FA ? loading2FA : loadingLogin}
              disabled={
                require2FA ? !canSubmit2FA : !canSubmit || loadingStatus
              }
              block
            >
              {require2FA ? '完成二次验证' : '进入图像工坊'}
            </Button>

            {require2FA && (
              <Button
                theme='borderless'
                type='tertiary'
                onClick={() => {
                  setRequire2FA(false);
                  setTwoFACode('');
                }}
                block
              >
                返回账号密码登录
              </Button>
            )}

            {!status.self_use_mode_enabled && (
              <Text className='i2-link-text'>
                还没有账号？ <Link to='/image2/register'>立即注册</Link>
              </Text>
            )}
          </Space>
        </Card>
      </div>
    </div>
  );
};

export default Image2LoginPage;
