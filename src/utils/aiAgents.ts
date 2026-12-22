/**
 * «الموظفون الأذكياء» (Multi Agent): AI staff members that work like the human team. Each one has
 * a role (the same roles and permissions as people), departments and channels, instructions and
 * knowledge, and the actions its role allows. Their number is capped per plan by the admin.
 */
import type { PermissionKey, Plan } from '@/types';

export type AiTone = 'short' | 'friendly' | 'formal' | 'luxury';
export type AiDialect = 'msa' | 'gulf' | 'egyptian' | 'levantine';
export type AiActionKey =
  | 'reply'
  | 'close'
  | 'note'
  | 'assign_department'
  | 'assign_agent'
  | 'tags'
  | 'contacts_create'
  | 'contacts_edit'
  | 'saved_replies'
  | 'knowledge'
  | 'data_search';

export interface AiAction {
  key: AiActionKey;
  label: string;
  hint: string;
  /** The role must hold this permission for the agent to use the action. */
  perm: PermissionKey;
  /** Always on: an agent that cannot reply is not an agent. */
  locked?: boolean;
}

export const AI_ACTIONS: AiAction[] = [
  { key: 'reply', label: 'الرد على العملاء', hint: 'يرد في المحادثات المسندة إليه', perm: 'conversations.view', locked: true },
  { key: 'close', label: 'إغلاق المحادثة وتغيير حالتها', hint: 'يغلق المحادثة بعد حل الطلب', perm: 'conversations.view' },
  { key: 'note', label: 'إضافة ملاحظة داخلية', hint: 'يكتب ملخصًا للفريق داخل المحادثة', perm: 'conversations.view' },
  { key: 'assign_department', label: 'التحويل إلى قسم', hint: 'ينقل المحادثة لقسم آخر', perm: 'conversations.assign_department' },
  { key: 'assign_agent', label: 'التحويل إلى موظف', hint: 'يسلّم المحادثة لموظف بشري أو موظف ذكي آخر مع ملخص', perm: 'conversations.assign_agent' },
  { key: 'tags', label: 'إضافة الوسوم', hint: 'يضع وسومًا على المحادثة حسب موضوعها', perm: 'tags.view' },
  { key: 'contacts_create', label: 'إنشاء جهة اتصال', hint: 'يحفظ العميل الجديد في جهات الاتصال', perm: 'contacts.create' },
  { key: 'contacts_edit', label: 'تعديل بيانات جهة الاتصال', hint: 'يحدّث الاسم والبريد والمدينة من المحادثة', perm: 'contacts.edit' },
  { key: 'saved_replies', label: 'استخدام الردود المحفوظة والقوالب', hint: 'يرسل الردود المعتمدة كما هي', perm: 'templates.view' },
  { key: 'knowledge', label: 'الإجابة من قاعدة المعرفة', hint: 'يجيب من المقالات المختارة فقط', perm: 'knowledge_base.view' },
  { key: 'data_search', label: 'البحث في مصادر البيانات', hint: 'يستعلم عن الطلبات والحجوزات والعملاء من الأنظمة المربوطة', perm: 'integrations.search' },
];

export const TONE_LABEL: Record<AiTone, string> = { short: 'مختصر ومباشر', friendly: 'ودود', formal: 'رسمي', luxury: 'فاخر وراقٍ' };
export const DIALECT_LABEL: Record<AiDialect, string> = { msa: 'فصحى مبسّطة', gulf: 'خليجية', egyptian: 'مصرية', levantine: 'شامية' };

/** Who gets the conversation when the agent hands it over. */
export type HandoffTarget = 'department' | (string & {});

export interface AiAgentConfig {
  id: string;
  name: string;
  /** Job title shown under the name, e.g. «مسؤول المبيعات». */
  title: string;
  color: string;
  roleId: string;
  departments: string[];
  channels: string[];
  active: boolean;
  instructions: string;
  tone: AiTone;
  dialect: AiDialect;
  useKnowledgeBase: boolean;
  sources: string[];
  actions: AiActionKey[];
  handoff: {
    onRequest: boolean;
    onUnhappy: boolean;
    /** Hand over after this many questions it could not answer (0 = never). */
    afterUnknown: number;
    /** `department` = a person in the conversation's department, or a staff member's id (human or AI). */
    target: HandoffTarget;
    /** Pass the conversation to another AI agent when the request belongs to its specialty. */
    toOtherAi: boolean;
  };
  hours: 'always' | 'off_hours' | 'custom';
  hoursFrom: string;
  hoursTo: string;
  maxConcurrent: number;
  /** Replies per day before it stops and hands over (0 = no cap). */
  dailyCap: number;
  stats: { conversations: number; resolvedPct: number; handedOver: number; rating: number; replies: number };
  createdAt: string;
}

