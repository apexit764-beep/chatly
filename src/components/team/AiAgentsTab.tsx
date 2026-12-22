import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bot, Edit2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button, Card, Modal, useConfirm } from '@components/ui';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { useAiAgentsStore } from '@/store/useAiAgentsStore';
import { useAISourceStore } from '@/store/useAISourceStore';
import { useDataStore } from '@/store/useDataStore';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';
import { AI_AGENT_TEMPLATES, type AiAgentConfig } from '@/utils/aiAgents';

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onChange}
      className={cn('relative h-5 w-9 flex-shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}
    >
      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', on ? 'start-0.5' : 'end-0.5')} />
    </button>
  );
}

export function AiAvatar({ a, size = 48 }: { a: Pick<AiAgentConfig, 'name' | 'color'>; size?: number }): JSX.Element {
  return (
    <span className="relative inline-flex flex-none" style={{ width: size, height: size }}>
      <span className="flex h-full w-full items-center justify-center rounded-full font-bold text-white" style={{ background: a.color, fontSize: size * 0.4, color: '#fff' }}>
        {(a.name || '؟').slice(0, 1)}
      </span>
      <span className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-violet-600 text-white dark:border-surface-dark" style={{ color: '#fff' }}>
        <Bot className="h-3 w-3" />
      </span>
    </span>
  );
}

