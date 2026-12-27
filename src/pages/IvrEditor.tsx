import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ListTree, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, Select, Textarea } from '@components/ui';
import { useIvrStore } from '@/store/useIvrStore';
import { useNumbersStore } from '@/store/useNumbersStore';
import { useDataStore } from '@/store/useDataStore';
import { useAiAgentsStore } from '@/store/useAiAgentsStore';
import { useUIStore } from '@/store/useUIStore';
import { usePermission } from '@/hooks/usePermission';
import { VoicePicker } from '@/components/numbers/voice';
import { TargetPicker } from '@/components/numbers/ivrShared';
import { IvrSimulator } from '@/components/numbers/IvrSimulator';
import { cn } from '@/utils/cn';
import {
  AFTER_HOURS_TARGETS,
  DAY_LABEL,
  FALLBACK_TARGETS,
  IVR_DIGITS,
  IVR_MAX_OPTIONS,
  IVR_MAX_SUBMENUS,
  IVR_MAX_TEXT,
  IVR_TEMPLATES,
  IVR_VOICEMAIL_SEC,
  IVR_WAIT,
  OPTION_TARGETS,
  SUB_TARGETS,
  draftIvr,
  newSubId,
  spokenMenu,
  usesVoicemail,
  validateIvr,
  type IvrMenu,
  type IvrOption,
  type IvrSubmenu,
} from '@/utils/ivr';

