import { useMemo } from 'react';
import { Input, Select, Textarea } from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { useAiAgentsStore } from '@/store/useAiAgentsStore';
import { TARGET_LABEL, type IvrSubmenu, type IvrTarget, type IvrTargetKind } from '@/utils/ivr';
import { voiceAvailability } from '@/components/numbers/voice';

/** Reads a target the way people say it: «قسم المبيعات», «الموظف الذكي سارة»… */
export function useTargetName(submenus: IvrSubmenu[] = []): (t: IvrTarget) => string {
  const departments = useDataStore((s) => s.departments);
  const agents = useDataStore((s) => s.agents);
  const aiAgents = useAiAgentsStore((s) => s.agents);
  return (t) => {
    switch (t.kind) {
      case 'department':
        return `قسم ${departments.find((d) => d.id === t.id)?.name ?? '—'}`;
      case 'agent':
        return agents.find((a) => a.id === t.id)?.name ?? 'موظف';
      case 'ai_agent':
        return `الموظف الذكي ${aiAgents.find((a) => a.id === t.id)?.name ?? ''}`.trim();
      case 'submenu':
        return `قائمة «${submenus.find((s) => s.id === t.id)?.name ?? '—'}»`;
      case 'external':
        return t.phone || 'رقم خارجي';
      default:
        return TARGET_LABEL[t.kind];
    }
  };
}

/** Choose where a key (or the fallback) sends the caller. */
export function TargetPicker({
  value,
  kinds,
  submenus = [],
  disabled,
  onChange,
}: {
  value: IvrTarget;
  kinds: IvrTargetKind[];
  submenus?: IvrSubmenu[];
  disabled?: boolean;
  onChange: (t: IvrTarget) => void;
}): JSX.Element {
  const departments = useDataStore((s) => s.departments);
  const allAgents = useDataStore((s) => s.agents);
  const agents = useMemo(() => allAgents.filter((a) => !a.isAi), [allAgents]);
  const aiAgents = useAiAgentsStore((s) => s.agents);
  const voiceOff = voiceAvailability() !== 'available';
  const setKind = (kind: IvrTargetKind): void => {
    const first: Partial<Record<IvrTargetKind, string | undefined>> = {
      department: departments[0]?.id,
      agent: agents[0]?.id,
      ai_agent: aiAgents.find((a) => a.active)?.id ?? aiAgents[0]?.id,
      submenu: submenus[0]?.id,
    };
    onChange({ kind, id: first[kind], phone: kind === 'external' ? value.phone ?? '' : undefined, text: kind === 'message' ? value.text ?? '' : undefined });
  };
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <Select aria-label="الوجهة" value={value.kind} disabled={disabled} onChange={(e) => setKind(e.target.value as IvrTargetKind)}>
        {kinds.map((k) => (
          <option key={k} value={k} disabled={((k === 'ai_voice' || k === 'ai_agent') && voiceOff) || (k === 'submenu' && submenus.length === 0) || (k === 'ai_agent' && aiAgents.length === 0)}>
            {TARGET_LABEL[k]}
            {k === 'submenu' && submenus.length === 0 ? ' (أضف قائمة فرعية)' : ''}
          </option>
        ))}
      </Select>
      {value.kind === 'department' && (
        <Select aria-label="القسم" value={value.id ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, id: e.target.value })}>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      )}
      {value.kind === 'agent' && (
        <Select aria-label="الموظف" value={value.id ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, id: e.target.value })}>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      )}
      {value.kind === 'ai_agent' && (
        <Select aria-label="الموظف الذكي" value={value.id ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, id: e.target.value })}>
          {aiAgents.map((a) => <option key={a.id} value={a.id}>{a.name} — {a.title}{a.active ? '' : ' (متوقف)'}</option>)}
        </Select>
      )}
      {value.kind === 'submenu' && (
        <Select aria-label="القائمة الفرعية" value={value.id ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, id: e.target.value })}>
          {submenus.map((s) => <option key={s.id} value={s.id}>{s.name || 'بدون اسم'}</option>)}
        </Select>
      )}
      {value.kind === 'external' && (
        <Input aria-label="الرقم الخارجي" dir="ltr" placeholder="+9689xxxxxxx" value={value.phone ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, phone: e.target.value })} />
      )}
      {value.kind === 'ai_voice' && <p className="text-[12px] text-muted-light dark:text-muted-dark self-center">يرد وفق إعدادات تبويب «المساعد الصوتي».</p>}
      {value.kind === 'voicemail' && <p className="text-[12px] text-muted-light dark:text-muted-dark self-center">بإعدادات «البريد الصوتي» في الأسفل.</p>}
      {value.kind === 'repeat' && <p className="text-[12px] text-muted-light dark:text-muted-dark self-center">يسمع المتصل الخيارات مرة أخرى.</p>}
      {value.kind === 'message' && (
        <div className="sm:col-span-2">
          <Textarea aria-label="نص الرسالة" rows={2} maxLength={500} placeholder="مثال: عنواننا… شكرًا لاتصالك." value={value.text ?? ''} disabled={disabled} onChange={(e) => onChange({ ...value, text: e.target.value })} />
        </div>
      )}
    </div>
  );
}
