import { useEffect, useRef, useState } from 'react';
import { X, Bot, UserRound, Clock, ArrowLeftRight } from 'lucide-react';
import { useDataStore } from '@/store/useDataStore';
import { useAiQuestionsStore } from '@/store/useAiQuestionsStore';
import { ChannelIcon } from '@components/ui';
import { cn } from '@/utils/cn';

/** The simulated customer's side of the conversation: the wait message, then the answer. */
export function CustomerChatPanel(): JSX.Element | null {
  const open = useAiQuestionsStore((s) => s.simPanelOpen);
  const setOpen = useAiQuestionsStore((s) => s.setSimPanelOpen);
  const conversationId = useAiQuestionsStore((s) => s.simConversationId);
  const questions = useAiQuestionsStore((s) => s.questions);
  const conversation = useDataStore((s) => s.conversations.find((c) => c.id === conversationId));
  const channel = useDataStore((s) => s.channels.find((c) => c.id === conversation?.channelId));
  const contact = useDataStore((s) => s.contacts.find((c) => c.id === conversation?.contactId));
  const [now, setNow] = useState(Date.now());
  const endRef = useRef<HTMLDivElement>(null);

  const wait = questions.flatMap((q) => q.waits).find((w) => w.conversationId === conversationId);
  useEffect(() => {
    if (!wait) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [wait]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [conversation?.messages.length, open]);

  if (!open || !conversation) return null;

  const left = wait ? Math.max(0, new Date(wait.deadline).getTime() - now) : 0;
  const mmss = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;

  return (
    <div className="fixed bottom-6 left-[270px] z-[60] w-80 max-h-[460px] flex flex-col rounded-2xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark shadow-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border-light dark:border-border-dark">
        {channel && <ChannelIcon type={channel.type} size={18} />}
        <div className="flex-1 min-w-0">
          <p className="text-small font-bold truncate">محادثة العميل — {contact?.name}</p>
          <p className="text-[11px] text-muted-light dark:text-muted-dark truncate">{channel?.name}</p>
        </div>
        <button onClick={() => setOpen(false)} aria-label="إغلاق" className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-bg-light dark:hover:bg-bg-dark">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className={cn(
        'px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5',
        wait ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : conversation.aiHandedOff ? 'bg-primary/10 text-primary' : 'bg-success/10 text-success',
      )}>
        {wait ? <Clock className="h-3.5 w-3.5" /> : conversation.aiHandedOff ? <ArrowLeftRight className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
        {wait ? `بانتظار إجابة موظف — يتبقى ${mmss}` : conversation.aiHandedOff ? 'حُوّلت المحادثة إلى موظف' : 'المساعد يتولى المحادثة'}
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-bg-light dark:bg-bg-dark">
        {conversation.messages.filter((m) => m.type !== 'note').map((m) => {
          const fromCustomer = m.direction === 'in';
          return (
            <div key={m.id} className={cn('flex', fromCustomer ? 'justify-start' : 'justify-end')}>
              <div className={cn(
                'max-w-[85%] rounded-2xl px-3 py-2 text-small whitespace-pre-line leading-relaxed',
                fromCustomer ? 'bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark' : 'bg-primary text-white',
              )}>
                {!fromCustomer && (
                  <span className="flex items-center gap-1 text-[10px] opacity-80 mb-0.5">
                    {m.sender === 'ai' ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}
                    {m.sender === 'ai' ? 'المساعد الذكي' : 'موظف'}
                  </span>
                )}
                {m.content}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
    </div>
  );
}
