export type ConversationStatus = 'open' | 'in_progress' | 'closed' | 'new';
export type ContactType = 'visitor' | 'lead' | 'customer' | 'returning' | 'vip' | 'company';

export type ContactActivityAction = 'created' | 'edited' | 'activated' | 'deactivated' | 'type_changed';

export interface ContactActivityLogEntry {
  id: string;
  action: ContactActivityAction;
  details?: string;
  by: string;
  timestamp: string;
}
export type AgentRole = 'manager' | 'agent';

export type PermissionKey =
  // Conversations
  /** العرض وبدء محادثة جديدة والرد وإضافة ملاحظة وتغيير الحالة — صلاحية واحدة */
  | 'conversations.view'
  | 'conversations.assign_department'
  | 'conversations.assign_agent'
  | 'conversations.export'
  // Overview
  | 'overview.view'
  | 'overview.export'
  // Contacts
  | 'contacts.view'
  | 'contacts.create'
  | 'contacts.edit'
  | 'contacts.delete'
  | 'contacts.export'
  | 'contacts.import'
  // Channels
  | 'channels.view'
  | 'channels.connect'
  | 'channels.configure'
  | 'channels.delete'
  // Templates & Replies
  | 'templates.view'
  | 'templates.create'
  | 'templates.edit'
  | 'templates.delete'
  // Chat templates («قوالب المحادثة», Q Store)
  | 'chat_templates.view'
  | 'chat_templates.manage'
  | 'chat_templates.activate'
  | 'chat_templates.delete'
  // Campaigns
  | 'campaigns.view'
  | 'campaigns.create'
  | 'campaigns.send'
  // Reports
  | 'reports.view'
  | 'reports.export'
  // Team & Departments
  | 'team.view'
  | 'team.invite'
  | 'team.edit_member'
  | 'team.remove_member'
  | 'team.manage_roles'
  | 'departments.view'
  | 'departments.manage'
  // AI & Knowledge Base
  | 'ai.view'
  | 'ai.configure'
  /** «أسئلة تحتاج إجابة»: يرى أسئلة الحسابات المسنَد عليها، ويجيب عنها، ويغيّر مدة الانتظار، ويصله إشعارها. */
  | 'ai.questions'
  | 'knowledge_base.view'
  | 'knowledge_base.manage'
  // Tags
  | 'tags.view'
  | 'tags.manage'
  // Feedback & Ratings
  | 'feedback.view'
  | 'feedback.manage'
  // Notifications
  | 'notifications.view'
  | 'notifications.manage'
  // Billing & Settings
  | 'billing.view'
  | 'billing.manage'
  | 'settings.view'
  | 'settings.edit'
  // Developers (OTP API)
  | 'developers.view'
  | 'developers.keys'
  | 'developers.configure'
  | 'developers.logs'
  // External data integrations
  | 'integrations.view'
  | 'integrations.manage'
  | 'integrations.search'
  // Qhub Numbers — buy numbers, call and text
  | 'numbers.view'
  | 'numbers.manage'
  | 'numbers.use'
  | 'numbers.internal';

export interface Role {
  id: string;
  name: string;
  description: string;
  color: string;
  /** Built-in roles cannot be deleted */
  isSystem: boolean;
  permissions: PermissionKey[];
}
export type AgentStatus = 'online' | 'busy' | 'offline';
export type MessageDirection = 'in' | 'out';
export type MessageType = 'text' | 'image' | 'document' | 'voice' | 'note';
export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'completed' | 'failed';
export interface TemplateCategoryItem {
  id: string;
  name: string;
  color: string;
}
export type ChannelType =
  // Communication
  | 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'tiktok' | 'widget'
  // Email providers
  | 'email' | 'gmail' | 'outlook' | 'yahoo' | 'smtp'
  // E-commerce
  | 'salla' | 'zid' | 'shopify' | 'woocommerce';
export type ChannelCategory = 'communication' | 'email' | 'ecommerce';
export type ChannelStatus = 'connected' | 'disconnected' | 'pending';

