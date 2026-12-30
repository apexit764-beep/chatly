import { useInternalCallsOn } from '@/store/useInternalPlanStore';
import { usePermission } from '@/hooks/usePermission';
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Moon,
  Languages,
  BookOpen,
  ChevronLeft,
  Menu,
  Search,
  X,
  CreditCard,
  Settings as SettingsIcon,
  LogOut,
  User as UserIcon,
  MessageSquareWarning,
  CheckCheck,
  MessageSquare,
  Megaphone,
  UserPlus,
  Phone,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useDataStore } from '@/store/useDataStore';
import { useVisibleNotifications } from '@/hooks/useVisibleNotifications';
import { useUIStore } from '@/store/useUIStore';
import { useThemeStore } from '@/store/useThemeStore';
import { useLanguageStore } from '@/store/useLanguageStore';
import { Avatar, useConfirm } from '@components/ui';
import { HeaderSearch } from '@components/ui/HeaderSearch';
import { AiQuestionsHeaderButton } from '@components/aiQuestions/AiQuestionsSection';
import { SoftphoneHost } from '@components/numbers/SoftphoneButton';
import { useSoftphoneStore } from '@/store/useSoftphoneStore';
import { newMissed, useInternalCallStore } from '@/store/useInternalCallStore';
import { getAppMode } from '@/utils/mode';
import { timeAgo } from '@/utils/format';
import { cn } from '@/utils/cn';
import { useTranslation } from '@/i18n/useTranslation';

const PAGE_LABELS: Record<string, string> = {
  '/inbox': 'المحادثات',
  '/overview': 'نظرة عامة',
  '/contacts': 'جهات الاتصال',
  '/reports': 'التقارير',
  '/channels': 'الحسابات والربط',
  '/departments': 'الأقسام',
  '/team': 'فريق العمل',
  '/campaigns': 'الحملات التسويقية',
  '/settings': 'الإعدادات',
  '/billing': 'الباقات والاشتراك',
  '/referral': 'ادعُ واكسب',
  '/developers': 'المطورين',
  '/integrations': 'مصادر البيانات',
  '/numbers': 'الأرقام والاتصالات',
  '/chat-templates': 'قوالب المحادثة',
  '/assistant': 'مساعدك الذكي',
  '/subscribe': 'الاشتراك',
  '/notifications': 'الإشعارات',
  '/ai-settings': 'إعدادات الذكاء الاصطناعي',
  '/knowledge-base': 'قاعدة المعرفة',
};

