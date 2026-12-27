import { useEffect } from 'react';
import { useAiQuestionsStore } from '@/store/useAiQuestionsStore';

/** Hands a waiting conversation to a person once its wait runs out with no answer. */
export function useAiQuestionsTimer(): void {
  useEffect(() => {
    const id = window.setInterval(() => {
      const { questions, expire } = useAiQuestionsStore.getState();
      if (questions.some((q) => q.waits.length > 0)) expire();
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
}