export interface Channel {
  id: string;
  type: ChannelType;
  name: string;            // مثلاً "المبيعات الرئيسي"
  identifier: string;      // رقم الواتساب أو username للمنصة
  status: ChannelStatus;
  departmentId: string | null;
  unreadCount: number;
  createdAt: string;
  color?: string;          // for badge / icon background
  /** Connection secrets (API keys, tokens). Demo-only — stored as-is. */
  credentials?: Record<string, string>;
  /** Per-account widget settings (only for type === 'widget') */
  widgetConfig?: WidgetConfig;
  /** Per-account rating settings. Absent means "inherit the account-wide defaults". */
  ratingConfig?: RatingConfig;
  /**
   * Demo only: this WhatsApp number's Meta account has no valid payment method,
   * so a campaign sent from it fails with Meta error 131042. In production that
   * comes back from Meta at send time, not from stored data.
   */
  demoMetaPaymentMissing?: boolean;
  /** Stopped by a downgrade to a plan with fewer channels; restored on upgrade. */
  planSuspended?: boolean;
  /** WhatsApp linked by Coexistence (Business app + API together). `history`: past chats were imported when it was linked. */
  coexistence?: { history: boolean };
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  color: string;           // for badge
  channels: string[];      // channel IDs
  agents: string[];        // agent IDs
  createdAt: string;
  /** Keywords that auto-route incoming conversations here (case-insensitive) */
  routingKeywords?: string[];
}

export type InvitationStatus = 'active' | 'pending' | 'suspended';

export interface WorkingHours {
  enabled: boolean;
  /** 24h format "HH:mm" */
  start: string;
  end: string;
  /** Days the agent works — 0=Sunday … 6=Saturday */
  days: number[];
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  /** Optional — staff can be invited without one */
  phone?: string;
  /** Legacy role kept for backwards compatibility — derived from roleId */
  role: AgentRole;
  /** New: references roles[].id — drives permissions */
  roleId: string;
  /** Account status: active = working, pending = invited but not yet accepted, suspended = blocked */
  invitationStatus: InvitationStatus;
  /** When invitation was sent (for pending agents) */
  invitedAt?: string;
  status: AgentStatus;
  avatar?: string;
  active: boolean;
  lastActive: string;
  channels: string[];      // channels this agent can access
  departments: string[];   // departments this agent belongs to
  /** Max simultaneous open conversations this agent can handle. 0 = unlimited */
  maxConcurrent?: number;
  /** Suspended by a downgrade to a plan with fewer seats; restored on upgrade. */
  planSuspended?: boolean;
  /** Agent's preferred timezone (e.g., 'Asia/Muscat') */
  timezone?: string;
  /** Working hours — used for routing + status display */
  workingHours?: WorkingHours;
  /** Hide customer phone numbers from this agent */
  hidePhoneNumbers?: boolean;
  /** An AI staff member («الموظفون الأذكياء»); its settings live in useAiAgentsStore. */
  isAi?: boolean;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  /**
   * Handle on channels that identify people by name rather than number
   * (Instagram, Telegram, Messenger, X). Absent on phone-based channels.
   */
  username?: string;
  type: ContactType;
  notes?: string;
  tags: string[];
  blocked: boolean;
  active?: boolean;
  conversationCount: number;
  lastContact: string;
  createdAt: string;
  channels?: ChannelType[]; // which channels this contact uses
  activityLog?: ContactActivityLogEntry[];
  deactivationReason?: string;
}

export type MessageSender = 'agent' | 'ai';

export interface Message {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  type: MessageType;
  content: string;
  mediaUrl?: string;
  timestamp: string;
  read: boolean;
  delivered: boolean;
  /** Who sent outgoing message — only meaningful when direction === 'out' */
  sender?: MessageSender;
  /** ISO timestamp of last edit — undefined when message was never edited */
  editedAt?: string;
  /** AI transcription of a voice message */
  transcription?: string;
  /** true while transcription is in progress */
  transcribing?: boolean;
  /** Voice message recorded as an internal note */
  isInternalNote?: boolean;
  /**
   * The rating-request message sent on close. Its text (with the link) goes to
   * the customer; the inbox shows staff an event card instead, so an agent
   * never holds a clickable link that would let them rate their own chat.
   */
  ratingToken?: string;
  /** Sent by a chat template (see «قوالب المحادثة»): its name, and the choices offered to the customer. */
  chatTemplate?: { name: string; options?: string[]; image?: string };
}