function currentPageLabel(pathname: string): string {
  // Find the longest matching prefix
  const match = Object.keys(PAGE_LABELS)
    .filter((p) => pathname.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  return match ? PAGE_LABELS[match] : '';
}

export function TopHeader(): JSX.Element {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { confirm } = useConfirm();
  const handleLogout = async (): Promise<void> => {
    const ok = await confirm({
      title: t('تسجيل الخروج؟'),
      message: t('هل أنت متأكد من تسجيل الخروج من حسابك؟ ستحتاج لتسجيل الدخول مرة أخرى للوصول إلى لوحة التحكم.'),
      variant: 'warning',
      confirmText: t('تسجيل الخروج'),
      cancelText: t('إلغاء'),
    });
    if (ok) logout();
  };
  const notifications = useVisibleNotifications();
  const markAllNotifsRead = useDataStore((s) => s.markAllNotificationsRead);
  const markNotifRead = useDataStore((s) => s.markNotificationRead);
  const notificationsOpen = useUIStore((s) => s.notificationsOpen);
  const setNotificationsOpen = useUIStore((s) => s.setNotificationsOpen);
  const toggleNotifications = useUIStore((s) => s.toggleNotifications);
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => setSearchOpen(false), [location.pathname]);
  const pageLabel = currentPageLabel(location.pathname);

  // Availability is read from — and written to — the signed-in user's own row in
  // the team list, so flipping it here shows up on /team and in assignment.
  const agents = useDataStore((s) => s.agents);
  const updateAgent = useDataStore((s) => s.updateAgent);
  const showToast = useUIStore((s) => s.showToast);
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);
  const selfAgent = useMemo(() => {
    if (!user) return null;
    const email = user.email.trim().toLowerCase();
    return agents.find((a) => a.email.trim().toLowerCase() === email)
      ?? agents.find((a) => a.name === user.name)
      ?? null;
  }, [agents, user]);
  const setAvailable = (next: boolean): void => {
    if (!selfAgent) return;
    updateAgent(selfAgent.id, { status: next ? 'online' : 'busy' });
    showToast(next ? t('تم تعيين الحالة: متاح') : t('تم تعيين الحالة: مشغول'), 'success');
  };

  return (
    <header className="h-14 bg-white dark:bg-surface-dark border-b border-border-light dark:border-border-dark flex items-center gap-2 px-3 md:gap-3 md:px-5 sticky top-0 z-20 flex-shrink-0">
      {/* Mobile menu toggle */}
      <button
        onClick={() => setMobileNavOpen(true)}
        className="lg:hidden flex-shrink-0 h-9 w-9 rounded-lg flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark"
        aria-label={t('القائمة')}
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Breadcrumb */}
      <nav className="hidden md:flex items-center gap-1.5 text-small">
        <Link to="/" className="text-muted-light dark:text-muted-dark hover:text-primary">Qhub</Link>
        <ChevronLeft className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark" />
        <span className="font-semibold">{t(pageLabel)}</span>
      </nav>

      {/* Search — on phones it opens from an icon, over the header, so the actions beside it stay reachable. */}
      <div className={cn('flex-1 justify-center', searchOpen ? 'flex absolute inset-0 z-10 items-center gap-2 px-3 bg-white dark:bg-surface-dark md:static md:px-0 md:bg-transparent' : 'hidden md:flex')}>
        <HeaderSearch />
        {searchOpen && (
          <button onClick={() => setSearchOpen(false)} aria-label={t('إغلاق البحث')} className="md:hidden flex-shrink-0 h-9 w-9 rounded-lg flex items-center justify-center text-muted-light dark:text-muted-dark">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <button
        onClick={() => setSearchOpen(true)}
        aria-label={t('بحث')}
        className="md:hidden me-auto flex-shrink-0 h-9 w-9 rounded-lg flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark"
      >
        <Search className="h-[18px] w-[18px]" />
      </button>

      {/* Action buttons */}
      <div className="flex items-center gap-1">
        {/*
          Knowledge base shortcut. It glows to draw the eye to the one page that
          makes the assistant's answers better; on the page itself it settles
          into a plain active state, since there is nowhere left to point.
        */}
        <NavLink
          to="/knowledge-base"
          title={t('قاعدة المعرفة')}
          aria-label={t('قاعدة المعرفة')}
          className={({ isActive }) => cn(
            'relative h-9 w-9 rounded-lg flex items-center justify-center text-primary dark:text-[#60A5FA] transition-colors',
            isActive ? 'bg-primary/10' : 'qh-kb-glow hover:bg-primary/10',
          )}
        >
          <BookOpen className="h-[18px] w-[18px]" />
        </NavLink>
        {getAppMode() === 'client' && <SoftphoneHost />}
        {getAppMode() === 'client' && <AiQuestionsHeaderButton />}
        <div className="relative">
          <button
            onClick={toggleNotifications}
            title={`${unreadNotifs} ${t('إشعار جديد')}`}
            aria-label={t('الإشعارات')}
            className="relative h-9 w-9 rounded-lg flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current transition-colors"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadNotifs > 0 && (
              <span className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-danger ring-2 ring-white dark:ring-surface-dark" />
            )}
          </button>
          {notificationsOpen && (
            <NotificationsDropdown
              notifications={notifications}
              unreadCount={unreadNotifs}
              onClose={() => setNotificationsOpen(false)}
              onMarkAllRead={markAllNotifsRead}
              onItemClick={(n) => {
                markNotifRead(n.id);
                if (n.link) navigate(n.link);
                else if (n.type === 'conversation' || n.type === 'message') navigate('/inbox');
                else if (n.type === 'campaign') navigate('/campaigns');
                setNotificationsOpen(false);
              }}
            />
          )}
        </div>
      </div>

      {/* Divider */}
      <div className="hidden sm:block h-7 w-px bg-border-light dark:bg-border-dark mx-1" />

      {/* Profile chip */}
      {user && (
        <ProfileChip
          user={user}
          open={profileOpen}
          onToggle={() => setProfileOpen((v) => !v)}
          onClose={() => setProfileOpen(false)}
          onLogout={handleLogout}
          available={selfAgent ? selfAgent.status !== 'busy' : null}
          onAvailableChange={setAvailable}
        />
      )}

    </header>
  );
}

