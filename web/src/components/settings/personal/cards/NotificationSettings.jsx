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

import React, { useRef, useEffect, useState, useContext } from 'react';
import {
  Button,
  Typography,
  Card,
  Avatar,
  Form,
  Radio,
  Toast,
  Tabs,
  TabPane,
  Switch,
  Row,
  Col,
} from '@douyinfe/semi-ui';
import { IconMail, IconKey, IconBell, IconLink } from '@douyinfe/semi-icons';
import { ShieldCheck, Bell, DollarSign, Settings } from 'lucide-react';
import {
  renderQuotaWithPrompt,
  API,
  showSuccess,
  showError,
} from '../../../../helpers';
import CodeViewer from '../../../playground/CodeViewer';
import { StatusContext } from '../../../../context/Status';
import { UserContext } from '../../../../context/User';
import { useUserPermissions } from '../../../../hooks/common/useUserPermissions';
import {
  mergeAdminConfig,
  useSidebar,
} from '../../../../hooks/common/useSidebar';

const NotificationSettings = ({
  t,
  notificationSettings,
  handleNotificationSettingChange,
  saveNotificationSettings,
}) => {
  const formApiRef = useRef(null);
  const [statusState] = useContext(StatusContext);
  const [userState] = useContext(UserContext);
  const isAdminOrRoot = (userState?.user?.role || 0) >= 10;

  const [sidebarLoading, setSidebarLoading] = useState(false);
  const [activeTabKey, setActiveTabKey] = useState('notification');
  const [sidebarModulesUser, setSidebarModulesUser] = useState({
    chat: {
      enabled: true,
      playground: true,
      chat: true,
    },
    console: {
      enabled: true,
      detail: true,
      token: true,
      log: true,
      midjourney: true,
      task: true,
      'image2-studio': true,
    },
    personal: {
      enabled: true,
      topup: true,
      personal: true,
    },
    admin: {
      enabled: true,
      channel: true,
      models: true,
      deployment: true,
      subscription: true,
      redemption: true,
      user: true,
      setting: true,
    },
  });
  const [adminConfig, setAdminConfig] = useState(null);

  // 娴ｈ法鏁ら崥搴ｎ伂閺夊啴妾烘宀冪槈閺囧じ鍞崜宥囶伂鐟欐帟澹婇崚銈嗘焽
  const {
    permissions,
    loading: permissionsLoading,
    hasSidebarSettingsPermission,
    isSidebarSectionAllowed,
    isSidebarModuleAllowed,
  } = useUserPermissions();

  // 娴ｈ法鏁seSidebar闁解晛鐡欓懢宄板絿閸掗攱鏌婇弬瑙勭《
  const { refreshUserConfig } = useSidebar();

  // 瀹革缚鏅舵潏瑙勭埉鐠佸墽鐤嗘径鍕倞閸戣姤鏆?
  const handleSectionChange = (sectionKey) => {
    return (checked) => {
      const newModules = {
        ...sidebarModulesUser,
        [sectionKey]: {
          ...sidebarModulesUser[sectionKey],
          enabled: checked,
        },
      };
      setSidebarModulesUser(newModules);
    };
  };

  const handleModuleChange = (sectionKey, moduleKey) => {
    return (checked) => {
      const newModules = {
        ...sidebarModulesUser,
        [sectionKey]: {
          ...sidebarModulesUser[sectionKey],
          [moduleKey]: checked,
        },
      };
      setSidebarModulesUser(newModules);
    };
  };

  const saveSidebarSettings = async () => {
    setSidebarLoading(true);
    try {
      const res = await API.put('/api/user/self', {
        sidebar_modules: JSON.stringify(sidebarModulesUser),
      });
      if (res.data.success) {
        showSuccess(t(''));

        await refreshUserConfig();
      } else {
        showError(res.data.message);
      }
    } catch (error) {
      showError(t('娣囨繂鐡ㄦ径杈Е'));
    }
    setSidebarLoading(false);
  };

  const resetSidebarModules = () => {
    const defaultConfig = {
      chat: { enabled: true, playground: true, chat: true },
      console: {
        enabled: true,
        detail: true,
        token: true,
        log: true,
        midjourney: true,
        task: true,
        'image2-studio': true,
      },
      personal: { enabled: true, topup: true, personal: true },
      admin: {
        enabled: true,
        channel: true,
        models: true,
        deployment: true,
        subscription: true,
        redemption: true,
        user: true,
        setting: true,
      },
    };
    setSidebarModulesUser(defaultConfig);
  };

  // 閸旂姾娴囧锔挎櫠鏉堣鐖柊宥囩枂
  useEffect(() => {
    const loadSidebarConfigs = async () => {
      try {
        // 閼惧嘲褰囩粻锛勬倞閸涙ê鍙忕仦鈧柊宥囩枂
        if (statusState?.status?.SidebarModulesAdmin) {
          try {
            const adminConf = JSON.parse(
              statusState.status.SidebarModulesAdmin,
            );
            setAdminConfig(mergeAdminConfig(adminConf));
          } catch (error) {
            setAdminConfig(mergeAdminConfig(null));
          }
        } else {
          setAdminConfig(mergeAdminConfig(null));
        }

        // 閼惧嘲褰囬悽銊﹀煕娑擃亙姹夐柊宥囩枂
        const userRes = await API.get('/api/user/self');
        if (userRes.data.success && userRes.data.data.sidebar_modules) {
          let userConf;
          if (typeof userRes.data.data.sidebar_modules === 'string') {
            userConf = JSON.parse(userRes.data.data.sidebar_modules);
          } else {
            userConf = userRes.data.data.sidebar_modules;
          }
          setSidebarModulesUser(userConf);
        }
      } catch (error) {
        console.error('閸旂姾娴囨潏瑙勭埉闁板秶鐤嗘径杈Е:', error);
      }
    };

    loadSidebarConfigs();
  }, [statusState]);

  useEffect(() => {
    if (formApiRef.current && notificationSettings) {
      formApiRef.current.setValues(notificationSettings);
    }
  }, [notificationSettings]);

  // 婢跺嫮鎮婄悰銊ュ礋鐎涙顔岄崣妯哄
  const handleFormChange = (field, value) => {
    handleNotificationSettingChange(field, value);
  };

  const isAllowedByAdmin = (sectionKey, moduleKey = null) => {
    if (!adminConfig) return true;

    if (moduleKey) {
      return (
        adminConfig[sectionKey]?.enabled && adminConfig[sectionKey]?.[moduleKey]
      );
    } else {
      return adminConfig[sectionKey]?.enabled;
    }
  };

  // 閸栧搫鐓欓柊宥囩枂閺佺増宓侀敍鍫熺壌閹诡喗娼堥梽鎰箖濠娿倧绱?
  const sectionConfigs = [
    {
      key: 'chat',
      title: t('閼卞﹤銇夐崠鍝勭厵'),
      description: t('閹垮秶绮岄崷鍝勬嫲閼卞﹤銇夐崝鐔诲厴'),
      modules: [
        {
          key: 'playground',
          title: t(''),
          description: t(''),
        },
        { key: 'chat', title: t(''), description: t('') },
      ],
    },
    {
      key: 'console',
      title: t(''),
      description: t(''),
      modules: [
        { key: 'detail', title: t('閺佺増宓侀惇瀣緲'), description: t('') },
        { key: 'token', title: t('娴犮倗澧濈粻锛勬倞'), description: t('API娴犮倗澧濈粻锛勬倞') },
        { key: 'log', title: t('娴ｈ法鏁ら弮銉ョ箶'), description: t('API娴ｈ法鏁ょ拋鏉跨秿') },
        {
          key: 'midjourney',
          title: t('缂佹ê娴橀弮銉ョ箶'),
          description: t(''),
        },
        { key: 'task', title: t('娴犺濮熼弮銉ョ箶'), description: t('') },
        { key: 'image2-studio', title: t('Image2 Studio'), description: t('GPT Image2 generation page entry') },
      ],
    },
    {
      key: 'personal',
      title: t(''),
      description: t(''),
      modules: [
        { key: 'topup', title: t('闁藉崬瀵樼粻锛勬倞'), description: t('') },
        {
          key: 'personal',
          title: t('娑擃亙姹夌拋鍓х枂'),
          description: t(''),
        },
      ],
    },
    // 缁狅紕鎮婇崨妯哄隘閸╃噦绱伴弽瑙勫祦閸氬海顏弶鍐閹貉冨煑閺勫墽銇?
    {
      key: 'admin',
      title: t(''),
      description: t(''),
      modules: [
        { key: 'channel', title: t('濞撶娀浜剧粻锛勬倞'), description: t('API濞撶娀浜鹃柊宥囩枂') },
        { key: 'models', title: t('濡€崇€风粻锛勬倞'), description: t('AI濡€崇€烽柊宥囩枂') },
        {
          key: 'deployment',
          title: t('濡€崇€烽柈銊ц'),
          description: t(''),
        },
        {
          key: 'subscription',
          title: t('鐠併垽妲勭粻锛勬倞'),
          description: t(''),
        },
        {
          key: 'redemption',
          title: t(''),
          description: t(''),
        },
        { key: 'user', title: t('閻劍鍩涚粻锛勬倞'), description: t('') },
        {
          key: 'setting',
          title: t('缁崵绮虹拋鍓х枂'),
          description: t(''),
        },
      ],
    },
  ]
    .filter((section) => {
      // 娴ｈ法鏁ら崥搴ｎ伂閺夊啴妾烘宀冪槈閺囧じ鍞崜宥囶伂鐟欐帟澹婇崚銈嗘焽
      return isSidebarSectionAllowed(section.key);
    })
    .map((section) => ({
      ...section,
      modules: section.modules.filter((module) =>
        isSidebarModuleAllowed(section.key, module.key),
      ),
    }))
    .filter(
      (section) =>
        // 鏉╁洦鎶ら幒澶嬬梾閺堝褰查悽銊δ侀崸妤冩畱閸栧搫鐓?
        section.modules.length > 0 && isAllowedByAdmin(section.key),
    );

  // 鐞涖劌宕熼幓鎰唉
  const handleSubmit = () => {
    if (formApiRef.current) {
      formApiRef.current
        .validate()
        .then(() => {
          saveNotificationSettings();
        })
        .catch((errors) => {
          console.log('鐞涖劌宕熸宀冪槈婢惰精瑙?', errors);
          Toast.error(t(''));
        });
    } else {
      saveNotificationSettings();
    }
  };

  return (
    <Card
      className='!rounded-2xl shadow-sm border-0'
      footer={
        <div className='flex justify-end gap-3'>
          {activeTabKey === 'sidebar' ? (
            // 鏉堣鐖拋鍓х枂閺嶅洨顒锋い鐢垫畱閹稿鎸?
            <>
              <Button
                type='tertiary'
                onClick={resetSidebarModules}
                className='!rounded-lg'
              >
                {t('')}
              </Button>
              <Button
                type='primary'
                onClick={saveSidebarSettings}
                loading={sidebarLoading}
                className='!rounded-lg'
              >
                {t('娣囨繂鐡ㄧ拋鍓х枂')}
              </Button>
            </>
          ) : (
            // 閸忔湹绮弽鍥╊劮妞ょ數娈戦柅姘辨暏娣囨繂鐡ㄩ幐澶愭尦
            <Button type='primary' onClick={handleSubmit}>
              {t('娣囨繂鐡ㄧ拋鍓х枂')}
            </Button>
          )}
        </div>
      }
    >
      {/* 閸楋紕澧栨径鎾劥 */}
      <div className='flex items-center mb-4'>
        <Avatar size='small' color='blue' className='mr-3 shadow-md'>
          <Bell size={16} />
        </Avatar>
        <div>
          <Typography.Text className='text-lg font-medium'>
            {t('閸忔湹绮拋鍓х枂')}
          </Typography.Text>
          <div className='text-xs text-gray-600'>
            {t('闁氨鐓￠妴浣风幆閺嶇厧鎷伴梾鎰潌閻╃鍙х拋鍓х枂')}
          </div>
        </div>
      </div>

      <Form
        getFormApi={(api) => (formApiRef.current = api)}
        initValues={notificationSettings}
        onSubmit={handleSubmit}
      >
        {() => (
          <Tabs
            type='card'
            defaultActiveKey='notification'
            onChange={(key) => setActiveTabKey(key)}
          >
            {/* 闁氨鐓￠柊宥囩枂 Tab */}
            <TabPane
              tab={
                <div className='flex items-center'>
                  <Bell size={16} className='mr-2' />
                  {t('闁氨鐓￠柊宥囩枂')}
                </div>
              }
              itemKey='notification'
            >
              <div className='py-4'>
                <Form.RadioGroup
                  field='warningType'
                  label={t('闁氨鐓￠弬鐟扮础')}
                  initValue={notificationSettings.warningType}
                  onChange={(value) => handleFormChange('warningType', value)}
                  rules={[{ required: true, message: t('') }]}
                >
                  <Radio value='email'>{t('闁喕娆㈤柅姘辩叀')}</Radio>
                  <Radio value='webhook'>{t('')}</Radio>
                  <Radio value='bark'>{t('')}</Radio>
                  <Radio value='gotify'>{t('')}</Radio>
                </Form.RadioGroup>

                <Form.AutoComplete
                  field='warningThreshold'
                  label={
                    <span>
                      {t('')}{' '}
                      {renderQuotaWithPrompt(
                        notificationSettings.warningThreshold,
                      )}
                    </span>
                  }
                  placeholder={t('')}
                  data={[
                    { value: 100000, label: '0.2$' },
                    { value: 500000, label: '1$' },
                    { value: 1000000, label: '2$' },
                    { value: 5000000, label: '10$' },
                  ]}
                  onChange={(val) => handleFormChange('warningThreshold', val)}
                  prefix={<IconBell />}
                  extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                  style={{ width: '100%', maxWidth: '300px' }}
                  rules={[
                    { required: true, message: t('') },
                    {
                      validator: (rule, value) => {
                        const numValue = Number(value);
                        if (isNaN(numValue) || numValue <= 0) {
                          return Promise.reject(t('妫板嫯顒熼梼鍫濃偓鐓庣箑妞よ璐熷锝嗘殶'));
                        }
                        return Promise.resolve();
                      },
                    },
                  ]}
                />

                {isAdminOrRoot && (
                  <Form.Switch
                    field='upstreamModelUpdateNotifyEnabled'
                    label={t('')}
                    checkedText={t('瀵偓')}
                    uncheckedText={t('')}
                    onChange={(value) =>
                      handleFormChange('upstreamModelUpdateNotifyEnabled', value)
                    }
                    extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                  />
                )}

                {/* 闁喕娆㈤柅姘辩叀鐠佸墽鐤?*/}
                {notificationSettings.warningType === 'email' && (
                  <Form.Input
                    field='notificationEmail'
                    label={t('闁氨鐓￠柇顔绢唸')}
                    placeholder={t('閻ｆ瑧鈹栭崚娆庡▏閻劏澶勯崣椋庣拨鐎规氨娈戦柇顔绢唸')}
                    onChange={(val) =>
                      handleFormChange('notificationEmail', val)
                    }
                    prefix={<IconMail />}
                    extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                    showClear
                  />
                )}

                {/* Webhook闁氨鐓＄拋鍓х枂 */}
                {notificationSettings.warningType === 'webhook' && (
                  <>
                    <Form.Input
                      field='webhookUrl'
                      label={t('')}
                      placeholder={t(
                        '鐠囩柉绶崗顧漞bhook閸︽澘娼冮敍灞肩伐婵? https://example.com/webhook',
                      )}
                      onChange={(val) => handleFormChange('webhookUrl', val)}
                      prefix={<IconLink />}
                      extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                      showClear
                      rules={[
                        {
                          required:
                            notificationSettings.warningType === 'webhook',
                          message: t(''),
                        },
                        {
                          pattern: /^https:\/\/.+/,
                          message: t(''),
                        },
                      ]}
                    />

                    <Form.Input
                      field='webhookSecret'
                      label={t('閹恒儱褰涢崙顓＄槈')}
                      placeholder={t('')}
                      onChange={(val) => handleFormChange('webhookSecret', val)}
                      prefix={<IconKey />}
                      extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                      showClear
                    />

                    <Form.Slot label={t('Webhook鐠囬攱鐪扮紒鎾寸€拠瀛樻')}>
                      <div>
                        <div style={{ height: '200px', marginBottom: '12px' }}>
                          <CodeViewer
                            content={{
                              type: 'quota_exceed',
                              title: 'Quota alert',
                              content:
                                '閹劎娈戞０婵嗗閸楀啿鐨㈤悽銊ユ晼閿涘苯缍嬮崜宥呭⒖娴ｆ瑩顤傛惔锔胯礋 {{value}}',
                              values: ['$0.99'],
                              timestamp: 1739950503,
                            }}
                            title='webhook'
                            language='json'
                          />
                        </div>
                        <div className='text-xs text-gray-500 leading-relaxed'>
                          <div>
                            <strong>type:</strong>{' '}
                            {t('闁氨鐓＄猾璇茬€?(quota_exceed: 妫版繂瀹虫０鍕劅)')}{' '}
                          </div>
                          <div>
                            <strong>title:</strong> {t('闁氨鐓￠弽鍥暯')}
                          </div>
                          <div>
                            <strong>content:</strong>{' '}
                            {t('')}
                          </div>
                          <div>
                            <strong>values:</strong>{' '}
                            {t('')}
                          </div>
                          <div>
                            <strong>timestamp:</strong> {t('')}
                          </div>
                        </div>
                      </div>
                    </Form.Slot>
                  </>
                )}

                {/* Bark閹恒劑鈧浇顔曠純?*/}
                {notificationSettings.warningType === 'bark' && (
                  <>
                    <Form.Input
                      field='barkUrl'
                      label={t('Bark閹恒劑鈧箒RL')}
                      placeholder={t(
                        '鐠囩柉绶崗顧坅rk閹恒劑鈧箒RL閿涘奔绶ユ俊? https://api.day.app/yourkey/{{title}}/{{content}}',
                      )}
                      onChange={(val) => handleFormChange('barkUrl', val)}
                      prefix={<IconLink />}
                      extraText={t(
                        '閺€顖涘瘮HTTP閸滃瓛TTPS閿涘本膩閺夊灝褰夐柌? {{title}} (闁氨鐓￠弽鍥暯), {{content}} (闁氨鐓￠崘鍛啇)',
                      )}
                      showClear
                      rules={[
                        {
                          required: notificationSettings.warningType === 'bark',
                          message: t('鐠囩柉绶崗顧坅rk閹恒劑鈧箒RL'),
                        },
                        {
                          pattern: /^https?:\/\/.+/,
                          message: t(''),
                        },
                      ]}
                    />

                    <div className='mt-3 p-4 bg-gray-50/50 rounded-xl'>
                      <div className='text-sm text-gray-700 mb-3'>
                        <strong>{t('濡剝婢樼粈杞扮伐')}</strong>
                      </div>
                      <div className='text-xs text-gray-600 font-mono bg-white p-3 rounded-lg shadow-sm mb-4'>
                        https://api.day.app/yourkey/{'{{title}}'}/
                        {'{{content}}'}?sound=alarm&group=quota
                      </div>
                      <div className='text-xs text-gray-500 space-y-2'>
                        <div>
                          閳?<strong>{'title'}:</strong> {t('闁氨鐓￠弽鍥暯')}
                        </div>
                        <div>
                          閳?<strong>{'content'}:</strong> {t('闁氨鐓￠崘鍛啇')}
                        </div>
                        <div className='mt-3 pt-3 border-t border-gray-200'>
                          <span className='text-gray-400'>
                            {t('')}
                          </span>{' '}
                          <a
                            href='https://github.com/Finb/Bark'
                            target='_blank'
                            rel='noopener noreferrer'
                            className='text-blue-500 hover:text-blue-600 font-medium'
                          >
                            Bark {t('')}
                          </a>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Gotify閹恒劑鈧浇顔曠純?*/}
                {notificationSettings.warningType === 'gotify' && (
                  <>
                    <Form.Input
                      field='gotifyUrl'
                      label={t('Gotify閺堝秴濮熼崳銊ユ勾閸р偓')}
                      placeholder={t(
                        '鐠囩柉绶崗顧峯tify閺堝秴濮熼崳銊ユ勾閸р偓閿涘奔绶ユ俊? https://gotify.example.com',
                      )}
                      onChange={(val) => handleFormChange('gotifyUrl', val)}
                      prefix={<IconLink />}
                      extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                      showClear
                      rules={[
                        {
                          required:
                            notificationSettings.warningType === 'gotify',
                          message: t('鐠囩柉绶崗顧峯tify閺堝秴濮熼崳銊ユ勾閸р偓'),
                        },
                        {
                          pattern: /^https?:\/\/.+/,
                          message: t(''),
                        },
                      ]}
                    />

                    <Form.Input
                      field='gotifyToken'
                      label={t('Gotify鎼存梻鏁ゆ禒銈囧')}
                      placeholder={t('鐠囩柉绶崗顧峯tify鎼存梻鏁ゆ禒銈囧')}
                      onChange={(val) => handleFormChange('gotifyToken', val)}
                      prefix={<IconKey />}
                      extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                      showClear
                      rules={[
                        {
                          required:
                            notificationSettings.warningType === 'gotify',
                          message: t('鐠囩柉绶崗顧峯tify鎼存梻鏁ゆ禒銈囧'),
                        },
                      ]}
                    />

                    <Form.AutoComplete
                      field='gotifyPriority'
                      label={t('')}
                      placeholder={t('')}
                      data={[
                        { value: 0, label: t('') },
                        { value: 2, label: t('') },
                        { value: 5, label: t('') },
                        { value: 8, label: t('') },
                        { value: 10, label: t('') },
                      ]}
                      onChange={(val) =>
                        handleFormChange('gotifyPriority', val)
                      }
                      prefix={<IconBell />}
                      extraText={t('濞戝牊浼呮导妯哄帥缁狙嶇礉閼煎啫娲?-10閿涘矂绮拋銈勮礋5')}
                      style={{ width: '100%', maxWidth: '300px' }}
                    />

                    <div className='mt-3 p-4 bg-gray-50/50 rounded-xl'>
                      <div className='text-sm text-gray-700 mb-3'>
                        <strong>{t('闁板秶鐤嗙拠瀛樻')}</strong>
                      </div>
                      <div className='text-xs text-gray-500 space-y-2'>
                        <div>
                          1. {t('')}
                        </div>
                        <div>
                          2.{' '}
                          {t('')}
                        </div>
                        <div>3. {t('')}</div>
                        <div className='mt-3 pt-3 border-t border-gray-200'>
                          <span className='text-gray-400'>
                            {t('')}
                          </span>{' '}
                          <a
                            href='https://gotify.net/'
                            target='_blank'
                            rel='noopener noreferrer'
                            className='text-blue-500 hover:text-blue-600 font-medium'
                          >
                            Gotify {t('')}
                          </a>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </TabPane>

            {/* 娴犻攱鐗哥拋鍓х枂 Tab */}
            <TabPane
              tab={
                <div className='flex items-center'>
                  <DollarSign size={16} className='mr-2' />
                  {t('娴犻攱鐗哥拋鍓х枂')}
                </div>
              }
              itemKey='pricing'
            >
              <div className='py-4'>
                <Form.Switch
                  field='acceptUnsetModelRatioModel'
                  label={t('')}
                  checkedText={t('瀵偓')}
                  uncheckedText={t('')}
                  onChange={(value) =>
                    handleFormChange('acceptUnsetModelRatioModel', value)
                  }
                  extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                />
              </div>
            </TabPane>

            {/* 闂呮劗顫嗙拋鍓х枂 Tab */}
            <TabPane
              tab={
                <div className='flex items-center'>
                  <ShieldCheck size={16} className='mr-2' />
                  {t('闂呮劗顫嗙拋鍓х枂')}
                </div>
              }
              itemKey='privacy'
            >
              <div className='py-4'>
                <Form.Switch
                  field='recordIpLog'
                  label={t('鐠佹澘缍嶇拠閿嬬湴娑撳酣鏁婄拠顖涙）韫囨“P')}
                  checkedText={t('瀵偓')}
                  uncheckedText={t('')}
                  onChange={(value) => handleFormChange('recordIpLog', value)}
                  extraText={t('Set the quota threshold; when remaining quota drops below this value, an alert is sent.')}
                />
              </div>
            </TabPane>

            {/* 瀹革缚鏅舵潏瑙勭埉鐠佸墽鐤?Tab - 閺嶈宓侀崥搴ｎ伂閺夊啴妾洪幒褍鍩楅弰鍓с仛 */}
            {hasSidebarSettingsPermission() && (
              <TabPane
                tab={
                  <div className='flex items-center'>
                    <Settings size={16} className='mr-2' />
                    {t('鏉堣鐖拋鍓х枂')}
                  </div>
                }
                itemKey='sidebar'
              >
                <div className='py-4'>
                  <div className='mb-4'>
                    <Typography.Text
                      type='secondary'
                      size='small'
                      style={{
                        fontSize: '12px',
                        lineHeight: '1.5',
                        color: 'var(--semi-color-text-2)',
                      }}
                    >
                      {t('')}
                    </Typography.Text>
                  </div>
                  {/* 鏉堣鐖拋鍓х枂閸旂喕鍏橀崠鍝勭厵鐎圭懓娅?*/}
                  <div
                    className='border rounded-xl p-4'
                    style={{
                      borderColor: 'var(--semi-color-border)',
                      backgroundColor: 'var(--semi-color-bg-1)',
                    }}
                  >
                    {sectionConfigs.map((section) => (
                      <div key={section.key} className='mb-6'>
                        {/* 閸栧搫鐓欓弽鍥暯閸滃本鈧绱戦崗?*/}
                        <div
                          className='flex justify-between items-center mb-4 p-4 rounded-lg'
                          style={{
                            backgroundColor: 'var(--semi-color-fill-0)',
                            border: '1px solid var(--semi-color-border-light)',
                            borderColor: 'var(--semi-color-fill-1)',
                          }}
                        >
                          <div>
                            <div className='font-semibold text-base text-gray-900 mb-1'>
                              {section.title}
                            </div>
                            <Typography.Text
                              type='secondary'
                              size='small'
                              style={{
                                fontSize: '12px',
                                lineHeight: '1.5',
                                color: 'var(--semi-color-text-2)',
                              }}
                            >
                              {section.description}
                            </Typography.Text>
                          </div>
                          <Switch
                            checked={
                              sidebarModulesUser[section.key]?.enabled !== false
                            }
                            onChange={handleSectionChange(section.key)}
                            size='default'
                          />
                        </div>

                        {/* 閸旂喕鍏樺Ο鈥虫健缂冩垶鐗?*/}
                        <Row gutter={[12, 12]}>
                          {section.modules
                            .filter((module) =>
                              isAllowedByAdmin(section.key, module.key),
                            )
                            .map((module) => (
                              <Col
                                key={module.key}
                                xs={24}
                                sm={24}
                                md={12}
                                lg={8}
                                xl={8}
                              >
                                <Card
                                  className={`!rounded-xl border border-gray-200 hover:border-blue-300 transition-all duration-200 ${
                                    sidebarModulesUser[section.key]?.enabled !==
                                    false
                                      ? ''
                                      : 'opacity-50'
                                  }`}
                                  bodyStyle={{ padding: '16px' }}
                                  hoverable
                                >
                                  <div className='flex justify-between items-center h-full'>
                                    <div className='flex-1 text-left'>
                                      <div className='font-semibold text-sm text-gray-900 mb-1'>
                                        {module.title}
                                      </div>
                                      <Typography.Text
                                        type='secondary'
                                        size='small'
                                        className='block'
                                        style={{
                                          fontSize: '12px',
                                          lineHeight: '1.5',
                                          color: 'var(--semi-color-text-2)',
                                          marginTop: '4px',
                                        }}
                                      >
                                        {module.description}
                                      </Typography.Text>
                                    </div>
                                    <div className='ml-4'>
                                      <Switch
                                        checked={
                                          sidebarModulesUser[section.key]?.[
                                            module.key
                                          ] !== false
                                        }
                                        onChange={handleModuleChange(
                                          section.key,
                                          module.key,
                                        )}
                                        size='default'
                                        disabled={
                                          sidebarModulesUser[section.key]
                                            ?.enabled === false
                                        }
                                      />
                                    </div>
                                  </div>
                                </Card>
                              </Col>
                            ))}
                        </Row>
                      </div>
                    ))}
                  </div>{' '}
                  {/* 閸忔娊妫存潏瑙勭埉鐠佸墽鐤嗛崝鐔诲厴閸栧搫鐓欑€圭懓娅?*/}
                </div>
              </TabPane>
            )}
          </Tabs>
        )}
      </Form>
    </Card>
  );
};

export default NotificationSettings;