export interface Conversation {
  id: string;
  contactId: string;
  assignedTo: string | null;
  status: ConversationStatus;
  channelId: string;            // which channel this conv came in on
  departmentId: string | null;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  messages: Message[];
  notes: string[];
  activityLog: ActivityEvent[];
  sessionCount: number;
  /** Recorded open/close boundaries. Absent for history that predates session tracking. */
  sessionEvents?: SessionEvent[];
  /** True when the AI assistant currently owns this conversation */
  aiActive?: boolean;
  /** True when conversation was handed off from AI to a human agent */
  aiHandedOff?: boolean;
  /**
   * When the AI handed the conversation to a human. The first-reply target
   * counts from here, not from the customer's first message: the agent is not
   * answerable for the time the AI was handling it.
   */
  handedOffAt?: string;
}

export interface ActivityEvent {
  id: string;
  type: 'assign' | 'status' | 'tag' | 'note';
  description: string;
  by: string;
  timestamp: string;
}

export interface SessionEvent {
  type: 'opened' | 'closed';
  timestamp: string;
  /** agent id, or 'contact' when the customer's own message reopened it */
  by: string;
}

export interface ConversationSession {
  /** 1-based position in the thread */
  index: number;
  startedAt: string;
  /** null while the session is still open */
  endedAt: string | null;
  messageCount: number;
  firstMessageId: string;
  /** true when the boundary was guessed from a message gap rather than recorded */
  inferred: boolean;
}

export interface Template {
  id: string;
  name: string;
  /** Category id — references TemplateCategoryItem.id. Defaults match legacy TemplateCategory keys. */
  category: string;
  body: string;
  usageCount: number;
  createdAt: string;
}

export type CampaignChannelType = 'whatsapp' | 'email';

export interface Campaign {
  id: string;
  name: string;
  message: string;
  targetCount: number;
  sentCount: number;
  openRate: number;
  status: CampaignStatus;
  scheduledAt: string | null;
  createdAt: string;
  channelType?: CampaignChannelType;
  /** ID of the WhatsApp/Email channel used to send this campaign */
  senderChannelId?: string;
  attachmentName?: string;
  /** The template the campaign sends, when it was built from one. */
  templateId?: string;
  /** Why a failed campaign was not sent. */
  failureReason?: string;
}

/** Where Meta's review of a WhatsApp template stands. Meta sets it; the client never does. */
export type WhatsAppTemplateStatus = 'pending' | 'approved' | 'rejected' | 'paused' | 'disabled' | 'appealed';

/** Meta's template categories that a campaign can use. */
export type WhatsAppTemplateCategory = 'marketing' | 'utility';

export type TemplateLanguage = 'ar' | 'en';

/**
 * What a WhatsApp template button does when the customer taps it. Only a quick
 * reply comes back to us: it lands in the inbox as the customer's message and
 * opens a conversation, so it counts toward the plan's conversations. The other
 * three act on the customer's phone and never reach the system.
 */
export type TemplateButtonType = 'quick_reply' | 'url' | 'phone' | 'copy_code';

export interface TemplateButton {
  type: TemplateButtonType;
  /** The label on the button. */
  text: string;
  /** url: the page it opens. */
  url?: string;
  /** phone: the number it dials, with its country code (+968…). */
  phone?: string;
  /** copy_code: the code it copies. */
  code?: string;
}

/**
 * A reusable campaign message. WhatsApp templates go through Meta's review on the
 * client's WhatsApp account and carry its status; Gmail templates don't, and are
 * usable as soon as they are saved.
 */
