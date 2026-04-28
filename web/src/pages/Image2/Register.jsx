import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Turnstile from 'react-turnstile';
import { Button, Card, Input, Space, Typography } from '@douyinfe/semi-ui';
import { IconLock, IconMail, IconUser } from '@douyinfe/semi-icons';
import { API, showError, showInfo, showSuccess } from '../../helpers';
import './styles.css';

const { Title, Text } = Typography;

const initialStatus = {
  email_verification: false,
  turnstile_check: false,
  turnstile_site_key: '',
  self_use_mode_enabled: false,
};

const qqRegex = /^[1-9][0-9]{4,11}$/;

const Image2RegisterPage = () => {
  const navigate = useNavigate();

  const [status, setStatus] = useState(initialStatus);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [loadingRegister, setLoadingRegister] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [countdown, setCountdown] = useState(0);

  const [formData, setFormData] = useState({
    username: '',
    qq_number: '',
    password: '',
    password2: '',
    email: '',
    verification_code: '',
  });

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await API.get('/api/status');
        const data = res?.data?.data || {};
        setStatus({
          email_verification: !!data.email_verification,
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
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const canSubmit = useMemo(() => {
    if (!formData.username.trim()) return false;
    if (!qqRegex.test(formData.qq_number.trim())) return false;
    if (formData.password.length < 8) return false;
    if (formData.password !== formData.password2) return false;
    if (status.email_verification) {
      if (!formData.email.trim() || !formData.verification_code.trim()) return false;
    }
    if (status.turnstile_check && !turnstileToken) return false;
    return true;
  }, [formData, status.email_verification, status.turnstile_check, turnstileToken]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSendVerificationCode = async () => {
    const email = formData.email.trim();
    if (!email) {
      showInfo('请先填写邮箱地址');
      return;
    }
    if (status.turnstile_check && !turnstileToken) {
      showInfo('请先完成人机验证');
      return;
    }

    setLoadingCode(true);
    try {
      const res = await API.get(
        `/api/verification?email=${encodeURIComponent(email)}&turnstile=${encodeURIComponent(turnstileToken)}`,
      );
      const { success, message } = res.data || {};
      if (!success) {
        showError(message || '验证码发送失败');
        return;
      }
      setCountdown(60);
      showSuccess('验证码已发送，请检查邮箱');
    } catch (error) {
      showError(error?.response?.data?.message || error?.message || '验证码发送失败');
    } finally {
      setLoadingCode(false);
    }
  };

  const handleSubmit = async () => {
    const username = formData.username.trim();
    const qqNumber = formData.qq_number.trim();

    if (!username) {
      showInfo('请输入用户名');
      return;
    }
    if (!qqRegex.test(qqNumber)) {
      showInfo('请输入正确的 QQ 号');
      return;
    }
    if (formData.password.length < 8) {
      showInfo('密码长度不能少于 8 位');
      return;
    }
    if (formData.password !== formData.password2) {
      showInfo('两次输入的密码不一致');
      return;
    }
    if (status.email_verification) {
      if (!formData.email.trim() || !formData.verification_code.trim()) {
        showInfo('请填写邮箱和邮箱验证码');
        return;
      }
    }
    if (status.turnstile_check && !turnstileToken) {
      showInfo('请先完成人机验证');
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const affCode = searchParams.get('aff') || localStorage.getItem('aff') || '';
    if (affCode) {
      localStorage.setItem('aff', affCode);
    }

    const payload = {
      username,
      qq_number: qqNumber,
      password: formData.password,
      aff_code: affCode,
    };

    if (status.email_verification) {
      payload.email = formData.email.trim();
      payload.verification_code = formData.verification_code.trim();
    }

    setLoadingRegister(true);
    try {
      const res = await API.post(
        `/api/user/register?turnstile=${encodeURIComponent(turnstileToken)}`,
        payload,
      );
      const { success, message } = res.data || {};
      if (!success) {
        showError(message || '注册失败');
        return;
      }
      showSuccess('注册成功，请登录');
      navigate('/image2/login');
    } catch (error) {
      showError(error?.response?.data?.message || error?.message || '注册失败');
    } finally {
      setLoadingRegister(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className='i2-shell'>
        <div className='i2-orb i2-orb-one' />
        <div className='i2-orb i2-orb-two' />
        <div className='i2-orb i2-orb-three' />
        <div className='i2-loading-wrap'>
          <Card className='i2-auth-card'>
            <Text className='i2-form-desc'>正在加载注册配置...</Text>
          </Card>
        </div>
      </div>
    );
  }

  if (status.self_use_mode_enabled) {
    return (
      <div className='i2-shell'>
        <div className='i2-orb i2-orb-one' />
        <div className='i2-orb i2-orb-two' />
        <div className='i2-orb i2-orb-three' />

        <div className='i2-loading-wrap'>
          <Card className='i2-auth-card' style={{ maxWidth: 460, width: '100%' }}>
            <Space vertical spacing={12} style={{ width: '100%' }}>
              <Title heading={4} className='i2-form-title'>
                当前关闭公开注册
              </Title>
              <Text className='i2-form-desc'>
                系统已开启自用模式，暂不允许创建新账号。
              </Text>
              <Text className='i2-link-text'>
                请返回 <Link to='/image2/login'>登录页面</Link>
              </Text>
            </Space>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className='i2-shell'>
      <div className='i2-orb i2-orb-one' />
      <div className='i2-orb i2-orb-two' />
      <div className='i2-orb i2-orb-three' />

      <div className='i2-auth-grid'>
        <section className='i2-hero i2-fade-up'>
          <span className='i2-hero-badge'>QQ BIND</span>
          <h1 className='i2-hero-title'>注册并绑定 QQ 信息</h1>
          <p className='i2-hero-subtitle'>
            注册时需要填写 QQ 号，系统会自动读取 QQ 昵称和头像，用于排行榜和个人资料展示。
          </p>
          <ul className='i2-hero-list'>
            <li>网站用户名和 QQ 昵称会分别保存</li>
            <li>旧版本用户也可在个人设置里补绑 QQ</li>
            <li>排行榜可展示头像、昵称和用户 ID</li>
          </ul>
        </section>

        <Card className='i2-auth-card i2-fade-up i2-delay-1'>
          <Space vertical spacing={14} style={{ width: '100%' }}>
            <div>
              <Title heading={3} className='i2-form-title'>
                创建账号
              </Title>
              <Text className='i2-form-desc'>
                填写信息后即可进入图像工坊。
              </Text>
            </div>

            <Input
              className='i2-input'
              value={formData.username}
              prefix={<IconUser />}
              placeholder='用户名'
              onChange={(value) => handleChange('username', value)}
            />
            <Input
              className='i2-input'
              value={formData.qq_number}
              prefix={<IconUser />}
              placeholder='QQ 号'
              onChange={(value) => handleChange('qq_number', value)}
            />
            <Input
              className='i2-input'
              mode='password'
              value={formData.password}
              prefix={<IconLock />}
              placeholder='密码（至少 8 位）'
              onChange={(value) => handleChange('password', value)}
            />
            <Input
              className='i2-input'
              mode='password'
              value={formData.password2}
              prefix={<IconLock />}
              placeholder='确认密码'
              onChange={(value) => handleChange('password2', value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canSubmit) {
                  handleSubmit();
                }
              }}
            />

            {status.email_verification && (
              <>
                <Input
                  className='i2-input'
                  value={formData.email}
                  prefix={<IconMail />}
                  placeholder='邮箱地址'
                  onChange={(value) => handleChange('email', value)}
                />
                <Input
                  className='i2-input'
                  value={formData.verification_code}
                  placeholder='邮箱验证码'
                  onChange={(value) => handleChange('verification_code', value)}
                  suffix={
                    <Button
                      type='tertiary'
                      loading={loadingCode}
                      disabled={countdown > 0 || loadingCode}
                      onClick={handleSendVerificationCode}
                    >
                      {countdown > 0 ? `${countdown}s` : '发送验证码'}
                    </Button>
                  }
                />
              </>
            )}

            {status.turnstile_check && status.turnstile_site_key && (
              <div className='i2-turnstile-wrap'>
                <Turnstile
                  sitekey={status.turnstile_site_key}
                  onVerify={(token) => setTurnstileToken(token)}
                />
              </div>
            )}

            <Button
              className='i2-primary-btn'
              theme='solid'
              type='primary'
              onClick={handleSubmit}
              loading={loadingRegister}
              disabled={!canSubmit}
              block
            >
              完成注册
            </Button>

            <Text className='i2-link-text'>
              已有账号？ <Link to='/image2/login'>去登录</Link>
            </Text>
          </Space>
        </Card>
      </div>
    </div>
  );
};

export default Image2RegisterPage;
