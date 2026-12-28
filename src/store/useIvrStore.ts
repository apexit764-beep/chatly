import { create } from 'zustand';
import { IVR_TEMPLATES, draftIvr, type IvrMenu } from '@/utils/ivr';
import { VOICE_AI, validVoice } from '@/store/useNumbersStore';

const STORAGE_KEY = 'qhub_ivr_v2';

function seed(): IvrMenu[] {
  const main = draftIvr(IVR_TEMPLATES[0], { dialect: 'white', voice: 'v_bilal' });
  const at = new Date(Date.now() - 20 * 86_400_000).toISOString();
  return [{ ...main, id: 'ivr_main', createdAt: at, updatedAt: at }];
}

function load(): IvrMenu[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as IvrMenu[];
      return saved.map((m) => {
        const dialect = VOICE_AI.dialects.includes(m.dialect) ? m.dialect : VOICE_AI.dialects[0];
        return { ...m, dialect, voice: validVoice(dialect, m.voice) };
      });
    }
  } catch {
    /* seed */
  }
  return seed();
}

interface IvrState {
  menus: IvrMenu[];
  upsert: (m: IvrMenu) => void;
  remove: (id: string) => void;
  setActive: (id: string, active: boolean) => void;
}

const persist = (menus: IvrMenu[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(menus));
  } catch {
    /* ignore */
  }
};

export const useIvrStore = create<IvrState>((set) => ({
  menus: load(),
  upsert: (m) =>
    set((s) => {
      const next = { ...m, updatedAt: new Date().toISOString() };
      const menus = s.menus.some((x) => x.id === m.id) ? s.menus.map((x) => (x.id === m.id ? next : x)) : [...s.menus, next];
      persist(menus);
      return { menus };
    }),
  remove: (id) =>
    set((s) => {
      const menus = s.menus.filter((x) => x.id !== id);
      persist(menus);
      return { menus };
    }),
  setActive: (id, active) =>
    set((s) => {
      const menus = s.menus.map((x) => (x.id === id ? { ...x, active } : x));
      persist(menus);
      return { menus };
    }),
}));
