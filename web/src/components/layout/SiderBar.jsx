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

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getLucideIcon } from '../../helpers/render';
import { ChevronLeft } from 'lucide-react';
import { useSidebarCollapsed } from '../../hooks/common/useSidebarCollapsed';
import { useSidebar } from '../../hooks/common/useSidebar';
import { useMinimumLoadingTime } from '../../hooks/common/useMinimumLoadingTime';
import { isAdmin, isRoot, showError } from '../../helpers';
import SkeletonWrapper from './components/SkeletonWrapper';

import { Nav, Divider, Button } from '@douyinfe/semi-ui';

const routerMap = {
  home: '/',
  channel: '/console/channel',
  token: '/console/token',
  redemption: '/console/redemption',
  topup: '/console/topup',
  user: '/console/user',
  subscription: '/console/subscription',
  log: '/console/log',
  midjourney: '/console/midjourney',
  setting: '/console/setting',
  about: '/about',
  detail: '/console',
  pricing: '/pricing',
  task: '/console/task',
  models: '/console/models',
  deployment: '/console/deployment',
  'image-gallery': '/console/image-gallery',
  'image-ranking': '/console/image-ranking',
  'image2-studio': '/image2',
  playground: '/console/playground',
  personal: '/console/personal',
};

const SiderBar = ({ onNavigate = () => {} }) => {
  const { t } = useTranslation();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const {
    isModuleVisible,
    hasSectionVisibleModules,
    loading: sidebarLoading,
  } = useSidebar();

  const showSkeleton = useMinimumLoadingTime(sidebarLoading, 200);

  const [selectedKeys, setSelectedKeys] = useState(['home']);
  const [chatItems, setChatItems] = useState([]);
  const [openedKeys, setOpenedKeys] = useState([]);
  const location = useLocation();
  const [routerMapState, setRouterMapState] = useState(routerMap);

  const workspaceItems = useMemo(() => {
    const items = [
      {
        text: t('仪表盘'),
        itemKey: 'detail',
        to: '/detail',
        className:
          localStorage.getItem('enable_data_export') === 'true'
            ? ''
            : 'tableHiddle',
      },
      {
        text: t('令牌'),
        itemKey: 'token',
        to: '/token',
      },
      {
        text: t('日志'),
        itemKey: 'log',
        to: '/log',
      },
      {
        text: t('绘图日志'),
        itemKey: 'midjourney',
        to: '/midjourney',
        className:
          localStorage.getItem('enable_drawing') === 'true'
            ? ''
            : 'tableHiddle',
      },
      {
        text: t('任务日志'),
        itemKey: 'task',
        to: '/task',
        className:
          localStorage.getItem('enable_task') === 'true' ? '' : 'tableHiddle',
      },
      {
        text: t('图片管理'),
        itemKey: 'image-gallery',
        to: '/console/image-gallery',
      },
      {
        text: t('修图排行榜'),
        itemKey: 'image-ranking',
        to: '/console/image-ranking',
        className:
          localStorage.getItem('enable_image_ranking') === 'true'
            ? ''
            : 'tableHiddle',
      },
      {
        text: t('图像工坊'),
        itemKey: 'image2-studio',
        to: '/image2',
      },
    ];
    // 闂備礁鎼粔鐑斤綖婢跺﹦鏆ゅ〒姘ｅ亾闁哄苯锕ら濂稿炊閳哄倻鈧參鏌℃径鍡樻珔婵炶绠撻獮搴ㄥΧ閸℃劒绨婚梺闈╁瘜閸樼晫绮?
    const filteredItems = items.filter((item) => {
      const configVisible = isModuleVisible('console', item.itemKey);
      return configVisible;
    });

    return filteredItems;
  }, [
    localStorage.getItem('enable_data_export'),
    localStorage.getItem('enable_drawing'),
    localStorage.getItem('enable_task'),
    localStorage.getItem('enable_image_ranking'),
    t,
    isModuleVisible,
  ]);

  const financeItems = useMemo(() => {
    const items = [
      {
        text: t('钱包'),
        itemKey: 'topup',
        to: '/topup',
      },
      {
        text: t('个人设置'),
        itemKey: 'personal',
        to: '/personal',
      },
    ];

    // 闂備礁鎼粔鐑斤綖婢跺﹦鏆ゅ〒姘ｅ亾闁哄苯锕ら濂稿炊閳哄倻鈧參鏌℃径鍡樻珔婵炶绠撻獮搴ㄥΧ閸℃劒绨婚梺闈╁瘜閸樼晫绮?
    const filteredItems = items.filter((item) => {
      const configVisible = isModuleVisible('personal', item.itemKey);
      return configVisible;
    });

    return filteredItems;
  }, [t, isModuleVisible]);

  const adminItems = useMemo(() => {
    const items = [
      {
        text: t('渠道'),
        itemKey: 'channel',
        to: '/channel',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('订阅'),
        itemKey: 'subscription',
        to: '/subscription',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('模型'),
        itemKey: 'models',
        to: '/console/models',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('部署'),
        itemKey: 'deployment',
        to: '/deployment',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('兑换码'),
        itemKey: 'redemption',
        to: '/redemption',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('用户'),
        itemKey: 'user',
        to: '/user',
        className: isAdmin() ? '' : 'tableHiddle',
      },
      {
        text: t('系统设置'),
        itemKey: 'setting',
        to: '/setting',
        className: isRoot() ? '' : 'tableHiddle',
      },
    ];

    // 闂備礁鎼粔鐑斤綖婢跺﹦鏆ゅ〒姘ｅ亾闁哄苯锕ら濂稿炊閳哄倻鈧參鏌℃径鍡樻珔婵炶绠撻獮搴ㄥΧ閸℃劒绨婚梺闈╁瘜閸樼晫绮?
    const filteredItems = items.filter((item) => {
      const configVisible = isModuleVisible('admin', item.itemKey);
      return configVisible;
    });

    return filteredItems;
  }, [isAdmin(), isRoot(), t, isModuleVisible]);

  const chatMenuItems = useMemo(() => {
    const items = [
      {
        text: t('游乐场'),
        itemKey: 'playground',
        to: '/playground',
      },
      {
        text: t('聊天'),
        itemKey: 'chat',
        items: chatItems,
      },
    ];

    // 闂備礁鎼粔鐑斤綖婢跺﹦鏆ゅ〒姘ｅ亾闁哄苯锕ら濂稿炊閳哄倻鈧參鏌℃径鍡樻珔婵炶绠撻獮搴ㄥΧ閸℃劒绨婚梺闈╁瘜閸樼晫绮?
    const filteredItems = items.filter((item) => {
      const configVisible = isModuleVisible('chat', item.itemKey);
      return configVisible;
    });

    return filteredItems;
  }, [chatItems, t, isModuleVisible]);

  const updateRouterMapWithChats = (chats) => {
    const newRouterMap = { ...routerMap };

    if (Array.isArray(chats) && chats.length > 0) {
      for (let i = 0; i < chats.length; i++) {
        newRouterMap['chat' + i] = '/console/chat/' + i;
      }
    }

    setRouterMapState(newRouterMap);
    return newRouterMap;
  };

  useEffect(() => {
    let chats = localStorage.getItem('chats');
    if (chats) {
      try {
        chats = JSON.parse(chats);
        if (Array.isArray(chats)) {
          let chatItems = [];
          for (let i = 0; i < chats.length; i++) {
            let shouldSkip = false;
            let chat = {};
            for (let key in chats[i]) {
              let link = chats[i][key];
              if (typeof link !== 'string') continue; // 缂備胶铏庨崣搴ㄥ窗閺囩姵宕叉慨妯垮煐閻擄綁鏌ｉ幇闈涘濠㈣泛绉归弻锟犲礋闂堟稓浠╅梺鐑╁閸涱垳鐣堕梺鎸庢閸庡銆?
              if (link.startsWith('fluent') || link.startsWith('ccswitch')) {
                shouldSkip = true;
                break;
              }
              chat.text = key;
              chat.itemKey = 'chat' + i;
              chat.to = '/console/chat/' + i;
            }
            if (shouldSkip || !chat.text) continue; // 闂傚倷绶￠崜娆撴倶濠靛鍌ㄩ柕鍫濐槸缁犳娊鏌曟繛鍨姎鐎殿喖纾槐鎺斾沪閻愵兙浠㈤梺?
            chatItems.push(chat);
          }
          setChatItems(chatItems);
          updateRouterMapWithChats(chats);
        }
      } catch (e) {
        showError('Failed to load chat settings');
      }
    }
  }, []);

  // 闂備礁鎼粔鐑斤綖婢跺﹦鏆ゅù锝咁潟娴滃綊鏌熼幆褍鏆辨い銈呮嚇閹绗熼姘变哗缂備礁澧庨崑鐔煎箯鐎ｎ喖绀堢憸蹇涘几閸岀偞鈷戞い鎰╁焺濡茬兘鏌ら崹顐㈢伌闁诡垰鍟村畷鐔碱敊閼测晝孝闂備礁鎲￠〃鍡椕洪悢鐓幬?
  useEffect(() => {
    const currentPath = location.pathname;
    let matchingKey = Object.keys(routerMapState).find(
      (key) => routerMapState[key] === currentPath,
    );

    // 濠电姰鍨煎▔娑氣偓姘煎櫍楠炲啯绻濋崶銊ユ畯婵犵數濮撮崐鑸电椤栫偞鍋ｅ〒姘煎灠閻忥綁鏌?
    if (!matchingKey && currentPath.startsWith('/console/chat/')) {
      const chatIndex = currentPath.split('/').pop();
      if (!isNaN(chatIndex)) {
        matchingKey = 'chat' + chatIndex;
      } else {
        matchingKey = 'chat';
      }
    }

    // 濠电姷顣介埀顒€鍟块埀顒€缍婇幃妯诲緞閹邦剛顓奸梺璇″瀻閸愵亜甯撻梻浣告啞閻楁洜绱炴繝鍥у偍闁靛牆顦伴崕宥夋煕閺囥劌鐏￠柡鍡樼洴閺屻劌鈽夊Ο缁樻嫳濠电偞褰冨鈥愁嚕椤掍礁顕辩紒顔炬嚀娴滄儳顭跨捄渚Ъ闁告﹩鍓熼弻锝夊Ω閵夈儺浼冮梺?
    if (matchingKey) {
      setSelectedKeys([matchingKey]);
    }
  }, [location.pathname, routerMapState]);

  // 闂備胶鍎甸弲婊堝垂閸撲焦鏆滈柛顐ｆ礀缁狀喗淇婇姘儓缂傚秴鐭傞弻锝呂熼崹顔惧帿闂侀€炲苯鍘哥紒鈧担濮愪汗濠㈣埖鍔曠粈宀勬煛瀹ュ繒绱扮紒銊ゅ嵆閺岋繝宕惰閹界娀鏌?body class
  useEffect(() => {
    if (collapsed) {
      document.body.classList.add('sidebar-collapsed');
    } else {
      document.body.classList.remove('sidebar-collapsed');
    }
  }, [collapsed]);

  const SELECTED_COLOR = 'var(--semi-color-primary)';

  // 婵犵數鍋為幐绋款嚕閸洘鍋傞悗锝庡枟閸ゅ﹥銇勮箛鎾愁伀闁哄棙婢橀埥澶愬棘濞嗙偓歇閻熸粍婢樼粔鐟扮暦閿熺姴鍗虫い顐厴閸?
  const renderNavItem = (item) => {
    if (item.className === 'tableHiddle') return null;

    const isSelected = selectedKeys.includes(item.itemKey);
    const textColor = isSelected ? SELECTED_COLOR : 'inherit';

    return (
      <Nav.Item
        key={item.itemKey}
        itemKey={item.itemKey}
        text={
          <span
            className='truncate font-medium text-sm'
            style={{ color: textColor }}
          >
            {item.text}
          </span>
        }
        icon={
          <div className='sidebar-icon-container flex-shrink-0'>
            {getLucideIcon(item.itemKey, isSelected)}
          </div>
        }
        className={item.className}
      />
    );
  };

  // 婵犵數鍋為幐绋款嚕閸洘鍋傞悗锝庡厴閸嬫挸鈽夊▎蹇擃潙閻熸粍婢樼粔鐟扮暦閿熺姴鍗虫い顐厴閸?
  const renderSubItem = (item) => {
    if (item.items && item.items.length > 0) {
      const isSelected = selectedKeys.includes(item.itemKey);
      const textColor = isSelected ? SELECTED_COLOR : 'inherit';

      return (
        <Nav.Sub
          key={item.itemKey}
          itemKey={item.itemKey}
          text={
            <span
              className='truncate font-medium text-sm'
              style={{ color: textColor }}
            >
              {item.text}
            </span>
          }
          icon={
            <div className='sidebar-icon-container flex-shrink-0'>
              {getLucideIcon(item.itemKey, isSelected)}
            </div>
          }
        >
          {item.items.map((subItem) => {
            const isSubSelected = selectedKeys.includes(subItem.itemKey);
            const subTextColor = isSubSelected ? SELECTED_COLOR : 'inherit';

            return (
              <Nav.Item
                key={subItem.itemKey}
                itemKey={subItem.itemKey}
                text={
                  <span
                    className='truncate font-medium text-sm'
                    style={{ color: subTextColor }}
                  >
                    {subItem.text}
                  </span>
                }
              />
            );
          })}
        </Nav.Sub>
      );
    } else {
      return renderNavItem(item);
    }
  };

  return (
    <div
      className='sidebar-container'
      style={{
        width: 'var(--sidebar-current-width)',
      }}
    >
      <SkeletonWrapper
        loading={showSkeleton}
        type='sidebar'
        className=''
        collapsed={collapsed}
        showAdmin={isAdmin()}
      >
        <Nav
          className='sidebar-nav'
          defaultIsCollapsed={collapsed}
          isCollapsed={collapsed}
          onCollapseChange={toggleCollapsed}
          selectedKeys={selectedKeys}
          itemStyle='sidebar-nav-item'
          hoverStyle='sidebar-nav-item:hover'
          selectedStyle='sidebar-nav-item-selected'
          renderWrapper={({ itemElement, props }) => {
            const to =
              routerMapState[props.itemKey] || routerMap[props.itemKey];

            if (!to) return itemElement;

            return (
              <Link
                style={{ textDecoration: 'none' }}
                to={to}
                onClick={onNavigate}
              >
                {itemElement}
              </Link>
            );
          }}
          onSelect={(key) => {
            // 濠电姷顣介埀顒€鍟块埀顒€缍婇幃妯诲緞閹邦厼鈧兘鏌ｉ悢鍛婄凡婵絽锕弻锝夊Ω閵夈儺浠惧┑陇灏欓…鍫ヮ敊韫囨稒鍤戞い鎺戝€诲楣冩煟韫囨洖浠︽繛鍙夌墱濡叉劙骞嬮敂钘夊壄闂佸憡娲﹂崑鍡涘箺瀹ュ鐓犻柟绋挎捣閻﹦鈧娲滈崰鏍箚閸愵喖绀嬫い鎾跺仧閸橆剚淇婇悙顏勨偓妤€鈻嶉姀銏☆潟婵犻潧顑呯粈鍡樼箾閸℃ê濮堥柡鍡╀邯閹顦查柛銏＄叀閹搫鈻庨幘鏉戞濠电姴锕ら崯顐ょ矆?
            if (openedKeys.includes(key.itemKey)) {
              setOpenedKeys(openedKeys.filter((k) => k !== key.itemKey));
            }

            setSelectedKeys([key.itemKey]);
          }}
          openKeys={openedKeys}
          onOpenChange={(data) => {
            setOpenedKeys(data.openKeys);
          }}
        >
          {/* 闂備胶鍘у畷顒勬晝閵堝桅濠㈣埖鍔曠粈宀勬煕濠靛棗顏柛?*/}
          {hasSectionVisibleModules('chat') && (
            <div className='sidebar-section'>
              {!collapsed && (
                <div className='sidebar-group-label'>{t('聊天')}</div>
              )}
              {chatMenuItems.map((item) => renderSubItem(item))}
            </div>
          )}

          {/* 闂備胶顢婇惌鍥礃閵娧冨箑闂備礁鎲￠悷锕€顭垮Ο闂寸剨妞ゆ牜鍋涢弰?*/}
          {hasSectionVisibleModules('console') && (
            <>
              <Divider className='sidebar-divider' />
              <div>
                {!collapsed && (
                  <div className='sidebar-group-label'>{t('控制台')}</div>
                )}
                {workspaceItems.map((item) => renderNavItem(item))}
              </div>
            </>
          )}

          {/* 濠电偞鍨堕幖鈺傜濞嗗警褎寰勭€ｎ兘鏋栧銈嗘尵閸嬬喐淇婇崶顒佺厱闁哄诞鍕創闂?*/}
          {hasSectionVisibleModules('personal') && (
            <>
              <Divider className='sidebar-divider' />
              <div>
                {!collapsed && (
                  <div className='sidebar-group-label'>{t('个人中心')}</div>
                )}
                {financeItems.map((item) => renderNavItem(item))}
              </div>
            </>
          )}

          {/* 缂傚倷鑳舵刊瀵告閺囥垹绠栧┑鐘叉搐瀹告繃淇婇姘儓闂傚懏锕㈤弻?- 闂備礁鎲￠悷顖涚濠婂喛鑰挎い蹇撴娑撳秹鏌ㄥ☉妯侯仾闁稿﹦鍋ら弻娑樷槈濞呰櫕鍨甸—鍐磼閻愭彃寮烽梺鍛婃寙娴ｉ椹冲┑鐐村灦閹歌螞閸愵喖鍌ㄩ柕鍫濇川绾剧偓銇勯弮鍌氬付閻㈩垱甯￠幃瑙勬媴閸涘﹤鏆堝┑锛勫仜閸婂灝顕ｆ导鏉戠鐟滃绂?*/}
          {isAdmin() && hasSectionVisibleModules('admin') && (
            <>
              <Divider className='sidebar-divider' />
              <div>
                {!collapsed && (
                  <div className='sidebar-group-label'>{t('管理')}</div>
                )}
                {adminItems.map((item) => renderNavItem(item))}
              </div>
            </>
          )}
        </Nav>
      </SkeletonWrapper>

      {/* 闂佸湱鍘ч悺銊ッ洪悢鐓庣？闁圭虎鍠栫粻顔戒繆椤栨碍鎯堢紓宥呯焸閺岀喓绮欏▎鐐枅闂?*/}
      <div className='sidebar-collapse-button'>
        <SkeletonWrapper
          loading={showSkeleton}
          type='button'
          width={collapsed ? 36 : 156}
          height={24}
          className='w-full'
        >
          <Button
            theme='outline'
            type='tertiary'
            size='small'
            icon={
              <ChevronLeft
                size={16}
                strokeWidth={2.5}
                color='var(--semi-color-text-2)'
                style={{
                  transform: collapsed ? 'rotate(180deg)' : 'rotate(0deg)',
                }}
              />
            }
            onClick={toggleCollapsed}
            icononly={collapsed}
            style={
              collapsed
                ? { width: 36, height: 24, padding: 0 }
                : { padding: '4px 12px', width: '100%' }
            }
          >
            {!collapsed ? t('收起侧边栏') : null}
          </Button>
        </SkeletonWrapper>
      </div>
    </div>
  );
};

export default SiderBar;

