import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from '@/i18n/useTranslation';
import {
  Edit2,
  Trash2,
  UserPlus,
  Mail,
  Shield,
  Search,
  Filter,
  Send,
  Clock,
  X,
  CheckCircle2,
  Check,
  AlertCircle,
  MoreHorizontal,
  RefreshCw,
  Pause,
  Users,
  LayoutGrid,
  List,
  MessageSquare,
  Bot,
  PhoneCall,
} from 'lucide-react';
import {
  Avatar,
  Card,
  ChannelIcon,
  Drawer,
  FilterDropdown,
  Input,
  PhoneField,
  PHONE_COUNTRIES,
  useConfirm,
  InfoTip,
} from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { useUIStore } from '@/store/useUIStore';
import { agentStatusColor, agentStatusLabel } from '@/utils/labels';
import { timeAgo } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { Agent, InvitationStatus } from '@/types';
import { CallColleagueButton, InternalCallsLogModal } from '@components/internalCalls/InternalCallParts';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { PlanLimitModal } from '@components/billing/PlanLimitModal';
import { AiAgentsTab } from '@components/team/AiAgentsTab';

export default function Team(): JSX.Element {
  const allAgents = useDataStore((s) => s.agents);
  // AI agents have their own tab; this list is the people.
  const agents = useMemo(() => allAgents.filter((a) => !a.isAi), [allAgents]);
  const [callsOpen, setCallsOpen] = useState(false);
  const aiCount = allAgents.length - agents.length;
  const channels = useDataStore((s) => s.channels);
  const departments = useDataStore((s) => s.departments);
  const conversations = useDataStore((s) => s.conversations);
  const roles = useDataStore((s) => s.roles);
  const updateAgent = useDataStore((s) => s.updateAgent);
  const deleteAgent = useDataStore((s) => s.deleteAgent);
  const inviteAgent = useDataStore((s) => s.inviteAgent);
  const { agentsReached } = usePlanLimits();
  const [planLimitOpen, setPlanLimitOpen] = useState(false);
  const resendInvitation = useDataStore((s) => s.resendInvitation);
  const cancelInvitation = useDataStore((s) => s.cancelInvitation);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const { t } = useTranslation();

  // Drawer state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [drawer, setDrawer] = useState<Agent | null>(null);
  const [form, setForm] = useState<{
    name: string;
    email: string;
    phoneCode: string;
    phone: string;
    roleId: string;
    departments: string[];
    channels: string[];
    maxConcurrent: number;
    timezone: string;
    whStart: string;
    whEnd: string;
    whEnabled: boolean;
    whDays: number[];
    hidePhoneNumbers: boolean;
  }>({
    name: '',
    email: '',
    phoneCode: '+968',
    phone: '',
    roleId: 'role_support',
    departments: [],
    channels: [],
    maxConcurrent: 0,
    timezone: 'Asia/Muscat',
    whStart: '09:00',
    whEnd: '18:00',
    whEnabled: true,
    whDays: [0, 1, 2, 3, 4],
    hidePhoneNumbers: false,
  });

  // Filters
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | InvitationStatus>('all');
  const [filterDept, setFilterDept] = useState<string>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // View mode (cards default)
  const [view, setView] = useState<'cards' | 'table'>(() => {
    if (typeof window === 'undefined') return 'cards';
    const saved = localStorage.getItem('qhub_team_view') as 'cards' | 'table' | null;
    return saved ?? 'cards';
  });
  const setViewPersisted = (v: 'cards' | 'table'): void => {
    setView(v);
    try { localStorage.setItem('qhub_team_view', v); } catch { /* ignore */ }
  };

  // Pagination
  const [page, setPage] = useState(0);
  const pageSize = view === 'cards' ? 12 : 10;

  const counts = {
    total: agents.length,
    active: agents.filter((a) => a.invitationStatus === 'active' && a.status === 'online').length,
    pending: agents.filter((a) => a.invitationStatus === 'pending').length,
    suspended: agents.filter((a) => a.invitationStatus === 'suspended').length,
  };

  const filtered = useMemo(() => {
    return agents.filter((a) => {
      if (search) {
        const q = search.toLowerCase();
        if (!a.name.toLowerCase().includes(q) && !a.email.toLowerCase().includes(q)) return false;
      }
      if (filterRole !== 'all' && a.roleId !== filterRole) return false;
      if (filterStatus !== 'all' && a.invitationStatus !== filterStatus) return false;
      if (filterDept !== 'all' && !a.departments.includes(filterDept)) return false;
      return true;
    });
  }, [agents, search, filterRole, filterStatus, filterDept]);

  const activeFilters = (filterRole !== 'all' ? 1 : 0) + (filterStatus !== 'all' ? 1 : 0) + (filterDept !== 'all' ? 1 : 0);
  const clearFilters = (): void => { setFilterRole('all'); setFilterStatus('all'); setFilterDept('all'); setPage(0); };

  // Paginate
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);

  // Bulk actions
  const toggleSelect = (id: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleAll = (): void => {
    if (pageRows.every((a) => selected.has(a.id))) {
      setSelected((prev) => {
        const next = new Set(prev);
        pageRows.forEach((a) => next.delete(a.id));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        pageRows.forEach((a) => next.add(a.id));
        return next;
      });
    }
  };
  const clearSelection = (): void => setSelected(new Set());

  // Invite/edit
  const openInvite = (): void => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      phoneCode: '+968',
      phone: '',
      roleId: 'role_support',
      departments: [],
      channels: [],
      maxConcurrent: 0,
      timezone: 'Asia/Muscat',
      whStart: '09:00',
      whEnd: '18:00',
      whEnabled: true,
      whDays: [0, 1, 2, 3, 4],
      hidePhoneNumbers: false,
    });
    setInviteOpen(true);
  };
  const openEdit = (a: Agent): void => {
    setEditing(a);
    // Longest dial code wins, so +968 is not mistaken for +96 or +9.
    const dial = a.phone
      ? [...PHONE_COUNTRIES].sort((x, y) => y.code.length - x.code.length).find((c) => a.phone!.startsWith(c.code))
      : undefined;
    const code = dial?.code ?? '+968';
    const local = dial ? a.phone!.slice(dial.code.length) : '';
    setForm({
      name: a.name,
      email: a.email,
      phoneCode: code,
      phone: local,
      roleId: a.roleId,
      departments: a.departments,
      channels: a.channels,
      maxConcurrent: a.maxConcurrent ?? 0,
      timezone: a.timezone ?? 'Asia/Muscat',
      whStart: a.workingHours?.start ?? '09:00',
      whEnd: a.workingHours?.end ?? '18:00',
      whEnabled: a.workingHours?.enabled ?? true,
      whDays: a.workingHours?.days ?? [0, 1, 2, 3, 4],
      hidePhoneNumbers: a.hidePhoneNumbers ?? false,
    });
    setInviteOpen(true);
  };
  // The agent page sends «تعديل» here as ?edit=<id>; open that agent's form once.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'ai' ? 'ai' : 'people';
  const editParam = searchParams.get('edit');
  useEffect(() => {
    if (!editParam) return;
    const target = agents.find((a) => a.id === editParam);
    setSearchParams({}, { replace: true });
    if (target) openEdit(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam]);
  // An invitation has nothing to show yet, so it keeps the quick view; everyone else has a page.
  const navigate = useNavigate();
  const openAgent = (a: Agent): void => {
    if (a.invitationStatus === 'pending') setDrawer(a);
    else navigate(`/team/${a.id}`);
  };
  const submit = (): void => {
    if (!form.name.trim()) { showToast(t('أدخل اسم الموظف'), 'error'); return; }
    if (!form.email.trim()) { showToast(t('أدخل البريد الإلكتروني'), 'error'); return; }
    if (!/^\S+@\S+\.\S+$/.test(form.email)) { showToast(t('بريد إلكتروني غير صحيح'), 'error'); return; }
    // Optional: only stored when actually filled in, so a blank field leaves no dangling country code.
    const fullPhone = form.phone.trim() ? `${form.phoneCode}${form.phone.trim()}` : undefined;
    const workingHours = { enabled: form.whEnabled, start: form.whStart, end: form.whEnd, days: form.whDays };
    if (editing) {
      updateAgent(editing.id, {
        name: form.name,
        email: form.email,
        roleId: form.roleId,
        departments: form.departments,
        channels: form.channels,
        maxConcurrent: form.maxConcurrent,
        timezone: form.timezone,
        workingHours,
        hidePhoneNumbers: form.hidePhoneNumbers,
        phone: fullPhone,
      });
      showToast(t('تم تحديث الموظف'), 'success');
    } else {
      // The form fills in normally; the limit only bites when the invite is sent.
      if (agentsReached) {
        setPlanLimitOpen(true);
        return;
      }
      inviteAgent({
        name: form.name,
        email: form.email,
        roleId: form.roleId,
        departments: form.departments,
        channels: form.channels,
        phone: fullPhone,
      });
      showToast(t(`تم إرسال دعوة إلى ${form.email}`), 'success');
    }
    setInviteOpen(false);
  };

  // Single-row actions
  const removeAgent = async (a: Agent): Promise<void> => {
    const ok = await confirm({
      title: t(`حذف ${a.name}؟`),
      message: t('سيتم إزالته من الأقسام والقنوات. لن يمكنه الوصول مرة أخرى.'),
      variant: 'danger',
      confirmText: t('حذف'),
    });
    if (ok) {
      deleteAgent(a.id);
      showToast(t('تم الحذف'), 'success');
    }
  };
  const toggleSuspend = (a: Agent): void => {
    const newStatus: InvitationStatus = a.invitationStatus === 'suspended' ? 'active' : 'suspended';
    // Bringing someone back takes a seat, so it is held to the plan like an invitation.
    if (newStatus === 'active' && agentsReached) {
      setPlanLimitOpen(true);
      return;
    }
    updateAgent(a.id, { invitationStatus: newStatus, planSuspended: undefined });
    showToast(newStatus === 'suspended' ? t('تم تعطيل الحساب') : t('تم إعادة التفعيل'), 'success');
  };

  // Bulk actions
  const bulkDelete = async (): Promise<void> => {
    const ok = await confirm({
      title: t(`حذف ${selected.size} موظف؟`),
      message: t('لا يمكن التراجع'),
      variant: 'danger',
      confirmText: t('حذف الكل'),
    });
    if (ok) {
      Array.from(selected).forEach((id) => deleteAgent(id));
      showToast(t(`تم حذف ${selected.size} موظف`), 'success');
      clearSelection();
    }
  };
  const bulkSuspend = (): void => {
    Array.from(selected).forEach((id) => updateAgent(id, { invitationStatus: 'suspended' }));
    showToast(t(`تم تعطيل ${selected.size} موظف`), 'success');
    clearSelection();
  };

  const isEmpty = agents.length === 0;
  const noResults = filtered.length === 0 && !isEmpty;
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((a) => selected.has(a.id));

  return (
    <div className="p-4 lg:p-6 space-y-5 page-fade">
      <InternalCallsLogModal open={callsOpen} onClose={() => setCallsOpen(false)} />
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-h1 font-bold">{t('فريق العمل')}</h1>
          <p className="text-body text-muted-light dark:text-muted-dark mt-1">
            {t('أدر فريقك، أدِر صلاحياتهم وادعُ موظفين جدد')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCallsOpen(true)}
            className="h-10 px-4 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark flex items-center gap-2"
          >
            <PhoneCall className="h-4 w-4" /> {t('المكالمات الداخلية')}
          </button>
          <Link
            to="/team/roles"
            className="h-10 px-4 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark flex items-center gap-2"
          >
            <Shield className="h-4 w-4" /> {t('الأدوار والصلاحيات')}
          </Link>
          {tab === 'people' && (
            <button
              onClick={openInvite}
              className="h-10 px-4 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium flex items-center gap-2"
            >
              <Send className="h-4 w-4" /> {t('دعوة موظف')}
            </button>
          )}
        </div>
      </div>

      <div className="flex w-fit gap-1 rounded-full border border-border-light bg-white p-1 dark:border-border-dark dark:bg-surface-dark">
        {([['people', 'الموظفون', agents.length], ['ai', 'الموظفون الأذكياء', aiCount]] as const).map(([k, label, count]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSearchParams(k === 'ai' ? { tab: 'ai' } : {}, { replace: true })}
            className={cn('flex h-9 items-center gap-1.5 rounded-full px-4 text-small font-semibold transition-colors', tab === k ? 'bg-primary text-white' : 'text-muted-light hover:text-current dark:text-muted-dark')}
          >
            {k === 'ai' && <Bot className="h-4 w-4" />}
            {t(label)}
            <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', tab === k ? 'bg-white/25' : 'bg-bg-light dark:bg-bg-dark')}>{count}</span>
          </button>
        ))}
      </div>

      {/* Empty state — no team yet */}
      {tab === 'ai' ? (
        <AiAgentsTab />
      ) : isEmpty ? (
        <Card className="p-12 text-center">
          <div className="h-16 w-16 mx-auto rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
            <Users className="h-8 w-8" />
          </div>
          <h3 className="text-h3 font-bold">{t('ابدأ ببناء فريقك')}</h3>
          <p className="text-body text-muted-light dark:text-muted-dark mt-1 max-w-md mx-auto">
            {t('ادعُ أول موظف من فريقك للوصول إلى المنصة عبر بريده الإلكتروني')}
          </p>
          <button
            onClick={openInvite}
            className="mt-5 h-11 px-6 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-semibold flex items-center gap-2 mx-auto"
          >
            <Send className="h-4 w-4" /> {t('ادعُ أول موظف')}
          </button>
        </Card>
      ) : (
        <>
        <Card className="overflow-hidden">
          {/* Toolbar */}
          <div className="p-3 border-b border-border-light dark:border-border-dark flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56 flex-shrink-0">
              <Search className="h-4 w-4 absolute end-3 top-1/2 -translate-y-1/2 text-muted-light dark:text-muted-dark" />
              <input
                type="text"
                placeholder={t('ابحث بالاسم أو البريد...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 ps-3 pe-9 rounded-full bg-bg-light dark:bg-bg-dark border border-transparent text-small focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <FilterDropdown
                label={t('الدور')}
                value={filterRole}
                noFilterValue="all"
                onChange={setFilterRole}
                options={[
                  { value: 'all', label: t('كل الأدوار') },
                  ...roles.map((r) => ({
                    value: r.id,
                    label: r.name,
                    leading: <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />,
                  })),
                ]}
              />
              <FilterDropdown
                label={t('الحالة')}
                value={filterStatus}
                noFilterValue="all"
                onChange={(v) => setFilterStatus(v as 'all' | InvitationStatus)}
                options={[
                  { value: 'all', label: t('كل الحالات') },
                  { value: 'active', label: t('نشط'), leading: <span className="h-2 w-2 rounded-full bg-success" /> },
                  { value: 'pending', label: t('بانتظار الدعوة'), leading: <span className="h-2 w-2 rounded-full bg-warning" /> },
                  { value: 'suspended', label: t('معلّق'), leading: <span className="h-2 w-2 rounded-full bg-danger" /> },
                ]}
              />
              <FilterDropdown
                label={t('القسم')}
                value={filterDept}
                noFilterValue="all"
                onChange={setFilterDept}
                searchable
                searchPlaceholder={t('ابحث عن قسم...')}
                options={[
                  { value: 'all', label: t('كل الأقسام') },
                  ...departments.map((d) => ({
                    value: d.id,
                    label: d.name,
                    leading: <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />,
                  })),
                ]}
              />
              {activeFilters > 0 && (
                <button
                  onClick={clearFilters}
                  className="h-8 px-2.5 rounded-md text-[12px] font-medium text-danger hover:bg-danger/10 flex items-center gap-1"
                >
                  <X className="h-3 w-3" /> {t('مسح الكل')}
                </button>
              )}
            </div>
            <div className="ms-auto flex items-center bg-bg-light dark:bg-bg-dark rounded-full p-0.5">
              <button
                onClick={() => setViewPersisted('cards')}
                title={t('عرض البطاقات')}
                aria-label={t('عرض البطاقات')}
                aria-pressed={view === 'cards'}
                className={cn(
                  'h-8 w-8 rounded-full flex items-center justify-center transition-colors',
                  view === 'cards' ? 'bg-white dark:bg-surface-dark shadow-sm text-primary' : 'text-muted-light dark:text-muted-dark hover:text-current',
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewPersisted('table')}
                title={t('عرض الجدول')}
                aria-label={t('عرض الجدول')}
                aria-pressed={view === 'table'}
                className={cn(
                  'h-8 w-8 rounded-full flex items-center justify-center transition-colors',
                  view === 'table' ? 'bg-white dark:bg-surface-dark shadow-sm text-primary' : 'text-muted-light dark:text-muted-dark hover:text-current',
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bulk action bar */}
          {selected.size > 0 && (
            <div className="px-4 py-2.5 bg-primary/5 border-t border-primary/20 flex items-center justify-between gap-2 flex-wrap">
              <p className="text-small font-medium">
                <strong className="text-primary">{selected.size}</strong> {t('موظف مُحدّد')}
              </p>
              <div className="flex items-center gap-1.5">
                <button onClick={bulkSuspend} className="h-8 px-3 rounded-full bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark flex items-center gap-1.5">
                  <Pause className="h-3.5 w-3.5" /> {t('تعطيل')}
                </button>
                <button onClick={bulkDelete} className="h-8 px-3 rounded-full bg-danger/10 text-danger text-small font-medium hover:bg-danger/20 flex items-center gap-1.5">
                  <Trash2 className="h-3.5 w-3.5" /> {t('حذف')}
                </button>
                <button onClick={clearSelection} className="text-small text-muted-light dark:text-muted-dark hover:text-current">
                  {t('إلغاء التحديد')}
                </button>
              </div>
            </div>
          )}
        </Card>

        {/* Body — empty / cards (standalone) / table (in a Card) */}
        {noResults ? (
          <Card className="p-12 text-center">
            <div className="h-12 w-12 mx-auto rounded-full bg-muted-light/10 text-muted-light flex items-center justify-center mb-2">
              <Search className="h-5 w-5" />
            </div>
            <p className="text-body font-semibold">{t('لا نتائج')}</p>
            <p className="text-small text-muted-light dark:text-muted-dark mt-1">
              {t('جرّب بحث آخر أو امسح الفلاتر')}
            </p>
            {(activeFilters > 0 || search) && (
              <button
                onClick={() => { clearFilters(); setSearch(''); }}
                className="mt-3 h-8 px-3 rounded-full text-small text-primary hover:bg-primary/10"
              >
                {t('مسح كل البحث والفلاتر')}
              </button>
            )}
          </Card>
        ) : view === 'cards' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {pageRows.map((a) => {
                const role = roles.find((r) => r.id === a.roleId);
                const active = conversations.filter((c) => c.assignedTo === a.id && c.status !== 'closed').length;
                const agentChannels = channels.filter((c) => a.channels.includes(c.id));
                const agentDepts = departments.filter((d) => a.departments.includes(d.id));
                const isPending = a.invitationStatus === 'pending';
                const isSuspended = a.invitationStatus === 'suspended';
                const isSelected = selected.has(a.id);
                const uniqueChannelTypes = Array.from(new Set(agentChannels.map((c) => c.type)));
                return (
                  <div
                    key={a.id}
                    className={cn(
                      'group relative rounded-card border bg-white dark:bg-surface-dark p-5 transition-all flex flex-col',
                      isSelected
                        ? 'border-primary/50 ring-2 ring-primary/10'
                        : 'border-border-light dark:border-border-dark hover:border-primary/30 hover:shadow-md',
                      isPending && 'opacity-80',
                    )}
                  >
                    {/* Top toolbar: edit + delete, always visible (left of card) */}
                    <div
                      className="absolute top-3 end-3 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isPending ? (
                        <>
                          <button onClick={() => { resendInvitation(a.id); showToast(t('تم إعادة إرسال الدعوة'), 'success'); }} className="h-7 w-7 rounded-lg text-muted-light dark:text-muted-dark hover:bg-primary/10 hover:text-primary flex items-center justify-center" title={t('إعادة إرسال الدعوة')}>
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => { cancelInvitation(a.id); showToast(t('تم إلغاء الدعوة'), 'success'); }} className="h-7 w-7 rounded-lg text-muted-light dark:text-muted-dark hover:bg-danger/10 hover:text-danger flex items-center justify-center" title={t('إلغاء الدعوة')}>
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          {!isSuspended && <CallColleagueButton agent={a} />}
                          {!isSuspended && (
                            <button
                              onClick={() => {
                                const s = a.status === 'busy' ? 'online' : 'busy';
                                updateAgent(a.id, { status: s });
                                showToast(s === 'busy' ? t('تم تعيين الحالة: مشغول') : t('تم تعيين الحالة: متاح'), 'success');
                              }}
                              className={cn('h-7 w-7 rounded-lg flex items-center justify-center', a.status === 'busy' ? 'text-warning hover:bg-warning/10' : 'text-muted-light dark:text-muted-dark hover:bg-warning/10 hover:text-warning')}
                              title={a.status === 'busy' ? t('متاح — إلغاء وضع مشغول') : t('مشغول — تفعيل وضع مشغول')}
                            >
                              <Pause className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button onClick={() => openEdit(a)} className="h-7 w-7 rounded-lg text-muted-light dark:text-muted-dark hover:bg-primary/10 hover:text-primary flex items-center justify-center" title={t('تعديل')}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => removeAgent(a)} className="h-7 w-7 rounded-lg text-muted-light dark:text-muted-dark hover:bg-danger/10 hover:text-danger flex items-center justify-center" title={t('حذف')}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    {/* Identity: avatar + name + email */}
                    <button
                      onClick={() => openAgent(a)}
                      className="flex items-center gap-3 text-start mb-4"
                    >
                      <div className="relative flex-shrink-0">
                        <Avatar name={a.name} size="lg" status={isPending || isSuspended ? 'offline' : a.status} />
                        {isPending && (
                          <span className="absolute -bottom-0.5 -end-0.5 h-4 w-4 rounded-full bg-warning ring-2 ring-white dark:ring-surface-dark flex items-center justify-center">
                            <Clock className="h-2.5 w-2.5 text-white" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate text-body group-hover:text-primary transition-colors">{a.name}</p>
                        <p className="text-small text-muted-light dark:text-muted-dark truncate">{a.email}</p>
                      </div>
                    </button>

                    {/* Meta: role + departments + conversations — all in one row */}
                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 mb-4 text-small">
                      {role && (
                        <span className="inline-flex items-center gap-1.5" title={t('الدور')}>
                          <Shield className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark flex-shrink-0" />
                          <span className="font-semibold truncate">{role.name}</span>
                        </span>
                      )}
                      {agentDepts.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 min-w-0" title={t('الأقسام')}>
                          <Users className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark flex-shrink-0" />
                          <span className="font-semibold truncate">
                            {agentDepts.slice(0, 2).map((d) => d.name).join('، ')}
                            {agentDepts.length > 2 && (
                              <span className="text-muted-light dark:text-muted-dark font-normal"> +{agentDepts.length - 2}</span>
                            )}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5" title={t('عدد المحادثات')}>
                        <MessageSquare className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark flex-shrink-0" />
                        <span className="font-bold tabular-nums">{active}</span>
                      </span>
                    </div>

                    {/* Stats: assigned channels */}
                    <div className="mb-4">
                      <p className="text-small text-muted-light dark:text-muted-dark mb-1.5">{t('الحسابات المسندة')}</p>
                      {agentChannels.length === 0 ? (
                        <p className="text-[11px] text-muted-light dark:text-muted-dark italic">{t('لا توجد حسابات')}</p>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {uniqueChannelTypes.map((t) => {
                            const count = agentChannels.filter((c) => c.type === t).length;
                            return (
                              <span
                                key={t}
                                className="relative inline-flex h-7 w-7 items-center justify-center rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark"
                                title={agentChannels.filter((c) => c.type === t).map((c) => c.name).join('، ')}
                              >
                                <ChannelIcon type={t} size={14} />
                                {count > 1 && (
                                  <span className="absolute -top-1 -end-1 h-4 min-w-4 px-1 bg-primary text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
                                    {count}
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Footer: checkbox (start/right) + toggle (end/left) */}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-3 border-t border-border-light dark:border-border-dark">
                      <label
                        className="inline-flex items-center cursor-pointer"
                        onClick={(e) => e.stopPropagation()}
                        title={t('تحديد')}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(a.id)}
                          className="h-4 w-4 cursor-pointer accent-primary"
                          aria-label={t('تحديد')}
                        />
                      </label>
                      {isPending ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning/15 text-warning text-[11px] font-medium">
                          <Clock className="h-3 w-3" /> {t('بانتظار القبول')}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            'text-[11px] font-semibold',
                            !isSuspended ? 'text-primary' : 'text-muted-light dark:text-muted-dark',
                          )}>
                            {!isSuspended ? t('فعّال') : t('معطّل')}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleSuspend(a)}
                            className={cn(
                              'relative h-5 w-9 rounded-full transition-colors flex-shrink-0',
                              !isSuspended ? 'bg-primary' : 'bg-border-light dark:bg-border-dark',
                            )}
                            role="switch"
                            aria-checked={!isSuspended}
                            title={isSuspended ? t('معطّل — اضغط للتفعيل') : t('فعّال — اضغط للتعطيل')}
                          >
                            <span
                              className={cn(
                                'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all',
                                !isSuspended ? 'start-0.5' : 'end-0.5',
                              )}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
          })}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-body">
                <thead className="bg-bg-light dark:bg-bg-dark text-small text-muted-light dark:text-muted-dark border-b border-border-light dark:border-border-dark">
                  <tr>
                    <th className="px-3 py-2.5 w-10">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleAll}
                        className="h-4 w-4"
                      />
                    </th>
                    <th className="text-start font-medium px-4 py-2.5">{t('الموظف')}</th>
                    <th className="text-center font-medium px-4 py-2.5 hidden md:table-cell">{t('الدور')}</th>
                    <th className="text-center font-medium px-4 py-2.5 hidden lg:table-cell">{t('الأقسام')}</th>
                    <th className="text-center font-medium px-4 py-2.5 hidden xl:table-cell">{t('القنوات')}</th>
                    <th className="text-center font-medium px-4 py-2.5 hidden sm:table-cell">{t('المحادثات المفتوحة')}</th>
                    <th className="text-center font-medium px-4 py-2.5">
                      <span className="inline-flex items-center gap-1">
                        {t('الحالة')}
                        <InfoTip>{t('فعّال: الحساب يعمل. معطّل: الحساب موقوف (معلّق). بانتظار القبول: أُرسلت الدعوة ولم يقبلها بعد. وزر الإيقاف المؤقت بجانب التعديل يضع الموظف في وضع «مشغول».')}</InfoTip>
                      </span>
                    </th>
                    <th className="text-center font-medium px-4 py-2.5 hidden lg:table-cell">{t('آخر نشاط')}</th>
                    <th className="text-start font-medium px-4 py-2.5 w-1"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                  {pageRows.map((a) => {
                    const role = roles.find((r) => r.id === a.roleId);
                    const active = conversations.filter((c) => c.assignedTo === a.id && c.status !== 'closed').length;
                    const agentChannels = channels.filter((c) => a.channels.includes(c.id));
                    const agentDepts = departments.filter((d) => a.departments.includes(d.id));
                    const isPending = a.invitationStatus === 'pending';
                    const isSuspended = a.invitationStatus === 'suspended';
                    const isSelected = selected.has(a.id);
                    return (
                      <tr key={a.id} className={cn('hover:bg-bg-light dark:hover:bg-bg-dark/40 transition-colors', isSelected && 'bg-primary/5', isPending && 'opacity-70')}>
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(a.id)}
                            className="h-4 w-4"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => openAgent(a)} className="flex items-center gap-3 hover:text-primary text-start">
                            <div className="relative">
                              <Avatar name={a.name} size="sm" status={isPending || isSuspended ? 'offline' : a.status} />
                              {isPending && (
                                <span className="absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full bg-warning ring-2 ring-white dark:ring-surface-dark flex items-center justify-center">
                                  <Clock className="h-2 w-2 text-white" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-semibold truncate">{a.name}</p>
                                {isPending && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-warning/15 text-warning">
                                    {t('دعوة')}
                                  </span>
                                )}
                              </div>
                              <p className="text-small text-muted-light dark:text-muted-dark truncate">{a.email}</p>
                            </div>
                          </button>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell text-center">
                          {role ? (
                            <span
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-small font-medium"
                              style={{ background: `${role.color}1f`, color: role.color }}
                            >
                              <Shield className="h-3 w-3" />
                              {role.name}
                            </span>
                          ) : (
                            <span className="text-small text-muted-light dark:text-muted-dark italic">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell text-center">
                          <div className="flex flex-wrap gap-1 justify-center">
                            {agentDepts.slice(0, 2).map((d) => (
                              <span key={d.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium" style={{ background: `${d.color}1f`, color: d.color }}>
                                <span className="h-1.5 w-1.5 rounded-full" style={{ background: d.color }} />
                                {d.name}
                              </span>
                            ))}
                            {agentDepts.length > 2 && (
                              <span className="text-[11px] text-muted-light dark:text-muted-dark">+{agentDepts.length - 2}</span>
                            )}
                            {agentDepts.length === 0 && <span className="text-small text-muted-light dark:text-muted-dark italic">—</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell text-center">
                          {agentChannels.length === 0 ? (
                            <span className="text-small text-muted-light dark:text-muted-dark italic">—</span>
                          ) : (
                            (() => {
                              const byType = new Map<string, { count: number; names: string[] }>();
                              agentChannels.forEach((c) => {
                                const entry = byType.get(c.type) ?? { count: 0, names: [] };
                                entry.count++;
                                entry.names.push(c.name);
                                byType.set(c.type, entry);
                              });
                              const types = Array.from(byType.entries());
                              return (
                                <div className="flex items-center gap-1.5 justify-center">
                                  {types.map(([type, info]) => (
                                    <span
                                      key={type}
                                      title={info.names.join('، ')}
                                      className="relative inline-flex items-center justify-center cursor-help"
                                    >
                                      <ChannelIcon type={type as Parameters<typeof ChannelIcon>[0]['type']} size={14} />
                                      {info.count > 1 && (
                                        <span className="absolute -top-1.5 -end-1.5 h-3.5 min-w-3.5 px-1 rounded-full bg-bg-light dark:bg-bg-dark text-[9px] font-bold flex items-center justify-center text-current border border-border-light dark:border-border-dark">
                                          {info.count}
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              );
                            })()
                          )}
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell tabular-nums text-center">
                          {active > 0 ? (
                            <span className="font-semibold">{active}</span>
                          ) : (
                            <span className="text-muted-light dark:text-muted-dark">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning/15 text-warning text-[11px] font-medium">
                              <Clock className="h-3 w-3" /> {t('بانتظار القبول')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleSuspend(a)}
                              className={cn(
                                'relative h-5 w-9 rounded-full transition-colors mx-auto block',
                                !isSuspended ? 'bg-primary' : 'bg-border-light dark:bg-border-dark',
                              )}
                              role="switch"
                              aria-checked={!isSuspended}
                              title={isSuspended ? t('معطّل — اضغط للتفعيل') : t('فعّال — اضغط للتعطيل')}
                            >
                              <span
                                className={cn(
                                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all',
                                  !isSuspended ? 'start-0.5' : 'end-0.5',
                                )}
                              />
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-light dark:text-muted-dark hidden lg:table-cell text-small text-center">
                          {isPending && a.invitedAt
                            ? <span title={t('دُعي') + ' ' + timeAgo(a.invitedAt)}>{t('دُعي')} {timeAgo(a.invitedAt)}</span>
                            : timeAgo(a.lastActive)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                            {isPending ? (
                              <>
                                <button
                                  onClick={() => { resendInvitation(a.id); showToast(t('تم إعادة إرسال الدعوة'), 'success'); }}
                                  className="h-8 w-8 rounded-lg hover:bg-primary/10 text-muted-light dark:text-muted-dark hover:text-primary flex items-center justify-center"
                                  title={t('إعادة إرسال الدعوة')}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => { cancelInvitation(a.id); showToast(t('تم إلغاء الدعوة'), 'success'); }}
                                  className="h-8 w-8 rounded-lg hover:bg-danger/10 text-muted-light dark:text-muted-dark hover:text-danger flex items-center justify-center"
                                  title={t('إلغاء الدعوة')}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                {!isSuspended && <CallColleagueButton agent={a} size="md" />}
                                {!isSuspended && (
                                  <button
                                    onClick={() => {
                                      const s = a.status === 'busy' ? 'online' : 'busy';
                                      updateAgent(a.id, { status: s });
                                      showToast(s === 'busy' ? t('تم تعيين الحالة: مشغول') : t('تم تعيين الحالة: متاح'), 'success');
                                    }}
                                    className={cn('h-8 w-8 rounded-lg flex items-center justify-center', a.status === 'busy' ? 'text-warning hover:bg-warning/10' : 'text-muted-light dark:text-muted-dark hover:bg-warning/10 hover:text-warning')}
                                    title={a.status === 'busy' ? t('متاح — إلغاء وضع مشغول') : t('مشغول — تفعيل وضع مشغول')}
                                    aria-label={t('تبديل مشغول')}
                                  >
                                    <Pause className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button onClick={() => openEdit(a)} className="h-8 w-8 rounded-lg hover:bg-bg-light dark:hover:bg-bg-dark text-muted-light dark:text-muted-dark hover:text-primary flex items-center justify-center" title={t('تعديل')} aria-label={t('تعديل')}>
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button onClick={() => removeAgent(a)} className="h-8 w-8 rounded-lg hover:bg-danger/10 text-muted-light dark:text-muted-dark hover:text-danger flex items-center justify-center" title={t('حذف')} aria-label={t('حذف')}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Pagination — outside body so it appears under both cards and table */}
        {!noResults && filtered.length > pageSize && (
          <div className="flex items-center justify-between gap-2 px-4 py-3 text-small flex-wrap">
            <p className="text-muted-light dark:text-muted-dark">
              {t('عرض')} <strong className="text-current">{safePage * pageSize + 1}</strong> -{' '}
              <strong className="text-current">{Math.min(filtered.length, (safePage + 1) * pageSize)}</strong>{' '}
              {t('من')} <strong className="text-current">{filtered.length}</strong>
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="h-8 px-3 rounded-md border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t('السابق')}
              </button>
              <span className="px-2 text-small text-muted-light dark:text-muted-dark tabular-nums">
                {safePage + 1} / {pageCount}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                disabled={safePage >= pageCount - 1}
                className="h-8 px-3 rounded-md border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t('التالي')}
              </button>
            </div>
          </div>
        )}
        </>
      )}

      {/* Invite/Edit Drawer */}
      <Drawer
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={editing ? t(`تعديل: ${editing.name}`) : t('دعوة موظف جديد')}
        width="w-[480px]"
        side="start"
      >
        <div className="space-y-4 pb-20">
          {!editing && (
            <div className="p-3 rounded-card bg-info/5 border border-info/20 flex items-start gap-2">
              <Mail className="h-4 w-4 text-info flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-muted-light dark:text-muted-dark">
                {t('سيتم إرسال رابط دعوة للبريد الإلكتروني. الموظف يضغط الرابط ويُنشئ كلمة المرور بنفسه.')}
              </p>
            </div>
          )}
          <Input
            label={<>{t('الاسم')}<span className="text-danger ms-0.5">*</span></>}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t('اسم الموظف')}
          />
          <Input
            label={<>{t('البريد الإلكتروني')}<span className="text-danger ms-0.5">*</span></>}
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            icon={<Mail className="h-4 w-4" />}
            placeholder="employee@company.com"
          />
          <PhoneField
            label={<>{t('رقم الهاتف')}<span className="text-muted-light dark:text-muted-dark font-normal ms-1">({t('اختياري')})</span></>}
            countryCode={form.phoneCode}
            phone={form.phone}
            onCountryCodeChange={(code) => setForm({ ...form, phoneCode: code })}
            onPhoneChange={(phone) => setForm({ ...form, phone })}
          />
          <div className="space-y-1.5">
            <label className="text-small font-medium text-muted-light dark:text-muted-dark block">{t('الدور')}<span className="text-danger ms-0.5">*</span></label>
            <select
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              className="w-full h-10 ps-3 pe-9 rounded-input bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary"
            >
              {roles.filter((r) => r.id !== 'role_owner').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <p className="text-[10px] text-muted-light dark:text-muted-dark">
              {t('يمكنك تغيير صلاحيات هذا الدور من')} <Link to="/team/roles" className="text-primary hover:underline">{t('صفحة الأدوار')}</Link>
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-small font-medium text-muted-light dark:text-muted-dark flex items-center gap-1">{t('الأقسام')}<span className="text-muted-light dark:text-muted-dark font-normal">(اختياري)</span><InfoTip>{t('الأقسام التي يعمل فيها الموظف.')}</InfoTip></label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
              {departments.map((d) => {
                const checked = form.departments.includes(d.id);
                return (
                  <label key={d.id} className={cn(
                    'flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors',
                    checked ? 'bg-primary/5 border-primary/40' : 'bg-bg-light dark:bg-bg-dark border-transparent hover:border-border-light dark:hover:border-border-dark'
                  )}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setForm({
                        ...form,
                        departments: e.target.checked ? [...form.departments, d.id] : form.departments.filter((id) => id !== d.id),
                      })}
                      className="h-4 w-4"
                    />
                    <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: d.color }} />
                    <span className="text-small truncate flex-1">{d.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-card bg-bg-light dark:bg-bg-dark cursor-pointer">
            <div>
              <p className="text-small font-medium">{t('إخفاء أرقام العملاء')}</p>
              <p className="text-[10px] text-muted-light dark:text-muted-dark">{t('عند التفعيل، لن يرى هذا الموظف أرقام هواتف العملاء')}</p>
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...form, hidePhoneNumbers: !form.hidePhoneNumbers })}
              className={cn('relative h-5 w-9 rounded-full transition-colors flex-shrink-0', form.hidePhoneNumbers ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}
              role="switch"
              aria-checked={form.hidePhoneNumbers}
            >
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', form.hidePhoneNumbers ? 'start-0.5' : 'end-0.5')} />
            </button>
          </label>

          {/* Workload + timezone — only meaningful when editing an active agent */}
          {editing && (
            <div className="space-y-3 pt-3 border-t border-border-light dark:border-border-dark">
              <p className="text-small font-bold">{t('إعدادات العمل')}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-light dark:text-muted-dark block">{t('الحد الأقصى للمحادثات المتزامنة')}<span className="text-muted-light dark:text-muted-dark font-normal ms-1">(اختياري)</span></label>
                  <input
                    type="number"
                    min={0}
                    value={form.maxConcurrent}
                    onChange={(e) => setForm({ ...form, maxConcurrent: Number(e.target.value) || 0 })}
                    placeholder={t('0 = بدون حد')}
                    className="w-full h-9 px-3 rounded-input bg-bg-light dark:bg-bg-dark border border-transparent text-small focus:outline-none focus:border-primary"
                  />
                  <p className="text-[10px] text-muted-light dark:text-muted-dark">{t('0 = بدون حد')}</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-light dark:text-muted-dark flex items-center gap-1">{t('المنطقة الزمنية')}<span className="text-muted-light dark:text-muted-dark font-normal">(اختياري)</span><InfoTip>{t('لعرض الأوقات وساعات عمل الموظف حسب منطقته.')}</InfoTip></label>
                  <select
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    className="w-full h-9 ps-3 pe-9 rounded-input bg-bg-light dark:bg-bg-dark border border-transparent text-small focus:outline-none focus:border-primary"
                  >
                    <option value="Asia/Muscat">{t('مسقط (GMT+4)')}</option>
                    <option value="Asia/Dubai">{t('دبي (GMT+4)')}</option>
                    <option value="Asia/Riyadh">{t('الرياض (GMT+3)')}</option>
                    <option value="Africa/Cairo">{t('القاهرة (GMT+2)')}</option>
                  </select>
                </div>
              </div>

              {/* Working hours */}
              <div className="space-y-2 rounded-card bg-bg-light dark:bg-bg-dark p-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <p className="text-small font-medium">{t('ساعات العمل')}</p>
                    <p className="text-[10px] text-muted-light dark:text-muted-dark">{t('يستخدم للتوجيه التلقائي + عرض حالة "متاح"')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, whEnabled: !form.whEnabled })}
                    className={cn('relative h-5 w-9 rounded-full transition-colors flex-shrink-0', form.whEnabled ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}
                    role="switch"
                    aria-checked={form.whEnabled}
                  >
                    <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', form.whEnabled ? 'start-0.5' : 'end-0.5')} />
                  </button>
                </label>
                {form.whEnabled && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={form.whStart}
                        onChange={(e) => setForm({ ...form, whStart: e.target.value })}
                        className="h-9 px-3 rounded-input bg-white dark:bg-surface-dark border border-transparent text-small focus:outline-none focus:border-primary"
                      />
                      <input
                        type="time"
                        value={form.whEnd}
                        onChange={(e) => setForm({ ...form, whEnd: e.target.value })}
                        className="h-9 px-3 rounded-input bg-white dark:bg-surface-dark border border-transparent text-small focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'].map((day, i) => {
                        const active = form.whDays.includes(i);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setForm({ ...form, whDays: active ? form.whDays.filter((d) => d !== i) : [...form.whDays, i] })}
                            className={cn('h-7 px-2 rounded-full text-[11px] font-medium transition-colors', active ? 'bg-primary text-white' : 'bg-white dark:bg-surface-dark text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark')}
                            style={active ? { color: '#fff' } : undefined}
                          >
                            {t(day)}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="absolute bottom-0 inset-x-0 px-5 py-3 bg-white dark:bg-surface-dark border-t border-border-light dark:border-border-dark flex items-center justify-end gap-2">
          <button onClick={() => setInviteOpen(false)} className="h-10 px-5 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark">
            {t('إلغاء')}
          </button>
          <button onClick={submit} className="h-10 px-5 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium flex items-center gap-2">
            {editing ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            {editing ? t('حفظ التغييرات') : t('إرسال الدعوة')}
          </button>
        </div>
      </Drawer>

      {/* Quick view drawer */}
      <Drawer open={!!drawer} onClose={() => setDrawer(null)} title={drawer?.name ?? ''} width="w-[420px]" side="start">
        {drawer && (
          <div className="space-y-4">
            <div className="text-center">
              <Avatar name={drawer.name} size="lg" className="mx-auto" status={drawer.invitationStatus === 'pending' ? 'offline' : drawer.status} />
              <p className="text-h3 font-bold mt-3">{drawer.name}</p>
              <p className="text-small text-muted-light dark:text-muted-dark">{drawer.email}</p>
            </div>
            <div className="space-y-2 text-small">
              <Row label={t('الدور')} value={roles.find((r) => r.id === drawer.roleId)?.name ?? '—'} />
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-border-light dark:border-border-dark">
                <span className="text-muted-light dark:text-muted-dark">{t('الحالة')}</span>
                {drawer.invitationStatus === 'active' ? (
                  <div className="flex items-center gap-2">
                    <span className={cn('h-2 w-2 rounded-full', agentStatusColor[drawer.status])} />
                    <span className="font-medium">{agentStatusLabel[drawer.status]}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const newStatus = drawer.status === 'busy' ? 'online' : 'busy';
                        updateAgent(drawer.id, { status: newStatus });
                        setDrawer({ ...drawer, status: newStatus });
                        showToast(newStatus === 'busy' ? t('تم تعيين الحالة: مشغول') : t('تم تعيين الحالة: متاح'), 'success');
                      }}
                      className={cn(
                        'relative h-5 w-9 rounded-full transition-colors flex-shrink-0',
                        drawer.status === 'busy' ? 'bg-warning' : 'bg-success',
                      )}
                      role="switch"
                      aria-checked={drawer.status === 'busy'}
                      title={drawer.status === 'busy' ? t('مشغول — اضغط للتحويل إلى متاح') : t('متاح — اضغط للتحويل إلى مشغول')}
                    >
                      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', drawer.status === 'busy' ? 'start-0.5' : 'end-0.5')} />
                    </button>
                  </div>
                ) : (
                  <span className="font-medium">
                    {drawer.invitationStatus === 'pending' ? t('بانتظار قبول الدعوة') : t('معلّق')}
                  </span>
                )}
              </div>
              {drawer.phone && <Row label={t('رقم الهاتف')} value={drawer.phone} />}
              <Row label={t('الأقسام')} value={drawer.departments.map((id) => departments.find((d) => d.id === id)?.name).filter(Boolean).join('، ') || '—'} />
              <Row label={t('القنوات')} value={`${drawer.channels.length} ${t('قناة')}`} />
              <Row label={drawer.invitationStatus === 'pending' ? t('تاريخ الدعوة') : t('آخر نشاط')} value={timeAgo(drawer.invitationStatus === 'pending' && drawer.invitedAt ? drawer.invitedAt : drawer.lastActive)} />
            </div>
          </div>
        )}
      </Drawer>

      <PlanLimitModal open={planLimitOpen} onClose={() => setPlanLimitOpen(false)} />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-3 pb-2 border-b border-border-light dark:border-border-dark last:border-b-0">
      <span className="text-muted-light dark:text-muted-dark">{label}</span>
      <span className="font-medium text-end truncate">{value}</span>
    </div>
  );
}
