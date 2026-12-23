import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react';
import { Button, Card, Input, Select, Textarea, useConfirm } from '@components/ui';
import { AiAvatar } from '@components/team/AiAgentsTab';
import { draftAgent, useAiAgentsStore } from '@/store/useAiAgentsStore';
import { useAISourceStore } from '@/store/useAISourceStore';
import { useDataStore } from '@/store/useDataStore';
import { useIntegrationStore } from '@/store/useIntegrationStore';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useUIStore } from '@/store/useUIStore';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { cn } from '@/utils/cn';
import {
  AI_ACTIONS,
  AI_AGENT_TEMPLATES,
  AI_COLORS,
  DIALECT_LABEL,
  TONE_LABEL,
  teamIdOf,
  type AiActionKey,
  type AiAgentConfig,
  type AiDialect,
  type AiTone,
} from '@/utils/aiAgents';

const MAX_INSTRUCTIONS = 4000;

export default function AiAgentEditor(): JSX.Element {
  const { id = 'new' } = useParams();
  const [params] = useSearchParams();
  const stored = useAiAgentsStore((s) => s.agents.find((a) => a.id === id));
  const used = useAiAgentsStore((s) => s.agents.map((a) => a.color));
  const initial = useMemo<AiAgentConfig | null>(() => {
    if (id === 'new') {
      const tpl = AI_AGENT_TEMPLATES.find((t) => t.key === params.get('template'));
      return draftAgent(tpl, AI_COLORS.find((c) => !used.includes(c)) ?? AI_COLORS[0]);
    }
    return stored ? (JSON.parse(JSON.stringify(stored)) as AiAgentConfig) : null;
    // Read once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!initial) return <Navigate to="/team?tab=ai" replace />;
  return <Editor key={id} initial={initial} isNew={id === 'new'} initialTemplate={params.get('template') ?? ''} />;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }): JSX.Element {
  return (
    <Card className="p-5">
      <h3 className="text-body font-bold">{title}</h3>
      {hint && <p className="mt-0.5 text-[12px] text-muted-light dark:text-muted-dark">{hint}</p>}
      <div className="mt-4 space-y-3">{children}</div>
    </Card>
  );
}

const box = 'h-4 w-4 flex-none accent-[var(--color-primary,#2563eb)]';

/** What a template fills in; the rest of the form stays as the user set it. */
type TemplateFields = Pick<AiAgentConfig, 'title' | 'departments' | 'instructions' | 'actions'>;
function templateFields(key: string): TemplateFields {
  const d = draftAgent(AI_AGENT_TEMPLATES.find((t) => t.key === key));
  return { title: d.title, departments: d.departments, instructions: d.instructions, actions: d.actions };
}
const sameFields = (a: TemplateFields, b: TemplateFields): boolean => JSON.stringify(a) === JSON.stringify(b);

function Editor({ initial, isNew, initialTemplate }: { initial: AiAgentConfig; isNew: boolean; initialTemplate: string }): JSX.Element {
  const { confirm } = useConfirm();
  const [tplKey, setTplKey] = useState(AI_AGENT_TEMPLATES.some((t) => t.key === initialTemplate) ? initialTemplate : '');
  const navigate = useNavigate();
  const upsert = useAiAgentsStore((s) => s.upsert);
  const roles = useDataStore((s) => s.roles);
  const departments = useDataStore((s) => s.departments);
  const channels = useDataStore((s) => s.channels);
  const team = useDataStore((s) => s.agents);
  const articles = useKnowledgeStore((s) => s.articles.length);
  const allIntegrations = useIntegrationStore((s) => s.integrations);
  const integrations = useMemo(() => allIntegrations.filter((i) => i.status !== 'disconnected'), [allIntegrations]);
  const source = useAISourceStore((s) => s.source);
  const showToast = useUIStore((s) => s.showToast);
  const { aiAgentsReached, aiAgentsLimit } = usePlanLimits();
  const [f, setF] = useState<AiAgentConfig>(initial);
  const set = (p: Partial<AiAgentConfig>): void => setF((x) => ({ ...x, ...p }));
  const role = roles.find((r) => r.id === f.roleId);
  const allowed = (key: AiActionKey): boolean => {
    const a = AI_ACTIONS.find((x) => x.key === key)!;
    return !!role?.permissions.includes(a.perm);
  };
  const toggleIn = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const people = team.filter((a) => !a.isAi && a.invitationStatus === 'active');
  const otherAi = team.filter((a) => a.isAi && a.id !== teamIdOf(f.id));

  const save = (): void => {
    if (!f.name.trim()) { showToast('أدخل اسم الموظف الذكي', 'error'); return; }
    if (isNew && aiAgentsReached) {
      showToast(aiAgentsLimit === 0 ? 'باقتك لا تتضمّن موظفين أذكياء' : `وصلت لحد باقتك (${aiAgentsLimit} موظفين أذكياء)`, 'error');
      return;
    }
    if (!f.channels.length) { showToast('اختر قناة واحدة على الأقل يعمل عليها', 'error'); return; }
    if (!f.instructions.trim()) { showToast('اكتب تعليمات الموظف الذكي', 'error'); return; }
    // Actions the role no longer allows are dropped on save.
    upsert({ ...f, name: f.name.trim(), actions: f.actions.filter((k) => allowed(k)) });
    showToast(isNew ? 'تمت إضافة الموظف الذكي' : 'تم حفظ التعديلات', 'success');
    navigate('/team?tab=ai');
  };

  const current: TemplateFields = { title: f.title, departments: f.departments, instructions: f.instructions, actions: f.actions };
  const applyTemplate = async (key: string): Promise<void> => {
    if (key === tplKey) return;
    if (!sameFields(current, templateFields(tplKey))) {
      const ok = await confirm({
        title: 'تغيير القالب؟',
        message: 'سيتم استبدال المسمى والقسم والتعليمات والأفعال التي عدّلتها بقيم القالب الجديد.',
        confirmText: 'نعم، استبدل',
      });
      if (!ok) return;
    }
    setTplKey(key);
    set(templateFields(key));
  };

  return (
    <div className="page-fade p-4 lg:p-6">
      <button type="button" onClick={() => navigate('/team?tab=ai')} className="mb-2 inline-flex items-center gap-1 text-small text-muted-light hover:text-current dark:text-muted-dark">
        <ArrowRight className="h-4 w-4" /> الموظفون الأذكياء
      </button>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AiAvatar a={f} size={52} />
          <div>
            <h1 className="text-h1 font-bold">{f.name || (isNew ? 'موظف ذكي جديد' : 'موظف ذكي')}</h1>
            <p className="text-small text-muted-light dark:text-muted-dark">{f.title || 'موظف بالذكاء الاصطناعي'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate('/team?tab=ai')}>إلغاء</Button>
          <button type="button" onClick={save} className="flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-small font-bold text-white hover:bg-primary-dark" style={{ color: '#fff' }}>
            <Check className="h-4 w-4" /> {isNew ? 'إضافة' : 'حفظ'}
          </button>
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Section title="الهوية">
            {isNew && (
              <div>
                <Select label="ابدأ من قالب" value={tplKey} onChange={(e) => void applyTemplate(e.target.value)}>
                  <option value="">موظف ذكي فارغ</option>
                  {AI_AGENT_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.label} — قسم {t.deptName}</option>)}
                </Select>
                <p className="mt-1 text-[12px] text-muted-light dark:text-muted-dark">يملأ المسمى والقسم والتعليمات والأفعال، ويمكنك تعديلها بعد ذلك.</p>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="الاسم *" value={f.name} maxLength={30} placeholder="مثال: سارة" onChange={(e) => set({ name: e.target.value })} />
              <Input label="المسمى الوظيفي" value={f.title} maxLength={40} placeholder="مثال: مسؤول المبيعات" onChange={(e) => set({ title: e.target.value })} />
            </div>
            <div>
              <p className="mb-1.5 text-small font-medium">اللون</p>
              <div className="flex gap-2">
                {AI_COLORS.map((c) => (
                  <button key={c} type="button" aria-label={c} onClick={() => set({ color: c })} className={cn('h-7 w-7 rounded-full', f.color === c && 'ring-2 ring-offset-2 ring-primary dark:ring-offset-surface-dark')} style={{ background: c }} />
                ))}
              </div>
            </div>
            <p className="text-[12px] text-muted-light dark:text-muted-dark">يظهر للعملاء بهذا الاسم، ولفريقك بعلامة 🤖 في المحادثات والإسناد.</p>
          </Section>

          <Section title="الدور والصلاحيات" hint="نفس الأدوار التي تعطيها لفريقك. الدور يحدد الأفعال التي يمكنه القيام بها.">
            <Select label="الدور" value={f.roleId} onChange={(e) => set({ roleId: e.target.value })}>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
            <p className="text-[12px] text-muted-light dark:text-muted-dark">
              عدّل صلاحيات الأدوار من <Link to="/team/roles" className="font-semibold text-primary hover:underline">الأدوار والصلاحيات</Link>.
            </p>
            <div className="space-y-2">
              <p className="text-small font-medium">الأفعال</p>
              {AI_ACTIONS.map((a) => {
                const ok = allowed(a.key);
                const on = a.locked || (ok && f.actions.includes(a.key));
                return (
                  <label key={a.key} className={cn('flex items-start gap-2.5 rounded-lg border border-border-light p-2.5 dark:border-border-dark', ok && !a.locked ? 'cursor-pointer' : 'opacity-70')}>
                    <input type="checkbox" className={cn(box, 'mt-0.5')} checked={on} disabled={!ok || a.locked} onChange={() => set({ actions: toggleIn(f.actions, a.key) })} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-small font-medium">{a.label}</span>
                      <span className="block text-[11.5px] text-muted-light dark:text-muted-dark">
                        {ok ? a.hint : `دور «${role?.name ?? '—'}» لا يملك هذه الصلاحية`}
                      </span>
                    </span>
                    {!ok && <Lock className="mt-0.5 h-3.5 w-3.5 flex-none text-muted-light dark:text-muted-dark" />}
                  </label>
                );
              })}
            </div>
          </Section>

          <Section title="العمل" hint="مثل أي موظف: تُسند إليه محادثات أقسامه على قنواته.">
            <div>
              <p className="mb-1.5 text-small font-medium">الأقسام</p>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((d) => (
                  <button key={d.id} type="button" onClick={() => set({ departments: toggleIn(f.departments, d.id) })} className={cn('rounded-full border px-3 py-1 text-small', f.departments.includes(d.id) ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark')}>
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-small font-medium">القنوات</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {channels.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-small">
                    <input type="checkbox" className={box} checked={f.channels.includes(c.id)} onChange={() => set({ channels: toggleIn(f.channels, c.id) })} />
                    <span className="truncate">{c.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="مواعيد العمل" value={f.hours} onChange={(e) => set({ hours: e.target.value as AiAgentConfig['hours'] })}>
                <option value="always">على مدار الساعة</option>
                <option value="off_hours">خارج مواعيد عمل الفريق فقط</option>
                <option value="custom">مواعيد محددة</option>
              </Select>
              <Input label="أقصى محادثات في نفس الوقت" type="number" min={1} max={200} value={f.maxConcurrent} onChange={(e) => set({ maxConcurrent: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} />
            </div>
            {f.hours === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <Input label="من" type="time" value={f.hoursFrom} onChange={(e) => set({ hoursFrom: e.target.value })} />
                <Input label="إلى" type="time" value={f.hoursTo} onChange={(e) => set({ hoursTo: e.target.value })} />
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="التعليمات والأسلوب">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-small font-medium">تعليمات الموظف الذكي *</p>
              </div>
              <Textarea rows={7} value={f.instructions} maxLength={MAX_INSTRUCTIONS} placeholder="صِف دوره، وما يجيب عنه، وما لا يقوله، ومتى يحوّل المحادثة." onChange={(e) => set({ instructions: e.target.value })} />
              <p className="mt-1 text-end text-[12px] tabular-nums text-muted-light dark:text-muted-dark" dir="ltr">{f.instructions.length}/{MAX_INSTRUCTIONS}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="الأسلوب" value={f.tone} onChange={(e) => set({ tone: e.target.value as AiTone })}>
                {(Object.keys(TONE_LABEL) as AiTone[]).map((k) => <option key={k} value={k}>{TONE_LABEL[k]}</option>)}
              </Select>
              <Select label="اللهجة" value={f.dialect} onChange={(e) => set({ dialect: e.target.value as AiDialect })}>
                {(Object.keys(DIALECT_LABEL) as AiDialect[]).map((k) => <option key={k} value={k}>{DIALECT_LABEL[k]}</option>)}
              </Select>
            </div>
          </Section>

          <Section title="المعرفة" hint="يجيب من هذه المصادر فقط، ولا يخترع معلومات غير موجودة فيها.">
            <label className="flex items-center gap-2 text-small">
              <input type="checkbox" className={box} checked={f.useKnowledgeBase} onChange={(e) => set({ useKnowledgeBase: e.target.checked })} />
              قاعدة المعرفة <span className="text-[12px] text-muted-light dark:text-muted-dark">({articles} مقالة)</span>
            </label>
            {integrations.map((i) => (
              <label key={i.id} className="flex items-center gap-2 text-small">
                <input type="checkbox" className={box} checked={f.sources.includes(i.id)} onChange={() => set({ sources: toggleIn(f.sources, i.id) })} />
                {i.name} <span className="text-[12px] text-muted-light dark:text-muted-dark">مصدر بيانات</span>
              </label>
            ))}
            {integrations.length === 0 && (
              <p className="text-[12px] text-muted-light dark:text-muted-dark">اربط متجرك أو نظامك من <Link to="/integrations" className="font-semibold text-primary hover:underline">مصادر البيانات</Link>.</p>
            )}
          </Section>

          <Section title="التحويل" hint="متى يسلّم المحادثة، ولمن. يُرسل مع التحويل ملخص المحادثة كملاحظة داخلية.">
            <label className="flex items-center gap-2 text-small"><input type="checkbox" className={box} checked={f.handoff.onRequest} onChange={(e) => set({ handoff: { ...f.handoff, onRequest: e.target.checked } })} />عندما يطلب العميل التحدث إلى موظف بشري</label>
            <label className="flex items-center gap-2 text-small"><input type="checkbox" className={box} checked={f.handoff.onUnhappy} onChange={(e) => set({ handoff: { ...f.handoff, onUnhappy: e.target.checked } })} />عندما يكون العميل غاضبًا أو غير راضٍ</label>
            <div className="flex flex-wrap items-center gap-2 text-small">
              عندما لا يعرف الإجابة
              <select value={f.handoff.afterUnknown} onChange={(e) => set({ handoff: { ...f.handoff, afterUnknown: Number(e.target.value) } })} className="rounded-input border border-border-light bg-white px-2 py-1 text-small dark:border-border-dark dark:bg-surface-dark">
                <option value={1}>من أول مرة</option>
                <option value={2}>مرتين</option>
                <option value={3}>3 مرات</option>
                <option value={0}>لا يحوّل</option>
              </select>
            </div>
            <Select label="يحوّل إلى" value={f.handoff.target} onChange={(e) => set({ handoff: { ...f.handoff, target: e.target.value } })}>
              <option value="department">موظف بشري متاح في قسم المحادثة</option>
              <optgroup label="موظف بشري">
                {people.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </optgroup>
              {otherAi.length > 0 && (
                <optgroup label="موظف ذكي">
                  {otherAi.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </optgroup>
              )}
            </Select>
            <label className={cn('flex items-start gap-2 text-small', !allowed('assign_agent') && 'opacity-60')}>
              <input type="checkbox" className={cn(box, 'mt-0.5')} disabled={!allowed('assign_agent')} checked={f.handoff.toOtherAi && allowed('assign_agent')} onChange={(e) => set({ handoff: { ...f.handoff, toOtherAi: e.target.checked } })} />
              <span>
                يحوّل لموظف ذكي آخر عندما يكون الطلب من تخصصه
                <span className="block text-[11.5px] text-muted-light dark:text-muted-dark">
                  {allowed('assign_agent') ? 'مثال: موظف المبيعات يسلّم سؤال الشحن لموظف الدعم مع ملخص المحادثة.' : 'يحتاج صلاحية «التحويل إلى موظف» في الدور.'}
                </span>
              </span>
            </label>
          </Section>

          <Section title="الاستهلاك">
            <p className="flex items-start gap-2 rounded-lg bg-bg-light p-3 text-small dark:bg-bg-dark">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-primary" />
              {source === 'balance'
                ? 'كل رد يُخصم من رصيد الذكاء الاصطناعي بنفس سعر المساعد الذكي.'
                : 'الردود تُحتسب على مفتاح API الخاص بك لدى مزوّد الذكاء الاصطناعي.'}
              {' '}
              <Link to="/ai-settings" className="font-semibold text-primary hover:underline">مصدر الذكاء الاصطناعي</Link>
            </p>
            <Input
              label="حد الردود اليومي (0 = بلا حد)"
              type="number"
              min={0}
              value={f.dailyCap}
              onChange={(e) => set({ dailyCap: Math.max(0, Number(e.target.value) || 0) })}
            />
            <p className="-mt-1 text-[12px] text-muted-light dark:text-muted-dark">عند بلوغه يتوقف عن الرد حتى اليوم التالي، وتتحوّل محادثاته الجديدة للقسم.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}
