import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, FastForward, MessageSquareText, Timer, UserRound, WifiOff, HelpCircle, PhoneIncoming } from 'lucide-react';
import { useInternalCallStore } from '@/store/useInternalCallStore';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useUIStore } from '@/store/useUIStore';
import { useAiQuestionsStore } from '@/store/useAiQuestionsStore';
import { Button, Modal, Select, Textarea } from '@components/ui';
import { cn } from '@/utils/cn';

/** The three people the demo can act as. */
const SIM_USERS: { agentId: string; label: string }[] = [
  { agentId: 'a1', label: 'أدمن' },
  { agentId: 'a5', label: 'موظف لديه الصلاحية' },
  { agentId: 'a3', label: 'موظف بدون الصلاحية' },
];

const EXAMPLES = ['هل عندكم صيانة بعد البيع؟', 'هل يوجد موقف سيارات للزوار؟', 'ما مواعيد العمل في رمضان؟'];

/**
 * «⏩ محاكاة»: everything the demo pretends happened — a customer asking, time
 * passing, another person signing in — lives here, not inside the pages.
 */
export function SimulationMenu(): JSX.Element {
  const [open, setOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const agents = useDataStore((s) => s.agents);
  const roles = useDataStore((s) => s.roles);
  const showToast = useUIStore((s) => s.showToast);
  const noStaff = useAiQuestionsStore((s) => s.noStaffOnline);
  const setNoStaff = useAiQuestionsStore((s) => s.setNoStaffOnline);
  const expire = useAiQuestionsStore((s) => s.expire);
  const simConversationId = useAiQuestionsStore((s) => s.simConversationId);
  const setPanelOpen = useAiQuestionsStore((s) => s.setSimPanelOpen);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const currentAgentId = user?.agentId ?? agents.find((a) => a.email === user?.email)?.id ?? 'a1';

  const switchTo = (agentId: string): void => {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return;
    updateUser({ agentId: agent.id, name: agent.name, email: agent.email });
    useAiQuestionsStore.getState().dismissPhonePush();
    const role = roles.find((r) => r.id === agent.roleId);
    showToast(`تعمل الآن باسم ${agent.name} (${role?.name ?? ''})`, 'info');
    setOpen(false);
  };

  /** A colleague who is online calls the signed-in person. */
  const colleagueCalls = (): void => {
    setOpen(false);
    if (useInternalCallStore.getState().call) return showToast('لديك مكالمة جارية', 'info');
    const pool = agents.filter((a) => !a.isAi && a.id !== currentAgentId && a.invitationStatus === 'active' && a.status !== 'offline');
    const peer = pool[Math.floor(Math.random() * pool.length)];
    if (!peer) return showToast('لا يوجد زميل متصل الآن', 'info');
    useInternalCallStore.getState().ring(peer.id);
  };

  const passWait = (): void => {
    const n = expire(true);
    showToast(n > 0 ? `انتهت مدة الانتظار، وحُوّلت ${n === 1 ? 'محادثة واحدة' : `${n} محادثات`} إلى موظف` : 'لا توجد محادثات بانتظار إجابة', n > 0 ? 'success' : 'info');
    setOpen(false);
  };

  const item = 'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-small text-start hover:bg-bg-light dark:hover:bg-bg-dark transition-colors disabled:opacity-40 disabled:pointer-events-none';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-small font-semibold border transition-colors',
          open ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300' : 'border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10',
        )}
      >
        <FastForward className="h-4 w-4" />
        <span className="max-sm:sr-only">محاكاة</span>
      </button>
      {open && (
        <div className="absolute top-11 end-0 w-72 max-sm:fixed max-sm:inset-x-3 max-sm:top-14 max-sm:w-auto rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark shadow-xl p-1.5 z-50">
          <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold text-muted-light dark:text-muted-dark">أسئلة تحتاج إجابة</p>
          <button className={item} onClick={() => { setAskOpen(true); setOpen(false); }}>
            <HelpCircle className="h-4 w-4 text-primary" />
            عميل سأل سؤالًا لا يعرفه المساعد
          </button>
          <button className={item} onClick={passWait}>
            <Timer className="h-4 w-4 text-primary" />
            مرور مدة الانتظار
          </button>
          <button className={item} onClick={() => setNoStaff(!noStaff)} role="menuitemcheckbox" aria-checked={noStaff}>
            <WifiOff className="h-4 w-4 text-primary" />
            <span className="flex-1">لا يوجد موظف متصل</span>
            <span className={cn('h-5 w-9 rounded-full relative transition-colors', noStaff ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', noStaff ? 'start-[18px]' : 'start-0.5')} />
            </span>
          </button>
          <button className={item} disabled={!simConversationId} onClick={() => { setPanelOpen(true); setOpen(false); }}>
            <MessageSquareText className="h-4 w-4 text-primary" />
            محادثة العميل
          </button>
          <div className="my-1.5 h-px bg-border-light dark:bg-border-dark" />
          <p className="px-3 pt-1 pb-1 text-[11px] font-bold text-muted-light dark:text-muted-dark">المكالمات الداخلية</p>
          <button className={item} onClick={colleagueCalls}>
            <PhoneIncoming className="h-4 w-4 text-primary" />
            زميل يتصل بك
          </button>
          <div className="my-1.5 h-px bg-border-light dark:bg-border-dark" />
          <p className="px-3 pt-1 pb-1 text-[11px] font-bold text-muted-light dark:text-muted-dark flex items-center gap-1">
            <UserRound className="h-3.5 w-3.5" />
            تبديل المستخدم
          </p>
          {SIM_USERS.map((u) => {
            const agent = agents.find((a) => a.id === u.agentId);
            const active = currentAgentId === u.agentId;
            return (
              <button key={u.agentId} className={item} onClick={() => switchTo(u.agentId)} role="menuitemradio" aria-checked={active}>
                <span className={cn('h-4 w-4 flex items-center justify-center', active ? 'text-primary' : 'text-transparent')}>
                  <Check className="h-4 w-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{u.label}</span>
                  <span className="block text-[11px] text-muted-light dark:text-muted-dark truncate">{agent?.name}</span>
                </span>
                <ChevronLeft className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark" />
              </button>
            );
          })}
        </div>
      )}
      <AskModal open={askOpen} onClose={() => setAskOpen(false)} />
    </div>
  );
}