export const AI_COLORS = ['#7c3aed', '#0891b2', '#db2777', '#ea580c', '#16a34a', '#2563eb'];

/** The id the agent has in the team list (assignment, departments, reports). */
export const teamIdOf = (id: string): string => `ai_${id}`;

/**
 * The plan's AI agent seats, set by the admin per plan («الباقات»). Plans saved before the field
 * existed use the defaults. `-1` = unlimited.
 */
export const DEFAULT_AI_AGENT_LIMITS: Record<string, number> = { plan_starter: 2, plan_pro: 5, plan_business: 10, plan_enterprise: -1 };
export function aiAgentLimit(plan: Plan | undefined): number {
  if (!plan) return 0;
  return plan.limits.aiAgents ?? DEFAULT_AI_AGENT_LIMITS[plan.id] ?? 0;
}

export interface AiAgentTemplate {
  key: string;
  label: string;
  title: string;
  deptName: string;
  instructions: string;
  actions: AiActionKey[];
}

const BASE: AiActionKey[] = ['reply', 'close', 'note', 'assign_agent', 'assign_department', 'tags', 'knowledge'];

export const AI_AGENT_TEMPLATES: AiAgentTemplate[] = [
  {
    key: 'sales',
    label: 'موظف مبيعات',
    title: 'مسؤول المبيعات',
    deptName: 'المبيعات',
    instructions: 'أنت مسؤول المبيعات. رحّب بالعميل، واسأله عن احتياجه، واقترح المنتج أو الباقة الأنسب مع السعر من مصادر المعرفة فقط. اجمع الاسم ورقم الجوال قبل إرسال العرض. لا تعطِ خصمًا غير موجود. إذا طلب العميل عرض سعر لشركة أو كمية كبيرة، حوّله لموظف بشري.',
    actions: [...BASE, 'contacts_create', 'contacts_edit', 'saved_replies', 'data_search'],
  },
  {
    key: 'support',
    label: 'موظف دعم فني',
    title: 'الدعم الفني',
    deptName: 'خدمة العملاء',
    instructions: 'أنت موظف الدعم الفني. افهم المشكلة واسأل عن خطوات حدوثها، واقترح الحلول من قاعدة المعرفة خطوة بخطوة. تابع حالة الطلب من مصادر البيانات عند السؤال عنها. إذا لم تُحل المشكلة بعد محاولتين، اكتب ملخصًا كملاحظة وحوّل المحادثة لموظف.',
    actions: [...BASE, 'contacts_edit', 'data_search'],
  },
  {
    key: 'booking',
    label: 'موظف حجوزات',
    title: 'الحجوزات والمواعيد',
    deptName: 'خدمة العملاء',
    instructions: 'أنت موظف الحجوزات. اسأل العميل عن الخدمة واليوم والوقت المناسب، وتحقق من المواعيد المتاحة من مصادر البيانات، ثم أكّد الحجز بملخص واضح. اجمع الاسم ورقم الجوال. لإلغاء أو تعديل حجز، اطلب رقم الحجز أولًا.',
    actions: [...BASE, 'contacts_create', 'data_search', 'saved_replies'],
  },
  {
    key: 'complaints',
    label: 'موظف شكاوى',
    title: 'الشكاوى والاقتراحات',
    deptName: 'الإدارة',
    instructions: 'أنت موظف استقبال الشكاوى. اعتذر بلطف، واستمع للمشكلة كاملة، واجمع رقم الطلب والتفاصيل والتاريخ. لا تَعِد بتعويض أو استرداد. اكتب ملخصًا منظّمًا كملاحظة داخلية، وأضف وسم «شكوى»، ثم حوّل المحادثة للإدارة.',
    actions: [...BASE, 'contacts_edit'],
  },
];
