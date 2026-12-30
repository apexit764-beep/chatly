import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Inbox as InboxIcon,
  Users,
  BarChart3,
  Megaphone,
  UsersRound,
  Settings,
  Building2,
  Smartphone,
  PhoneCall,
  CreditCard,
  Sparkles,
  PanelRightClose,
  PanelRightOpen,
  MessageSquareWarning,
  Gift,
  Workflow,
  MessageCircleQuestion,
  Database,
  X,
} from 'lucide-react';

import { useTranslation } from '@/i18n/useTranslation';
import { useDataStore } from '@/store/useDataStore';
import { usePermission } from '@/hooks/usePermission';
import type { PermissionKey } from '@/types';
import { useUIStore } from '@/store/useUIStore';
import { SekaaLogo } from '@components/ui';
import { OnboardingReminder } from '@components/onboarding/OnboardingModal';
import { cn } from '@/utils/cn';

interface NavItem {
  to: string;
  label: string;
  icon: typeof InboxIcon;
  badgeKey?: 'inboxUnread';
  group: 'main' | 'manage' | 'system';
  /** Shown only to roles holding this permission. Absent: everyone (the settings hold each user's own profile). */
  permission?: PermissionKey;
}

const mainNav: NavItem[] = [
  { to: '/overview', label: 'نظرة عامة', icon: LayoutDashboard, group: 'main', permission: 'overview.view' },
  { to: '/inbox', label: 'المحادثات', icon: InboxIcon, badgeKey: 'inboxUnread', group: 'main', permission: 'conversations.view' },
  { to: '/contacts', label: 'جهات الاتصال', icon: Users, group: 'main', permission: 'contacts.view' },
  { to: '/reports', label: 'التقارير', icon: BarChart3, group: 'main', permission: 'reports.view' },
  { to: '/channels', label: 'الحسابات والربط', icon: Smartphone, group: 'manage', permission: 'channels.view' },
  { to: '/integrations', label: 'مصادر البيانات', icon: Database, group: 'manage', permission: 'integrations.view' },
  { to: '/numbers', label: 'الأرقام والاتصالات', icon: PhoneCall, group: 'manage', permission: 'numbers.view' },
  { to: '/departments', label: 'الأقسام', icon: Building2, group: 'manage', permission: 'departments.view' },
  { to: '/team', label: 'فريق العمل', icon: UsersRound, group: 'manage', permission: 'team.view' },
  { to: '/campaigns', label: 'الحملات التسويقية', icon: Megaphone, group: 'manage', permission: 'campaigns.view' },
  { to: '/ai-settings', label: 'إعدادات الذكاء الاصطناعي', icon: Sparkles, group: 'manage', permission: 'ai.view' },
  { to: '/assistant', label: 'مساعدك الذكي', icon: MessageCircleQuestion, group: 'system', permission: 'ai.view' },
  { to: '/chat-templates', label: 'قوالب المحادثة', icon: Workflow, group: 'system', permission: 'chat_templates.view' },
  { to: '/feedback', label: 'الشكاوى والاقتراحات', icon: MessageSquareWarning, group: 'system', permission: 'feedback.view' },
  { to: '/billing', label: 'الباقات والاشتراك', icon: CreditCard, group: 'system', permission: 'billing.view' },
  { to: '/referral', label: 'ادعُ واكسب', icon: Gift, group: 'system', permission: 'billing.view' },
  { to: '/settings', label: 'الإعدادات', icon: Settings, group: 'system' },
];

const GROUP_LABELS: Record<NavItem['group'], string> = {
  main: 'الرئيسية',
  manage: 'الإدارة',
  system: 'النظام',
};

const SIDEBAR_GRADIENT =
  'bg-[linear-gradient(180deg,#1E3A8A_0%,#1E40AF_45%,#172554_100%)] dark:bg-[linear-gradient(180deg,#0F172A_0%,#0B1424_50%,#06080F_100%)]';