export interface CampaignTemplate {
  id: string;
  channel: CampaignChannelType;
  /** WhatsApp: Meta's name — lowercase English letters, digits and _. Gmail: free text. */
  name: string;
  message: string;
  /** WhatsApp only */
  language?: TemplateLanguage;
  /** WhatsApp only */
  category?: WhatsAppTemplateCategory;
  /** WhatsApp only */
  status?: WhatsAppTemplateStatus;
  /** WhatsApp only */
  buttons?: TemplateButton[];
  usageCount: number;
  createdAt: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  type: 'message' | 'conversation' | 'campaign' | 'system';
  /** Where clicking it goes, when that is more specific than its type. */
  link?: string;
  /**
   * Who sees it. Absent = everyone. A permission limits it to roles that hold it;
   * a channel further limits it to staff assigned to that channel.
   */
  audience?: { permission: PermissionKey; channelId?: string };
}

export interface Integration {
  id: string;
  type: 'messenger' | 'instagram' | 'telegram' | 'tiktok' | 'zapier' | 'slack' | 'webhook';
  name: string;
  description: string;
  connected: boolean;
  accountName?: string;
  lastSync?: string;
}

export interface AppSettings {
  // General
  siteName: string;
  siteUrl: string;
  // WhatsApp business config
  whatsappPhoneNumberId: string;
  whatsappAccessToken: string;
  whatsappVerifyToken: string;
  businessHoursEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  // Notifications
  notifyNewConversation: boolean;
  notifyNewMessage: boolean;
  notifyCampaigns: boolean;
  notifyBrowser: boolean;
  notifySound: boolean;
  // Appearance
  theme: 'light' | 'dark';
  // Language & region
  language: 'ar' | 'en';
  timezone: string;
  dateFormat: string;
}

/**
 * Post-conversation rating survey settings. Held per linked account on
 * `Channel.ratingConfig`; the defaults in the settings store apply to any
 * account that has not been given its own.
 */
export interface RatingConfig {
  enabled: boolean;
  message: string;
  expireDays: number;
  askAgentRating: boolean;
}

export interface WidgetConfig {
  primaryColor: string;
  position: 'bottom-right' | 'bottom-left';
  welcomeMessage: string;
  teamName: string;
  responseTime: string;
  showAvatar: boolean;
  collectEmail: boolean;
  enabled: boolean;
  bubbleIcon: 'chat' | 'message' | 'help';
  showBusinessHours: boolean;
  allowAttachments: boolean;
  allowVoice: boolean;
  soundNotification: boolean;
}

// =====================================================================
// ADMIN (SaaS) layer types
// =====================================================================

export interface Country {
  code: string;
  name: string;
  nameAr: string;
  flag: string;
  currency: string;
  symbol: string;
  /** USD → local rate, for fast display only */
  usdRate: number;
}

export type PlanTier = 'starter' | 'pro' | 'business' | 'enterprise';

/** Default free Qhub-assistant tokens per tier, used when a plan has no value set. */
export const DEFAULT_FREE_TOKENS: Record<PlanTier, number> = { starter: 1000, pro: 2000, business: 3000, enterprise: 4000 };

/**
 * Free Qhub-assistant tokens a subscriber gets with the plan for one billing period: the monthly
 * amount each month on a monthly subscription, the yearly amount once a year on a yearly one.
 * They expire at the end of that period and never roll over.
 */
export function planFreeTokens(
  p: Pick<Plan, 'tier' | 'freeTokens' | 'freeTokensMonthly' | 'freeTokensYearly'>,
  cycle: 'monthly' | 'yearly' = 'monthly',
): number {
  const monthly = p.freeTokensMonthly ?? p.freeTokens ?? DEFAULT_FREE_TOKENS[p.tier] ?? 0;
  return cycle === 'yearly' ? p.freeTokensYearly ?? monthly * 12 : monthly;
}

export interface Plan {
  id: string;
  tier: PlanTier;
  name: string;
  nameAr: string;
  tagline: string;
  /** features in Arabic */
  features: string[];
  limits: {
    agents: number; // -1 = unlimited
    channels: number;
    conversations: number;
    contacts: number;
    /**
     * رسائل التحقق (OTP) التي تُرسلها خدمة المطوّرين شهرياً.
     * `-1` بلا حد، و`0` يعني أن الباقة لا تتضمّن الخدمة أصلاً — فالصفر هنا
     * قيمة ذات معنى لا حدٌّ فارغ.
     */
    otpMessages: number;
    /** AI staff members («الموظفون الأذكياء») the plan allows, set by the admin. `-1` = unlimited. */
    aiAgents?: number;
  };
  /** Legacy single monthly value; read through `planFreeTokens`. */
  freeTokens?: number;
  /** Free Qhub-assistant tokens per month on a monthly subscription (set by the admin). */
  freeTokensMonthly?: number;
  /** Free Qhub-assistant tokens per year on a yearly subscription (set by the admin). */
  freeTokensYearly?: number;
  /** keyed by country code; price in local currency (monthly) */
  pricesPerCountry: Record<string, { monthly: number; yearly: number }>;
  popular?: boolean;
  active: boolean;
  createdAt: string;
}

