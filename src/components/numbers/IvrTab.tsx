import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FlaskConical, ListTree, Pencil, Phone, Plus, Trash2, Voicemail } from 'lucide-react';
import { Button, Modal, useConfirm } from '@components/ui';
import { useIvrStore } from '@/store/useIvrStore';
import { useNumbersStore } from '@/store/useNumbersStore';
import { useUIStore } from '@/store/useUIStore';
import { DAY_LABEL, IVR_TEMPLATES, type IvrMenu } from '@/utils/ivr';
import { useTargetName } from '@/components/numbers/ivrShared';
import { IvrSimulator } from '@/components/numbers/IvrSimulator';
import { cn } from '@/utils/cn';

function hoursText(m: IvrMenu): string {
  if (m.hours === 'always') return 'يعمل طوال الوقت';
  if (m.hours === 'team') return 'بمواعيد عمل الفريق';
  const days = m.days.length === 7 ? 'كل الأيام' : m.days.map((d) => DAY_LABEL[d]).join('، ');
  return `${days} · ${m.hoursFrom}–${m.hoursTo}`;
}

function MenuCard({ m, canManage, onTest }: { m: IvrMenu; canManage: boolean; onTest: () => void }): JSX.Element {
  const navigate = useNavigate();
  const numbers = useNumbersStore((s) => s.numbers);
  const update = useNumbersStore((s) => s.update);
  const setActive = useIvrStore((s) => s.setActive);
  const remove = useIvrStore((s) => s.remove);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const name = useTargetName(m.submenus);
  const used = numbers.filter((n) => n.route.kind === 'ivr' && n.route.menuId === m.id);
  const del = async (): Promise<void> => {
    const ok = await confirm({
      title: `حذف «${m.name}»؟`,
      message: used.length
        ? `تستخدمها ${used.length} ${used.length === 1 ? 'رقم' : 'أرقام'}، وسترن مكالماتها عند الموظف الاحتياطي لكل رقم.`
        : 'لا يستخدمها أي رقم الآن.',
      variant: 'danger',
      confirmText: 'نعم، احذف',
    });
    if (!ok) return;
    used.forEach((n) => update(n.id, { route: { kind: 'agent', id: n.route.id, departmentId: n.route.departmentId } }));
    remove(m.id);
    showToast('تم حذف القائمة', 'success');
  };
  return (
    <div className={cn('rounded-card border border-border-light dark:border-border-dark p-4 space-y-3', !m.active && 'opacity-75')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center flex-shrink-0"><ListTree className="h-5 w-5" /></span>
          <div className="min-w-0">
            <b className="text-body block truncate">{m.name}</b>
            <span className="text-[12px] text-muted-light dark:text-muted-dark inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {hoursText(m)}</span>
          </div>
        </div>
        {canManage ? (
          <label className="inline-flex items-center gap-2 text-[12px] font-semibold cursor-pointer flex-shrink-0">
            <span className={m.active ? 'text-success' : 'text-muted-light dark:text-muted-dark'}>{m.active ? 'مفعّلة' : 'متوقفة'}</span>
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={m.active}
              onChange={(e) => { setActive(m.id, e.target.checked); showToast(e.target.checked ? 'تم تفعيل القائمة' : 'أُوقفت القائمة — المكالمات ترن عند الموظف الاحتياطي', 'success'); }}
            />
          </label>
        ) : (
          <span className={cn('text-[11px] px-2 py-0.5 rounded-full font-semibold', m.active ? 'bg-success/15 text-success' : 'bg-border-light dark:bg-border-dark')}>{m.active ? 'مفعّلة' : 'متوقفة'}</span>
        )}
      </div>
      <ul className="space-y-1">
        {m.options.map((o) => (
          <li key={o.digit} className="flex items-center gap-2 text-small">
            <span className="h-6 w-6 rounded-md bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark inline-flex items-center justify-center font-bold tabular-nums text-[12px]">{o.digit}</span>
            <span className="truncate">{name(o.target)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1.5">
        {used.length === 0 ? (
          <span className="text-[12px] text-muted-light dark:text-muted-dark">لا يستخدمها أي رقم بعد</span>
        ) : (
          used.map((n) => (
            <span key={n.id} className="text-[11.5px] px-2 py-0.5 rounded-full bg-primary/10 text-primary inline-flex items-center gap-1" dir="ltr"><Phone className="h-3 w-3" /> {n.e164}</span>
          ))
        )}
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button size="sm" variant="secondary" onClick={onTest}><FlaskConical className="h-4 w-4" /> جرّب القائمة</Button>
        {canManage && (
          <>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/numbers/ivr/${m.id}`)}><Pencil className="h-4 w-4" /> تعديل</Button>
            <Button size="sm" variant="ghost" className="text-danger ms-auto" onClick={() => void del()} aria-label="حذف القائمة"><Trash2 className="h-4 w-4" /></Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Tab «الرد الآلي (IVR)» in «الأرقام والاتصالات». */
export function IvrTab({ canManage, onVoicemails }: { canManage: boolean; onVoicemails: () => void }): JSX.Element {
  const menus = useIvrStore((s) => s.menus);
  const logs = useNumbersStore((s) => s.logs);
  const navigate = useNavigate();
  const [pick, setPick] = useState(false);
  const [test, setTest] = useState<string | null>(null);
  const voicemails = useMemo(() => logs.filter((l) => l.voicemail).length, [logs]);
  const testing = menus.find((m) => m.id === test);
  return (
    <div className="space-y-4">
      <div className="rounded-card border border-amber-500/20 bg-amber-500/5 p-4 flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 max-w-2xl">
          <p className="text-body font-bold inline-flex items-center gap-2"><ListTree className="h-5 w-5 text-amber-600" /> الرد الآلي (IVR)</p>
          <p className="text-small text-muted-light dark:text-muted-dark mt-1">
            قائمة صوتية ترد على المتصل، مثل «للمبيعات اضغط 1، لخدمة العملاء اضغط 2». تكتب النص ويتحوّل لصوت بأحد الأصوات المعتمدة، ثم تربط القائمة بأرقامك.
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2 text-[11.5px]">
            {['دقائق القائمة تُحتسب كمكالمة واردة من رصيد الاتصالات', 'تحويل النص لصوت بدون تكلفة إضافية', 'البريد الصوتي يصل مع نصه مكتوبًا'].map((t) => (
              <span key={t} className="px-2 py-0.5 rounded-full bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark">{t}</span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onVoicemails}><Voicemail className="h-4 w-4" /> رسائل البريد الصوتي ({voicemails})</Button>
          {canManage && <Button className="text-white" onClick={() => setPick(true)}><Plus className="h-4 w-4" /> قائمة جديدة</Button>}
        </div>
      </div>

      {menus.length === 0 ? (
        <div className="py-10 text-center">
          <ListTree className="h-8 w-8 mx-auto text-muted-light dark:text-muted-dark" />
          <p className="text-body font-semibold mt-3">لا توجد قوائم صوتية بعد</p>
          {canManage && <Button className="text-white mt-4" onClick={() => setPick(true)}><Plus className="h-4 w-4" /> قائمة جديدة</Button>}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {menus.map((m) => <MenuCard key={m.id} m={m} canManage={canManage} onTest={() => setTest(m.id)} />)}
        </div>
      )}

      <Modal open={pick} onClose={() => setPick(false)} title="قائمة صوتية جديدة" size="lg">
        <p className="text-small text-muted-light dark:text-muted-dark mb-3">ابدأ من قالب جاهز وعدّل عليه، أو من قائمة فارغة.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {IVR_TEMPLATES.map((t) => (
            <button key={t.key} type="button" onClick={() => navigate(`/numbers/ivr/new?template=${t.key}`)} className="text-start rounded-xl border border-border-light dark:border-border-dark p-3 hover:border-primary/50 hover:bg-primary/5">
              <b className="text-small block">{t.title}</b>
              <span className="block text-[12px] text-muted-light dark:text-muted-dark mt-0.5">{t.text}</span>
              <span className="block text-[11.5px] text-primary mt-1.5">{t.options.length} {t.options.length === 1 ? 'خيار' : 'خيارات'}{t.submenus.length ? ` · ${t.submenus.length} قائمة فرعية` : ''}</span>
            </button>
          ))}
          <button type="button" onClick={() => navigate('/numbers/ivr/new')} className="text-start rounded-xl border border-dashed border-border-light dark:border-border-dark p-3 hover:border-primary/50">
            <b className="text-small block">قائمة فارغة</b>
            <span className="block text-[12px] text-muted-light dark:text-muted-dark mt-0.5">ابدأ من الصفر.</span>
          </button>
        </div>
      </Modal>

      <Modal open={!!testing} onClose={() => setTest(null)} title={`جرّب «${testing?.name ?? ''}»`} size="sm">
        {testing && <IvrSimulator menu={testing} />}
        <p className="text-[12px] text-muted-light dark:text-muted-dark text-center mt-3">تجربة في المتصفح، بدون تكلفة ولا مكالمة حقيقية.</p>
      </Modal>
    </div>
  );
}