export function AiAgentsTab(): JSX.Element {
  const navigate = useNavigate();
  const list = useAiAgentsStore((s) => s.agents);
  const remove = useAiAgentsStore((s) => s.remove);
  const setActive = useAiAgentsStore((s) => s.setActive);
  const departments = useDataStore((s) => s.departments);
  const roles = useDataStore((s) => s.roles);
  const source = useAISourceStore((s) => s.source);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const { aiAgentsUsed, aiAgentsLimit, aiAgentsReached } = usePlanLimits();
  const [limitOpen, setLimitOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);

  const add = (): void => {
    if (aiAgentsReached) { setLimitOpen(true); return; }
    setPickOpen(true);
  };
  const askDelete = async (a: AiAgentConfig): Promise<void> => {
    const ok = await confirm({
      title: 'حذف الموظف الذكي؟',
      message: `سيُحذف «${a.name}»، والمحادثات المسندة إليه تعود لقسمها دون موظف.`,
      variant: 'danger',
      confirmText: 'حذف',
    });
    if (!ok) return;
    remove(a.id);
    showToast('تم حذف الموظف الذكي', 'success');
  };
  const limitText = aiAgentsLimit === -1 ? `${aiAgentsUsed} (بلا حد)` : `${aiAgentsUsed} من ${aiAgentsLimit}`;
  const pct = aiAgentsLimit > 0 ? Math.min(100, (aiAgentsUsed / aiAgentsLimit) * 100) : aiAgentsLimit === -1 ? 0 : 100;

  return (
    <div className="space-y-5">
      <Card className="border-l-4 border-l-violet-500 bg-gradient-to-br from-violet-500/[0.04] to-fuchsia-500/[0.04] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-body font-bold">موظفون بالذكاء الاصطناعي يعملون مع فريقك</h2>
              <p className="mt-0.5 max-w-2xl text-small leading-relaxed text-muted-light dark:text-muted-dark">
                كل موظف ذكي له دور وصلاحيات مثل أي موظف، ويُعيَّن على أقسام وقنوات، وتُسند إليه المحادثات، ويحوّلها لموظف بشري أو لموظف ذكي آخر عند الحاجة.
                ردوده تُحتسب {source === 'balance' ? 'من رصيد الذكاء الاصطناعي' : 'على مفتاح API الخاص بك'} مثل المساعد الذكي.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="min-w-[150px]">
              <p className="text-[12px] text-muted-light dark:text-muted-dark">الموظفون الأذكياء في باقتك</p>
              <p className="text-body font-bold tabular-nums">{limitText}</p>
              {aiAgentsLimit !== -1 && (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border-light dark:bg-border-dark">
                  <div className={cn('h-full rounded-full', aiAgentsReached ? 'bg-warning' : 'bg-violet-500')} style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
            <button
              onClick={add}
              className="flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-small font-medium text-white hover:bg-primary-dark"
              style={{ color: '#fff' }}
            >
              <Plus className="h-4 w-4" /> إضافة موظف ذكي
            </button>
          </div>
        </div>
      </Card>

      {list.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-violet-500/10 text-violet-600"><Bot className="h-8 w-8" /></div>
          <h3 className="text-h3 font-bold">أضف أول موظف ذكي</h3>
          <p className="mx-auto mt-1 max-w-md text-body text-muted-light dark:text-muted-dark">ابدأ من قالب جاهز: مبيعات، دعم فني، حجوزات، أو شكاوى.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => {
            const role = roles.find((r) => r.id === a.roleId)?.name ?? '—';
            const depts = a.departments.map((id) => departments.find((d) => d.id === id)?.name).filter(Boolean).join('، ') || 'كل الأقسام';
            return (
              <Card key={a.id} className={cn('flex flex-col p-4', !a.active && 'opacity-70')}>
                <div className="flex items-start gap-3">
                  <AiAvatar a={a} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <b className="truncate text-body">{a.name}</b>
                      <Switch on={a.active} label={a.active ? 'إيقاف' : 'تشغيل'} onChange={() => { setActive(a.id, !a.active); showToast(a.active ? 'تم إيقاف الموظف الذكي' : 'تم تشغيل الموظف الذكي', 'success'); }} />
                    </div>
                    <p className="truncate text-small text-muted-light dark:text-muted-dark">{a.title || 'موظف ذكي'}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                      <span className={cn('rounded-full px-2 py-0.5 font-semibold', a.active ? 'bg-success/15 text-success' : 'bg-gray-500/15 text-muted-light dark:text-muted-dark')}>{a.active ? 'يعمل' : 'متوقف'}</span>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">الدور: {role}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 truncate text-[12px] text-muted-light dark:text-muted-dark">الأقسام: {depts}</p>
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-bg-light p-2.5 text-center dark:bg-bg-dark">
                  <div><b className="block text-body tabular-nums">{a.stats.conversations}</b><span className="text-[11px] text-muted-light dark:text-muted-dark">محادثة</span></div>
                  <div><b className="block text-body tabular-nums">{a.stats.resolvedPct}%</b><span className="text-[11px] text-muted-light dark:text-muted-dark">حُلّت دون تحويل</span></div>
                  <div><b className="block text-body tabular-nums">{a.stats.handedOver}</b><span className="text-[11px] text-muted-light dark:text-muted-dark">تحويل</span></div>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button type="button" onClick={() => navigate(`/team/ai/${a.id}`)} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-btn bg-primary/10 text-small font-semibold text-primary hover:bg-primary/20">
                    <Edit2 className="h-3.5 w-3.5" /> الإعدادات
                  </button>
                  <button type="button" onClick={() => void askDelete(a)} title="حذف" aria-label="حذف" className="flex h-8 w-8 items-center justify-center rounded-btn border border-border-light text-danger hover:bg-danger/10 dark:border-border-dark">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={pickOpen} onClose={() => setPickOpen(false)} title="إضافة موظف ذكي" size="md">
        <p className="mb-3 text-small text-muted-light dark:text-muted-dark">اختر قالبًا لتبدأ منه، ويمكنك تعديل كل شيء بعد ذلك.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {AI_AGENT_TEMPLATES.map((t) => (
            <button key={t.key} type="button" onClick={() => { setPickOpen(false); navigate(`/team/ai/new?template=${t.key}`); }} className="rounded-card border border-border-light p-3 text-start hover:border-violet-300 hover:bg-violet-500/5 dark:border-border-dark">
              <b className="block text-small">{t.label}</b>
              <small className="text-[11.5px] text-muted-light dark:text-muted-dark">{`قسم ${t.deptName}`}</small>
            </button>
          ))}
          <button type="button" onClick={() => { setPickOpen(false); navigate('/team/ai/new'); }} className="rounded-card border border-dashed border-border-light p-3 text-start hover:bg-bg-light dark:border-border-dark dark:hover:bg-bg-dark sm:col-span-2">
            <b className="block text-small">موظف ذكي فارغ</b>
            <small className="text-[11.5px] text-muted-light dark:text-muted-dark">اكتب تعليماته من البداية</small>
          </button>
        </div>
      </Modal>
      <Modal
        open={limitOpen}
        onClose={() => setLimitOpen(false)}
        title="وصلت لحد الموظفين الأذكياء"
        size="sm"
        footer={
          <div className="flex items-center gap-2">
            <Button onClick={() => navigate('/billing')}>الانتقال للباقات <ArrowUpRight className="h-4 w-4" /></Button>
            <Button variant="secondary" onClick={() => setLimitOpen(false)}>إلغاء</Button>
          </div>
        }
      >
        <p className="text-body leading-relaxed">
          {aiAgentsLimit === 0 ? 'باقتك الحالية لا تتضمّن موظفين أذكياء.' : `باقتك تتيح ${aiAgentsLimit} موظفين أذكياء، وكلهم مضافون.`} رقّ باقتك لإضافة المزيد، أو احذف موظفًا ذكيًا لا تحتاجه.
        </p>
      </Modal>
    </div>
  );
}