export type ClientStatus = 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';

export interface Client {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  industry: string;
  status: ClientStatus;
  planId: string | null;
  subscriptionId: string | null;
  trialEndsAt?: string;
  agentCount: number;
  channelCount: number;
  conversationCount: number;
  /** Monthly recurring revenue, in their local currency */
  mrr: number;
  currency: string;
  /** subdomain or full URL of their dashboard */
  dashboardUrl: string;
  logo?: string;
  joinedAt: string;
  lastActiveAt: string;
}

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled';

export interface Subscription {
  id: string;
  clientId: string;
  planId: string;
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: string;
  startedAt: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAt?: string;
  /** A downgrade agreed now but applied on effectiveAt. Cleared when it applies or is cancelled. */
  scheduledChange?: {
    planId: string;
    billingCycle: 'monthly' | 'yearly';
    effectiveAt: string;
    /**
     * What stays running on the lower plan when it is over that plan's limits —
     * chosen by the client, editable until effectiveAt. Everything else is
     * suspended (not deleted) on that day. Absent: nothing was over the limit.
     */
    keepAgentIds?: string[];
    keepChannelIds?: string[];
    /** Set once the three-days-before reminder has gone out. */
    remindedAt?: string;
  };
  /** A retention discount the client took instead of downgrading. */
  discount?: {
    percent: number;
    /** Billing periods it covers, from the next invoice. */
    periods: number;
    acceptedAt: string;
  };
  paymentMethod?: {
    brand: 'visa' | 'mastercard';
    last4: string;
    expMonth: number;
    expYear: number;
  };
}

export type InvoiceStatus = 'paid' | 'failed' | 'pending' | 'refunded' | 'overdue' | 'cancelled' | 'draft' | 'scheduled';

export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  subscriptionId?: string;
  amount: number;
  tax: number;
  total: number;
  currency: string;
  status: InvoiceStatus;
  dueDate: string;
  paidAt?: string;
  items: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
  notes?: string;
  createdAt: string;
}

export type TransactionStatus = 'succeeded' | 'failed' | 'pending' | 'refunded';

export interface Transaction {
  id: string;
  invoiceId?: string;
  clientId: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  method: 'visa' | 'mastercard';
  last4: string;
  paymobOrderId: string;
  paymobTransactionId: string;
  failureReason?: string;
  createdAt: string;
}

export interface PaymobConfig {
  enabled: boolean;
  testMode: boolean;
  apiKey: string;
  publicKey: string;
  hmacSecret: string;
  iframeId: string;
  integrationCardId: string;
  webhookUrl: string;
  /** Per-country integration IDs (Paymob differs per region) */
  integrationsByCountry: Record<string, string>;
}

/**
 * Lifecycle of an enterprise/plan enquiry. `approved` means sales settled on a
 * package and the ball is now in the customer's court to pay; `converted` means the
 * payment landed and it became a real subscription. `rejected` is a decision we made,
 * `cancelled` one the requester made.
 */
export type PlanRequestStatus = 'new' | 'contacted' | 'approved' | 'converted' | 'rejected' | 'cancelled';

export interface PlanRequest {
  id: string;
  /** Who submitted it — scopes the client portal's own list. */
  clientId: string;
  /** The plan the enquiry came from. */
  planId: string;
  name: string;
  company: string;
  email: string;
  /** Full international number, dial code included. */
  phone: string;
  /** ISO-3166 alpha-2 of the dial code, for the badge next to the number. */
  countryCode: string;
  /**
   * The ceilings the customer actually needs. Enterprise is not one plan but a set
   * of packages, so these are what sales matches a package against — the plan's own
   * limits say "unlimited" and settle nothing. Null on requests for a fixed-limit plan.
   */
  requestedAgents: number | null;
  requestedChannels: number | null;
  message: string;
  status: PlanRequestStatus;
  createdAt: string;
}

