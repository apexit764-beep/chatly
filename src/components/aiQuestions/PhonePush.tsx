import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useAiQuestionsStore } from '@/store/useAiQuestionsStore';

/** How the same notification looks on the staff member's phone, beside the screen. */
export function PhonePush(): JSX.Element {
  const push = useAiQuestionsStore((s) => s.phonePush);
  const dismiss = useAiQuestionsStore((s) => s.dismissPhonePush);
  const navigate = useNavigate();

  useEffect(() => {
    if (!push) return;
    const id = window.setTimeout(dismiss, 9000);
    return () => window.clearTimeout(id);
  }, [push, dismiss]);

  const time = new Date().toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });

  return (
    <AnimatePresence>
      {push && (
        <motion.div
          key={push.id}
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          className="fixed bottom-6 left-6 z-[70] w-[230px] h-[440px] rounded-[34px] bg-[#0B1220] p-2.5 shadow-2xl ring-1 ring-black/40"
          aria-label="إشعار على الجوال"
        >
          <div className="relative h-full w-full rounded-[26px] overflow-hidden bg-gradient-to-b from-[#1E3A8A] via-[#312E81] to-[#0F172A]">
            <div className="absolute top-2 left-1/2 -translate-x-1/2 h-5 w-20 rounded-full bg-black" />
            <p className="mt-12 text-center text-white text-[34px] font-light tabular-nums">{time}</p>
            <button
              onClick={() => { navigate(push.link); dismiss(); }}
              className="absolute top-32 inset-x-2.5 rounded-2xl bg-white/85 backdrop-blur p-2.5 text-start shadow-lg"
            >
              <span className="flex items-center gap-1.5 text-[10px] text-slate-600">
                <span className="h-4 w-4 rounded-[5px] bg-primary text-white text-[9px] font-bold flex items-center justify-center">Q</span>
                Qhub · الآن
              </span>
              <span className="block mt-1 text-[12px] font-bold text-slate-900">{push.title}</span>
              <span className="block text-[11px] text-slate-700 leading-snug line-clamp-3">{push.body}</span>
            </button>
            <button onClick={dismiss} aria-label="إغلاق" className="absolute bottom-3 left-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-white/15 text-white flex items-center justify-center">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