function ProfileChip({
  user,
  open,
  onToggle,
  onClose,
  onLogout,
  available,
  onAvailableChange,
}: {
  user: { name: string; email: string; role: 'admin' | 'client' };
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onLogout: () => void;
  /** null when the signed-in user has no row in the team list — then no switch is shown. */
  available: boolean | null;
  onAvailableChange: (next: boolean) => void;
}): JSX.Element {
  const { t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const missedCalls = useInternalCallStore((s) => newMissed(s.log, s.seenAt));
  const canInternal = useInternalCallsOn();
  const client = getAppMode() === 'client' && canInternal;
  const roleLabel = user.role === 'admin' ? t('مدير الحساب') : t('موظف');
  const dotColor = available === false ? 'bg-warning' : 'bg-success';
  return (
    <div className="relative">
      <button
        onClick={onToggle}
        className="flex items-center gap-2.5 ps-1.5 pe-2.5 py-1 rounded-lg hover:bg-bg-light dark:hover:bg-bg-dark transition-colors"
        aria-label={t('قائمة المستخدم')}
      >
        <div className="relative">
          <Avatar name={user.name} size="sm" />
          <span className={cn('absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-surface-dark', dotColor)} />
          {client && missedCalls > 0 && (
            <span className="absolute -top-1 -start-1 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-bold leading-4 text-center ring-2 ring-white dark:ring-surface-dark" title={`${missedCalls} مكالمة داخلية لم تُرد`}>{missedCalls}</span>
          )}
        </div>
        <div className="hidden sm:block text-right leading-tight">
          <p className="text-small font-semibold">{user.name}</p>
          <p className="text-[10.5px] text-muted-light dark:text-muted-dark text-right">{roleLabel}</p>
        </div>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={onClose} />
          <div className="absolute end-0 top-full mt-2 w-60 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1.5 z-40">
            <div className="px-3 py-2.5 border-b border-border-light dark:border-border-dark flex items-center gap-2.5">
              <Avatar name={user.name} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-body font-semibold truncate">{user.name}</p>
                <p className="text-[11px] text-muted-light dark:text-muted-dark truncate">{user.email}</p>
              </div>
            </div>
            {available !== null && (
              <div className="px-3 py-2.5 border-b border-border-light dark:border-border-dark flex items-center gap-2.5">
                <span className={cn('h-2.5 w-2.5 rounded-full flex-shrink-0', dotColor)} />
                <div className="flex-1 min-w-0">
                  <p className="text-body font-medium leading-tight">{available ? t('متاح') : t('مشغول')}</p>
                  <p className="text-[11px] text-muted-light dark:text-muted-dark leading-tight mt-0.5">
                    {available ? t('تصلك محادثات جديدة') : t('لن تصلك محادثات جديدة')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAvailableChange(!available)}
                  role="switch"
                  aria-checked={available}
                  aria-label={t('الحالة')}
                  title={available ? t('متاح — اضغط للتحويل إلى مشغول') : t('مشغول — اضغط للتحويل إلى متاح')}
                  className={cn(
                    'relative h-5 w-9 rounded-full transition-colors flex-shrink-0',
                    available ? 'bg-success' : 'bg-warning',
                  )}
                >
                  <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', available ? 'end-0.5' : 'start-0.5')} />
                </button>
              </div>
            )}
            {client && (
              <button type="button" onClick={() => { openPhone({ tab: 'team' }); onClose(); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark">
                <Phone className="h-4 w-4 text-success" />
                <span className="flex-1 text-start">{t('اتصل بزميل')}</span>
                {missedCalls > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold leading-[18px] text-center">{missedCalls}</span>}
              </button>
            )}
            <NavLink to="/settings?tab=profile" onClick={onClose} className="flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark">
              <UserIcon className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span>{t('الملف الشخصي')}</span>
            </NavLink>
            <NavLink to="/billing" onClick={onClose} className="flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark">
              <CreditCard className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span>{t('الفوترة والاشتراك')}</span>
            </NavLink>
            <NavLink to="/feedback" onClick={onClose} className="flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark">
              <MessageSquareWarning className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span>{t('الشكاوي والاقتراحات')}</span>
            </NavLink>
            <NavLink to="/settings" onClick={onClose} className="flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark">
              <SettingsIcon className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span>{t('الإعدادات')}</span>
            </NavLink>
            {/*
              Display preferences live here rather than in the header: they are
              set once and rarely touched, so they do not earn a permanent slot
              next to notifications. The menu stays open while they change, so
              the switch is seen taking effect.
            */}
            <div className="h-px bg-border-light dark:bg-border-dark my-1" />
            <div className="flex items-center gap-2.5 px-3 py-2 text-body">
              <Moon className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span className="flex-1">{t('الوضع الداكن')}</span>
              <button
                type="button"
                onClick={toggleTheme}
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label={t('الوضع الداكن')}
                className={cn(
                  'relative h-5 w-9 rounded-full transition-colors flex-shrink-0',
                  theme === 'dark' ? 'bg-primary' : 'bg-border-light dark:bg-border-dark',
                )}
              >
                <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', theme === 'dark' ? 'end-0.5' : 'start-0.5')} />
              </button>
            </div>
            <div className="flex items-center gap-2.5 px-3 py-2 text-body">
              <Languages className="h-4 w-4 text-muted-light dark:text-muted-dark" />
              <span className="flex-1">{t('اللغة')}</span>
              <div role="radiogroup" aria-label={t('اللغة')} className="flex items-center p-0.5 rounded-full bg-bg-light dark:bg-bg-dark flex-shrink-0">
                {([['ar', 'عربي'], ['en', 'EN']] as const).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={language === code}
                    onClick={() => setLanguage(code)}
                    className={cn(
                      'h-6 px-2.5 rounded-full text-[11px] font-semibold transition-colors',
                      language === code
                        ? 'bg-white dark:bg-surface-dark text-primary shadow-sm'
                        : 'text-muted-light dark:text-muted-dark hover:text-current',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-px bg-border-light dark:bg-border-dark my-1" />
            <button
              onClick={() => { onClose(); onLogout(); }}
              className={cn('w-full flex items-center gap-2.5 px-3 py-2 text-body text-danger hover:bg-danger/10 text-start')}
            >
              <LogOut className="h-4 w-4" />
              <span>{t('تسجيل الخروج')}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const NOTIF_ICON: Record<string, JSX.Element> = {
  conversation: <UserPlus className="h-4 w-4 text-primary" />,
  message: <MessageSquare className="h-4 w-4 text-primary" />,
  campaign: <Megaphone className="h-4 w-4 text-primary" />,
  system: <Bell className="h-4 w-4 text-primary" />,
};

interface NotifItem {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  type: 'conversation' | 'message' | 'campaign' | 'system';
  link?: string;
}

function NotificationsDropdown({
  notifications,
  unreadCount,
  onClose,
  onMarkAllRead,
  onItemClick,
}: {
  notifications: NotifItem[];
  unreadCount: number;
  onClose: () => void;
  onMarkAllRead: () => void;
  onItemClick: (n: NotifItem) => void;
}): JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div className="absolute end-0 top-full mt-2 w-[360px] max-w-[92vw] max-sm:fixed max-sm:inset-x-3 max-sm:top-14 max-sm:mt-0 max-sm:w-auto max-sm:max-w-none bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover z-40 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-light dark:border-border-dark">
          <div className="flex items-center gap-2">
            <h4 className="text-body font-bold">{t('الإشعارات')}</h4>
            {unreadCount > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                {unreadCount} {t('جديد')}
              </span>
            )}
          </div>
          {notifications.length > 0 && unreadCount > 0 && (
            <button
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {t('تعليم الكل كمقروءة')}
            </button>
          )}
        </div>

        {/* List */}
        <div className="max-h-[440px] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <div className="h-12 w-12 mx-auto rounded-full bg-bg-light dark:bg-bg-dark flex items-center justify-center mb-3">
                <Bell className="h-5 w-5 text-muted-light dark:text-muted-dark" />
              </div>
              <p className="text-small text-muted-light dark:text-muted-dark">{t('لا توجد إشعارات')}</p>
            </div>
          ) : (
            <div className="divide-y divide-border-light dark:divide-border-dark">
              {notifications.slice(0, 6).map((n) => (
                <button
                  key={n.id}
                  onClick={() => onItemClick(n)}
                  className={cn(
                    'w-full text-start flex gap-3 px-4 py-3 hover:bg-bg-light dark:hover:bg-bg-dark transition-colors',
                    !n.read && 'bg-primary/[0.03]'
                  )}
                >
                  <div className="h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark">
                    {NOTIF_ICON[n.type]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className={cn('text-small truncate flex-1', !n.read ? 'font-bold' : 'font-semibold')}>{n.title}</p>
                      {!n.read && (
                        <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                      <span className="text-[10px] text-muted-light dark:text-muted-dark whitespace-nowrap flex-shrink-0">
                        {timeAgo(n.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-light dark:text-muted-dark line-clamp-2 leading-relaxed">{n.body}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <Link
            to="/notifications"
            onClick={onClose}
            className="block border-t border-border-light dark:border-border-dark py-2.5 text-center text-small font-semibold text-primary hover:bg-primary/5 transition-colors"
          >
            {t('عرض كل الإشعارات')}
            {notifications.length > 6 && (
              <span className="text-muted-light dark:text-muted-dark font-normal"> ({notifications.length})</span>
            )}
          </Link>
        )}
      </div>
    </>
  );
}