export type AdminRole = 'super_admin' | 'admin' | 'support' | 'finance';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  lastActive: string;
  createdAt: string;
}

// ============================================================
// المطوّرون — خدمة رسائل التحقق (OTP) المُدارة
// ============================================================

/** ما يسمح به المفتاح. */
export type ApiScope = 'otp.send' | 'otp.verify' | 'otp.read';

/**
 * مفتاح API للعميل.
 *
 * لا يُخزَّن المفتاح نفسه أبداً: تُحفَظ بادئته وآخر ثلاثة أحرف منه فقط،
 * ليعرف العميل أي مفتاح هذا دون أن يُستخرج من المخزن.
 * مفاتيح `test` مجانية ولا تُحتسب على حصة الباقة.
 */
export interface ApiKey {
  id: string;
  name: string;
  env: 'live' | 'test';
  /** `qh_live_` أو `qh_test_` */
  prefix: string;
  /** آخر ثلاثة أحرف من السر، للتمييز في الجدول. */
  last3: string;
  scopes: ApiScope[];
  createdAt: string;
  lastUsedAt?: string;
  /** غير فارغ يعني أن المفتاح مُلغى ولم يُحذف، فيبقى في السجل. */
  revokedAt?: string;
}

export type OtpRequestStatus = 'sent' | 'delivered' | 'verified' | 'failed' | 'expired';

/**
 * طلب تحقق واحد في السجل.
 *
 * الكود نفسه لا يُخزَّن ولا يُعرَض في أي مكان، ورقم المستخدم النهائي مُقنَّع
 * (`+9689****567`) لأنه عميل العميل لا عميلنا.
 */
export interface OtpRequest {
  id: string;
  /** الرقم مُقنَّعاً، كما يُعرَض: `+9689****567`. */
  phoneMasked: string;
  /** ISO-3166 alpha-2 لبلد الرقم. */
  countryCode: string;
  keyId: string;
  env: 'live' | 'test';
  status: OtpRequestStatus;
  /** محاولات التحقق التي جرت على هذا الطلب. */
  attempts: number;
  createdAt: string;
  verifiedAt?: string;
  /** رمز خطأ Meta كما يعود منها، مثل 131026. */
  errorCode?: number;
  errorMessage?: string;
}

/** إعدادات الخدمة: من أي رقم تُرسَل، وكيف يُولَّد الكود ويُتحقَّق منه. */
export interface OtpSettings {
  /** معرّف قناة الواتساب التي تُرسل منها الأكواد — رقم العميل نفسه. */
  senderChannelId: string | null;
  codeLength: number;
  codeType: 'numeric' | 'alphanumeric';
  /** عمر الكود بالثواني. */
  ttlSeconds: number;
  maxAttempts: number;
  /** أقل فاصل بين طلبين للرقم نفسه، بالثواني. */
  cooldownSeconds: number;
  /** حالة قالب Meta: الإرسال الحقيقي ينتظر موافقتها، والمفتاح التجريبي لا. */
  templateStatus: 'none' | 'pending' | 'approved' | 'rejected';
  /** اسم القالب على حساب واتساب العميل — ثابت ينشئه Qhub، ولا يُدخله العميل. */
  templateName: string;
  /** متى أُرسل القالب لـ Meta للمراجعة. */
  templateSubmittedAt?: string;
  /** متى اعتمدته Meta. */
  templateApprovedAt?: string;
  /** سبب الرفض كما تُرسله Meta. */
  templateRejectReason?: string;
}

/** ويبهوك يُبلِّغ تطبيق العميل بنتيجة كل طلب. */
export interface OtpWebhook {
  url: string;
  /** سر التوقيع — يُولَّد عندنا ويُستخدم في ترويسة `X-Qhub-Signature`. */
  secret: string;
  events: OtpRequestStatus[];
  enabled: boolean;
}