/** «/numbers/ivr/:id» — build a voice menu (or `new?template=key`). */
export default function IvrEditor(): JSX.Element {
  const { id = 'new' } = useParams();
  const [params] = useSearchParams();
  const stored = useIvrStore((s) => s.menus.find((m) => m.id === id));
  const voice = useNumbersStore((s) => s.voiceAgent);
  const aiAgent = useAiAgentsStore((s) => s.agents.find((a) => a.active)?.id);
  const { has } = usePermission();
  const initial = useMemo<IvrMenu | null>(() => {
    if (id === 'new') return draftIvr(IVR_TEMPLATES.find((t) => t.key === params.get('template')), voice, aiAgent);
    return stored ? (JSON.parse(JSON.stringify(stored)) as IvrMenu) : null;
    // Read once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!initial || !has('numbers.manage')) return <Navigate to="/numbers?tab=ivr" replace />;
  return <Editor key={id} initial={initial} isNew={id === 'new'} />;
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

/** The keys of one menu: digit, what is said, where it goes. */
function OptionsEditor({
  options,
  submenus,
  kinds,
  onChange,
}: {
  options: IvrOption[];
  submenus: IvrSubmenu[];
  kinds: typeof OPTION_TARGETS;
  onChange: (o: IvrOption[]) => void;
}): JSX.Element {
  const free = IVR_DIGITS.filter((d) => !options.some((o) => o.digit === d));
  const set = (i: number, p: Partial<IvrOption>): void => onChange(options.map((o, j) => (j === i ? { ...o, ...p } : o)));
  return (
    <div className="space-y-2">
      {options.map((o, i) => (
        <div key={i} className="rounded-xl border border-border-light dark:border-border-dark p-3 space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-20 flex-none">
              <Select aria-label="الرقم" value={o.digit} onChange={(e) => set(i, { digit: e.target.value })}>
                {[o.digit, ...free].sort().map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
            </div>
            <div className="flex-1 min-w-0">
            <Input aria-label="ما يُقال" maxLength={120} placeholder={`مثال: للمبيعات اضغط ${o.digit}.`} value={o.prompt} onChange={(e) => set(i, { prompt: e.target.value })} />
            </div>
            <button type="button" aria-label="حذف الخيار" onClick={() => onChange(options.filter((_, j) => j !== i))} className="h-9 w-9 flex-none rounded-lg text-danger hover:bg-danger/10 inline-flex items-center justify-center">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <TargetPicker value={o.target} kinds={kinds} submenus={submenus} onChange={(target) => set(i, { target })} />
        </div>
      ))}
      {options.length < IVR_MAX_OPTIONS && free.length > 0 && (
        <Button size="sm" variant="secondary" onClick={() => onChange([...options, { digit: free[0], prompt: '', target: { kind: 'department', id: 'd1' } }])}>
          <Plus className="h-4 w-4" /> إضافة خيار
        </Button>
      )}
    </div>
  );
}

function Editor({ initial, isNew }: { initial: IvrMenu; isNew: boolean }): JSX.Element {
  const navigate = useNavigate();
  const upsert = useIvrStore((s) => s.upsert);
  const numbers = useNumbersStore((s) => s.numbers);
  const updateNumber = useNumbersStore((s) => s.update);
  const departments = useDataStore((s) => s.departments);
  const allAgents = useDataStore((s) => s.agents);
  const backup = allAgents.find((a) => !a.isAi)?.id;
  const showToast = useUIStore((s) => s.showToast);
  const [f, setF] = useState<IvrMenu>(initial);
  const set = (p: Partial<IvrMenu>): void => setF((x) => ({ ...x, ...p }));
  const voiceNumbers = numbers.filter((n) => n.caps.includes('voice'));
  const [attached, setAttached] = useState<string[]>(voiceNumbers.filter((n) => n.route.kind === 'ivr' && n.route.menuId === initial.id).map((n) => n.id));
  const spoken = spokenMenu(f.greeting, f.options);
  const setSub = (i: number, p: Partial<IvrSubmenu>): void => set({ submenus: f.submenus.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const removeSub = (i: number): void => {
    const gone = f.submenus[i].id;
    const reset = (o: IvrOption): IvrOption => (o.target.kind === 'submenu' && o.target.id === gone ? { ...o, target: { kind: 'repeat' } } : o);
    set({ submenus: f.submenus.filter((_, j) => j !== i).map((s) => ({ ...s, options: s.options.map(reset) })), options: f.options.map(reset) });
  };

  const save = (): void => {
    const err = validateIvr(f);
    if (err) return showToast(err, 'error');
    const menu = { ...f, name: f.name.trim() };
    upsert(menu);
    for (const n of voiceNumbers) {
      const on = attached.includes(n.id);
      const was = n.route.kind === 'ivr' && n.route.menuId === menu.id;
      if (on && !was) updateNumber(n.id, { route: { kind: 'ivr', id: n.route.id ?? backup, departmentId: n.route.departmentId, menuId: menu.id }, forwardTo: undefined });
      if (!on && was) updateNumber(n.id, { route: { kind: 'agent', id: n.route.id ?? backup, departmentId: n.route.departmentId } });
    }
    showToast(isNew ? 'تم إنشاء القائمة' : 'تم حفظ القائمة', 'success');
    navigate('/numbers?tab=ivr');
  };

  return (
    <div className="page-fade p-4 lg:p-6">
      <button type="button" onClick={() => navigate('/numbers?tab=ivr')} className="mb-2 inline-flex items-center gap-1 text-small text-muted-light hover:text-current dark:text-muted-dark">
        <ArrowRight className="h-4 w-4" /> الرد الآلي (IVR)
      </button>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center"><ListTree className="h-6 w-6" /></span>
          <div>
            <h1 className="text-h1 font-bold">{f.name || (isNew ? 'قائمة صوتية جديدة' : 'قائمة صوتية')}</h1>
            <p className="text-small text-muted-light dark:text-muted-dark">اكتب ما يسمعه المتصل، واختر إلى أين يذهب كل رقم.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate('/numbers?tab=ivr')}>إلغاء</Button>
          <Button className="text-white" onClick={save}>{isNew ? 'إنشاء القائمة' : 'حفظ'}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="space-y-4 min-w-0">
          <Section title="الاسم والأرقام" hint="القائمة ترد على المكالمات الواردة على الأرقام المختارة.">
            <Input label="اسم القائمة" maxLength={60} placeholder="مثال: القائمة الرئيسية" value={f.name} onChange={(e) => set({ name: e.target.value })} />
            <div>
              <p className="text-small font-medium mb-1.5">الأرقام التي ترد عليها القائمة</p>
              {voiceNumbers.length === 0 ? (
                <p className="text-[12px] text-muted-light dark:text-muted-dark">لا يوجد رقم يدعم المكالمات. اشترِ رقمًا أولًا.</p>
              ) : (
                <div className="space-y-1.5">
                  {voiceNumbers.map((n) => {
                    const other = n.route.kind === 'ivr' && n.route.menuId !== f.id;
                    const note = n.forwardTo ? `يُحوَّل الآن إلى ${n.forwardTo} — يتوقف التحويل` : n.route.kind === 'ai' ? 'يرد عليه الآن المساعد الصوتي' : other ? 'مرتبط الآن بقائمة أخرى' : '';
                    return (
                      <label key={n.id} className="flex items-center gap-2 text-small">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={attached.includes(n.id)}
                          onChange={(e) => setAttached((a) => (e.target.checked ? [...a, n.id] : a.filter((x) => x !== n.id)))}
                        />
                        <span dir="ltr">{n.e164}</span>
                        <span className="text-muted-light dark:text-muted-dark">— {n.label}</span>
                        {note && <span className="text-[11.5px] text-warning">{note}</span>}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </Section>

          <Section title="الصوت" hint="من الأصوات التي اعتمدتها إدارة Qhub. اضغط ▶ لسماع رسالة الترحيب.">
            <VoicePicker dialect={f.dialect} voice={f.voice} sampleText={spoken} onChange={(v) => set(v)} />
          </Section>

          <Section title="رسالة الترحيب والخيارات" hint="الترحيب يُقال مرة واحدة، ثم تُقال الخيارات بالترتيب.">
            <Textarea label="رسالة الترحيب" rows={2} maxLength={IVR_MAX_TEXT} value={f.greeting} onChange={(e) => set({ greeting: e.target.value })} placeholder="مثال: أهلًا بك في شركتنا، يسعدنا اتصالك." />
            <OptionsEditor options={f.options} submenus={f.submenus} kinds={OPTION_TARGETS} onChange={(options) => set({ options })} />
            <div className="rounded-xl bg-bg-light dark:bg-bg-dark p-3">
              <p className="text-[12px] font-semibold text-muted-light dark:text-muted-dark">ما يسمعه المتصل</p>
              <p className="text-small mt-1 leading-relaxed">{spoken || '—'}</p>
            </div>
          </Section>

          <Section title="القوائم الفرعية" hint={`قائمة داخل قائمة، مثل «المرتجعات»: لها ترحيب وخيارات. حتى ${IVR_MAX_SUBMENUS} قوائم.`}>
            {f.submenus.length === 0 && <p className="text-[12px] text-muted-light dark:text-muted-dark">لا توجد قوائم فرعية.</p>}
            {f.submenus.map((s, i) => (
              <div key={s.id} className="rounded-xl border border-border-light dark:border-border-dark p-3 space-y-2">
                <div className="flex items-end gap-2">
                  <div className="flex-1 min-w-0"><Input label="اسم القائمة الفرعية" maxLength={40} value={s.name} onChange={(e) => setSub(i, { name: e.target.value })} /></div>
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => removeSub(i)}><Trash2 className="h-4 w-4" /> حذف</Button>
                </div>
                <Input label="ما يُقال في أولها" maxLength={IVR_MAX_TEXT} value={s.prompt} onChange={(e) => setSub(i, { prompt: e.target.value })} />
                <OptionsEditor options={s.options} submenus={f.submenus} kinds={SUB_TARGETS} onChange={(options) => setSub(i, { options })} />
              </div>
            ))}
            {f.submenus.length < IVR_MAX_SUBMENUS && (
              <Button size="sm" variant="secondary" onClick={() => set({ submenus: [...f.submenus, { id: newSubId(), name: '', prompt: '', options: [{ digit: '1', prompt: '', target: { kind: 'department', id: 'd1' } }] }] })}>
                <Plus className="h-4 w-4" /> قائمة فرعية
              </Button>
            )}
          </Section>

          <Section title="لو المتصل لم يضغط أو ضغط رقمًا غير موجود">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select label="مدة الانتظار" value={f.waitSec} onChange={(e) => set({ waitSec: Number(e.target.value) })}>
                {IVR_WAIT.map((w) => <option key={w} value={w}>{w} ثوانٍ</option>)}
              </Select>
              <Select label="إعادة الخيارات" value={f.repeats} onChange={(e) => set({ repeats: Number(e.target.value) })}>
                {[1, 2, 3].map((r) => <option key={r} value={r}>{r === 1 ? 'مرة واحدة' : r === 2 ? 'مرتين' : '3 مرات'}</option>)}
              </Select>
            </div>
            <div>
              <p className="text-small font-medium mb-1.5">ثم تتحوّل المكالمة إلى</p>
              <TargetPicker value={f.fallback} kinds={FALLBACK_TARGETS} onChange={(fallback) => set({ fallback })} />
            </div>
          </Section>

          <Section title="مواعيد العمل" hint="خارج المواعيد يسمع المتصل رسالة أخرى بدل الخيارات.">
            <div className="flex flex-wrap gap-1.5">
              {([['always', 'طوال الوقت'], ['team', 'مواعيد عمل الفريق'], ['custom', 'مواعيد مخصّصة']] as const).map(([k, t]) => (
                <button key={k} type="button" onClick={() => set({ hours: k })} className={cn('rounded-full border px-3 py-1 text-small font-medium', f.hours === k ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}>
                  {t}
                </button>
              ))}
            </div>
            {f.hours === 'custom' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABEL.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => set({ days: f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i].sort() })}
                      className={cn('rounded-lg border px-2.5 py-1 text-[12px] font-medium', f.days.includes(i) ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark')}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="time" label="من" value={f.hoursFrom} onChange={(e) => set({ hoursFrom: e.target.value })} />
                  <Input type="time" label="إلى" value={f.hoursTo} onChange={(e) => set({ hoursTo: e.target.value })} />
                </div>
              </>
            )}
            {f.hours !== 'always' && (
              <>
                <Textarea label="رسالة خارج مواعيد العمل" rows={2} maxLength={IVR_MAX_TEXT} value={f.afterHoursText} onChange={(e) => set({ afterHoursText: e.target.value })} />
                <div>
                  <p className="text-small font-medium mb-1.5">وبعدها</p>
                  <TargetPicker value={f.afterHours} kinds={AFTER_HOURS_TARGETS} onChange={(afterHours) => set({ afterHours })} />
                </div>
              </>
            )}
          </Section>

          <Section title="البريد الصوتي" hint={usesVoicemail(f) ? 'يترك المتصل رسالته، وتصل للفريق في سجل المكالمات مع التسجيل.' : 'غير مستخدم الآن — اختره لخيار، أو لما بعد عدم الضغط، أو لخارج مواعيد العمل.'}>
            <Textarea label="ما يسمعه المتصل قبل التسجيل" rows={2} maxLength={IVR_MAX_TEXT} value={f.voicemail.greeting} onChange={(e) => set({ voicemail: { ...f.voicemail, greeting: e.target.value } })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select label="أقصى مدة للرسالة" value={f.voicemail.maxSec} onChange={(e) => set({ voicemail: { ...f.voicemail, maxSec: Number(e.target.value) } })}>
                {IVR_VOICEMAIL_SEC.map((s) => <option key={s} value={s}>{s / 60} {s === 60 ? 'دقيقة' : 'دقائق'}</option>)}
              </Select>
              <Select label="تصل الرسائل إلى" value={f.voicemail.departmentId} onChange={(e) => set({ voicemail: { ...f.voicemail, departmentId: e.target.value } })}>
                {departments.map((d) => <option key={d.id} value={d.id}>قسم {d.name}</option>)}
              </Select>
            </div>
            <label className="flex items-center gap-2 text-small">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={f.voicemail.transcribe} onChange={(e) => set({ voicemail: { ...f.voicemail, transcribe: e.target.checked } })} />
              تحويل الرسالة لنص مكتوب
            </label>
            <p className="text-[12px] text-muted-light dark:text-muted-dark">دقائق الرسالة تُحتسب كمكالمة واردة، ويُحفظ التسجيل 90 يومًا.</p>
          </Section>
        </div>

        <div className="lg:sticky lg:top-4 space-y-2">
          <IvrSimulator menu={f} compact />
          <p className="text-[12px] text-muted-light dark:text-muted-dark text-center">جرّب التعديلات قبل الحفظ. التجربة في المتصفح وبدون تكلفة.</p>
        </div>
      </div>
    </div>
  );
}