export function IconSidebar(): JSX.Element {
  const { t } = useTranslation();
  const conversations = useDataStore((s) => s.conversations);
  const collapsed = useUIStore((s) => s.iconSidebarCollapsed);
  const toggleCollapsed = useUIStore((s) => s.toggleIconSidebar);
  const mobileNavOpen = useUIStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);
  const { pathname } = useLocation();
  // Picking a page closes the drawer; so does Escape.
  useEffect(() => setMobileNavOpen(false), [pathname, setMobileNavOpen]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setMobileNavOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen, setMobileNavOpen]);
  const { has } = usePermission();
  const inboxUnread = conversations.reduce((acc, c) => acc + (c.unreadCount > 0 ? 1 : 0), 0);

  const renderItem = (item: NavItem, collapsed = false): JSX.Element => {
    const Icon = item.icon;
    const badge = item.badgeKey === 'inboxUnread' ? inboxUnread : 0;

    if (collapsed) {
      return (
        <NavLink
          key={item.to}
          to={item.to}
          title={t(item.label)}
          className={({ isActive }) =>
            cn(
              'relative h-10 w-10 rounded-lg flex items-center justify-center transition-colors group',
              isActive
                ? 'bg-white/15 text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon className="h-[19px] w-[19px]" />
              {isActive && (
                <span className="absolute inset-y-1.5 end-0 w-1 rounded-s-md bg-sky-300" />
              )}
              {badge > 0 && (
                <span className="absolute -top-0.5 -end-0.5 h-4 min-w-4 px-1 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#172554]">
                  {badge}
                </span>
              )}
              <span className="absolute start-full ms-2 px-2 py-1 bg-[#111827] text-white text-small rounded-md opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap transition-opacity z-50">
                {t(item.label)}
              </span>
            </>
          )}
        </NavLink>
      );
    }

    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) =>
          cn(
            'relative h-10 flex items-center gap-3 px-3 rounded-lg transition-colors',
            isActive
              ? 'bg-white/15 text-white font-semibold'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon className="h-[19px] w-[19px] flex-shrink-0" />
            <span className="flex-1 text-body truncate">{t(item.label)}</span>
            {isActive && (
              <span className="absolute inset-y-2 end-0 w-1 rounded-s-md bg-sky-300" />
            )}
            {badge > 0 && (
              <span className="h-5 min-w-5 px-1.5 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {badge}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  const groupedNav = (['main', 'manage', 'system'] as const).map((g) => ({
    group: g,
    items: mainNav.filter((i) => i.group === g && (!i.permission || has(i.permission))),
  }));

  // === COLLAPSED ===
  const rail = (
      <aside
        className={cn(
          'w-[64px] flex-shrink-0 h-full sticky top-0 hidden lg:flex flex-col items-center py-3 z-30 text-white',
          SIDEBAR_GRADIENT,
        )}
      >
        {/* Brand */}
        <div className="relative group h-11 w-11 mb-3">
          <NavLink
            to="/overview"
            className="absolute inset-0 rounded-lg bg-white flex items-center justify-center group-hover:opacity-0 transition-opacity shadow-md"
            aria-label="Qhub"
          >
            <SekaaLogo className="h-7 w-7" />
          </NavLink>
          <button
            onClick={toggleCollapsed}
            title={t('توسعة السايدبار')}
            aria-label={t('توسعة السايدبار')}
            className="absolute inset-0 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <PanelRightOpen className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 flex-1 w-full items-center overflow-y-auto overflow-x-hidden py-1 min-h-0 scrollbar-thin">
          {groupedNav.map(({ group, items }) => (
            <div key={group} className="flex flex-col gap-1 items-center w-full pb-2">
              {items.map((i) => renderItem(i, true))}
              <div className="my-1 h-px w-7 bg-white/10 last:hidden" />
            </div>
          ))}
        </nav>

        <div className="flex flex-col items-center gap-1 mt-auto w-full flex-shrink-0">
          {has('settings.edit') && <OnboardingReminder collapsed />}
        </div>
      </aside>
  );

  // === EXPANDED (240px) — on small screens the same content is a drawer ===
  const expanded = (drawer: boolean): JSX.Element => (
    <>
      {/* Brand block */}
      <div className="h-14 px-4 flex items-center gap-2.5 border-b border-white/10 flex-shrink-0">
        <NavLink to="/overview" className="flex items-center gap-2.5 flex-1 min-w-0" aria-label="Qhub">
          <span className="h-9 w-9 rounded-lg bg-white flex items-center justify-center shadow-md flex-shrink-0">
            <SekaaLogo className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-h3 font-bold text-white leading-tight">Qhub</p>
            <p className="text-[10px] text-white/60 leading-tight">Multi-channel CRM</p>
          </div>
        </NavLink>
        <button
          onClick={drawer ? () => setMobileNavOpen(false) : toggleCollapsed}
          title={t(drawer ? 'إغلاق القائمة' : 'طيّ السايدبار')}
          aria-label={t(drawer ? 'إغلاق القائمة' : 'طيّ السايدبار')}
          className="h-8 w-8 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/10 hover:text-white transition-colors flex-shrink-0"
        >
          {drawer ? <X className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
        </button>
      </div>

      {/* Nav with grouped sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groupedNav.map(({ group, items }) => (
          <div key={group}>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/40">
              {t(GROUP_LABELS[group])}
            </p>
            <div className="space-y-0.5">
              {items.map((i) => renderItem(i))}
            </div>
          </div>
        ))}
      </nav>

      {/* Onboarding reminder */}
      <div className="px-3 pb-3 empty:hidden">
        {has('settings.edit') && <OnboardingReminder />}
      </div>
    </>
  );

  return (
    <>
      {collapsed ? rail : (
        <aside className={cn('w-[240px] flex-shrink-0 h-full sticky top-0 hidden lg:flex flex-col z-30 text-white', SIDEBAR_GRADIENT)}>
          {expanded(false)}
        </aside>
      )}
      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            className="lg:hidden fixed inset-0 z-[92] bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setMobileNavOpen(false)}
          >
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={t('القائمة')}
              onClick={(e) => e.stopPropagation()}
              className={cn('absolute inset-y-0 start-0 w-[270px] max-w-[85vw] flex flex-col text-white shadow-2xl', SIDEBAR_GRADIENT)}
            >
              {expanded(true)}
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