function AskModal({ open, onClose }: { open: boolean; onClose: () => void }): JSX.Element {
  const channels = useDataStore((s) => s.channels).filter((c) => !c.planSuspended);
  const contacts = useDataStore((s) => s.contacts);
  const departments = useDataStore((s) => s.departments);
  const addConversation = useDataStore((s) => s.addConversation);
  const showToast = useUIStore((s) => s.showToast);
  const ask = useAiQuestionsStore((s) => s.ask);
  const setSimConversation = useAiQuestionsStore((s) => s.setSimConversation);
  const setPanelOpen = useAiQuestionsStore((s) => s.setSimPanelOpen);
  const [channelId, setChannelId] = useState('ch1');
  const [text, setText] = useState('');

  const submit = (): void => {
    const question = text.trim();
    if (!question) return;
    const pool = contacts.filter((c) => !c.blocked);
    const contact = pool[Math.floor(Math.random() * pool.length)];
    const departmentId = departments.find((d) => d.channels.includes(channelId))?.id ?? null;
    const conversationId = addConversation({
      contactId: contact.id,
      channelId,
      initialMessage: question,
      assignedTo: null,
      departmentId,
      direction: 'in',
      aiActive: true,
    });
    const result = ask(channelId, conversationId, question);
    setSimConversation(conversationId);
    setPanelOpen(true);
    if (result === 'learned') showToast('المساعد أجاب من إجابة محفوظة سابقًا', 'success');
    if (result === 'transferred') showToast('لا يوجد موظف متصل، فحُوّلت المحادثة إلى موظف فورًا', 'info');
    setText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="عميل سأل سؤالًا لا يعرفه المساعد"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button onClick={submit} disabled={!text.trim()}>إرسال السؤال</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select label="الحساب" value={channelId} onChange={(e) => setChannelId(e.target.value)}>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Textarea label="سؤال العميل" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="اكتب سؤال العميل" />
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setText(ex)} className="h-7 px-2.5 rounded-full border border-border-light dark:border-border-dark text-[12px] hover:border-primary/50">
              {ex}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
