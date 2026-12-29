import { useNavigate } from 'react-router-dom';
import { Clock, ListTree, Pencil, Plus, Voicemail } from 'lucide-react';
import { Button } from '@components/ui';
import { useIvrStore } from '@/store/useIvrStore';
import { useNumbersStore, type OwnedNumber } from '@/store/useNumbersStore';
import { useUIStore } from '@/store/useUIStore';
import { DAY_LABEL, IVR_TEMPLATES, draftIvr, type IvrMenu } from '@/utils/ivr';
import { useTargetName } from '@/components/numbers/ivrShared';
import { IvrSimulator } from '@/components/numbers/IvrSimulator';
import { FeatureSwitch } from '@/components/numbers/FeatureSwitch';

function hoursText(m: IvrMenu): string {
  if (m.hours === 'always') return 'يعمل طوال الوقت';
  if (m.hours === 'team') return 'بمواعيد عمل الفريق';
  const days = m.days.length === 7 ? 'كل الأيام' : m.days.map((d) => DAY_LABEL[d]).join('، ');
  return `${days} · ${m.hoursFrom}–${m.hoursTo}`;
}

/** A number's own voice menu: on/off, what the caller hears, and a phone to try it. */
export function NumberIvrTab({ n, canManage, onVoicemails }: { n: OwnedNumber; canManage: boolean; onVoicemails: () => void }): JSX.Element {
  const navigate = useNavigate();
  const menus = useIvrStore((s) => s.menus);
  const upsert = useIvrStore((s) => s.upsert);
  const setActive = useIvrStore((s) => s.setActive);
  const update = useNumbersStore((s) => s.update);
  const defaults = useNumbersStore((s) => s.voiceAgent);
  const showToast = useUIStore((s) => s.showToast);
  const menuId = n.ivrMenuId ?? n.route.menuId;
  const menu = menus.find((m) => m.id === menuId);
  const name = useTargetName(menu?.submenus);
  const on = n.route.kind === 'ivr' && !!menu;
  const keep = { id: n.route.id, departmentId: n.route.departmentId };

  const create = (): void => {
    const draft = draftIvr(IVR_TEMPLATES[0], { dialect: defaults.dialect, voice: defaults.voice });
    const m: IvrMenu = { ...draft, name: `قائمة ${n.label}` };
    upsert(m);
    update(n.id, { ivrMenuId: m.id });
    navigate(`/numbers/ivr/${m.id}?number=${n.id}`);
  };
  const setOn = (v: boolean): void => {
    if (!menu) return;
    if (v) {
      if (!menu.active) setActive(menu.id, true);
      update(n.id, { route: { kind: 'ivr', ...keep, menuId: menu.id }, ivrMenuId: menu.id, forwardTo: undefined });
      showToast(n.route.kind === 'ai' ? 'تم تفعيل الرد الآلي، وأُوقف المساعد الصوتي على هذا الرقم' : n.forwardTo ? 'تم تفعيل الرد الآلي، وأُلغي تحويل المكالمات' : 'تم تفعيل الرد الآلي على هذا الرقم', 'success');
    } else {
      update(n.id, { route: { kind: 'agent', ...keep } });
      showToast('تم إيقاف الرد الآلي، وتُحوَّل المكالمات إلى الموظف المسؤول', 'success');
    }
  };

  return (
    <div className="space-y-5">
      <FeatureSwitch
        tone="amber"
        icon={<ListTree className="h-5 w-5" />}
        title="الرد الآلي (IVR) على هذا الرقم"
        desc="قائمة صوتية ترحّب بالمتصل وتوجّهه بضغطة زر للقسم أو الموظف أو المساعد الصوتي، وتستقبل البريد الصوتي خارج أوقات العمل. دقائقها تُحسب مكالمة واردة من رصيد الرقم."
        checked={on}
        disabled={!canManage || !menu}
        disabledHint={!menu ? 'أنشئ قائمة هذا الرقم أولًا، ثم فعّلها.' : undefined}
        onChange={setOn}
      />

      {!menu ? (
        <div className="rounded-card border border-dashed border-border-light dark:border-border-dark p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600"><ListTree className="h-5 w-5" /></span>
          <p className="text-body font-bold">لا توجد قائمة صوتية لهذا الرقم</p>
          <p className="mx-auto mt-1 max-w-md text-small text-muted-light dark:text-muted-dark">ابدأ بقائمة جاهزة (المبيعات، خدمة العملاء، الفواتير) وعدّلها كما تريد.</p>
          {canManage && <Button className="mt-4 text-white" onClick={create}><Plus className="h-4 w-4" /> إنشاء القائمة الصوتية</Button>}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
          <section className="rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5 space-y-4 min-w-0">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-body font-bold">{menu.name}</h3>
                <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5 inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {hoursText(menu)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={onVoicemails}><Voicemail className="h-4 w-4" /> رسائل البريد الصوتي</Button>
                {canManage && <Button size="sm" className="text-white" onClick={() => navigate(`/numbers/ivr/${menu.id}?number=${n.id}`)}><Pencil className="h-4 w-4" /> تعديل القائمة</Button>}
              </div>
            </div>
            <div className="rounded-xl bg-bg-light dark:bg-bg-dark px-3 py-2.5 text-small">
              <p className="text-[12px] font-semibold text-muted-light dark:text-muted-dark">الترحيب</p>
              <p className="mt-0.5">«{menu.greeting}»</p>
            </div>
            <div>
              <p className="text-small font-semibold mb-2">الخيارات</p>
              <div className="rounded-xl border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
                {menu.options.map((o) => (
                  <div key={o.digit} className="flex items-center gap-3 px-3 py-2 text-small">
                    <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0">{o.digit}</span>
                    <span className="min-w-0 flex-1 truncate">{o.prompt}</span>
                    <span className="text-[12px] text-muted-light dark:text-muted-dark whitespace-nowrap">← {name(o.target)}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[12px] text-muted-light dark:text-muted-dark">
              البريد الصوتي يصل إلى قسم {name({ kind: 'department', id: menu.voicemail.departmentId })}{menu.voicemail.transcribe ? '، مع نص الرسالة' : ''}.
            </p>
          </section>
          <section className="rounded-card border border-border-light dark:border-border-dark p-4">
            <p className="text-small font-bold mb-1">جرّب القائمة</p>
            <p className="text-[12px] text-muted-light dark:text-muted-dark mb-3">أنت المتصل: اضغط «اتصال» واختر من القائمة.</p>
            <IvrSimulator menu={menu} compact />
          </section>
        </div>
      )}
    </div>
  );
}
