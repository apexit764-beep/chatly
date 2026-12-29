import type {
  Agent,
  Campaign,
  CampaignTemplate,
  Channel,
  Contact,
  Conversation,
  Department,
  Integration,
  Notification,
  Template,
  TemplateCategoryItem,
  WidgetConfig,
} from '@/types';

const nowMinus = (min: number): string =>
  new Date(Date.now() - min * 60 * 1000).toISOString();

/** N days expressed in minutes, for readable nowMinus() offsets. */
const day = (n: number): number => n * 24 * 60;

// ============================================================
// Departments
// ============================================================
export const departments: Department[] = [
  {
    id: 'd1',
    name: 'المبيعات',
    description: 'فريق بيع العقارات وتأجير السيارات',
    color: '#2563EB',
    channels: ['ch1', 'ch2'],
    agents: ['a2', 'a5'],
    createdAt: nowMinus(60 * 24 * 200),
  },
  {
    id: 'd2',
    name: 'خدمة العملاء',
    description: 'الرد على استفسارات العملاء والشكاوى',
    color: '#10B981',
    channels: ['ch1', 'ch3'],
    agents: ['a3'],
    createdAt: nowMinus(60 * 24 * 180),
  },
  {
    id: 'd3',
    name: 'المالية',
    description: 'الفواتير والمدفوعات والتحصيل',
    color: '#F59E0B',
    channels: ['ch4'],
    agents: ['a4'],
    createdAt: nowMinus(60 * 24 * 150),
  },
  {
    id: 'd4',
    name: 'الإدارة',
    description: 'القرارات والمتابعة العامة',
    color: '#EF4444',
    channels: ['ch1', 'ch2', 'ch3', 'ch4'],
    agents: ['a1'],
    createdAt: nowMinus(60 * 24 * 365),
  },
];

// ============================================================
// Channels (WhatsApp numbers + others)
// ============================================================
export const channels: Channel[] = [
  {
    id: 'ch1',
    type: 'whatsapp',
    coexistence: { history: true },
    name: 'الرقم الرئيسي',
    identifier: '+968 2400 0000',
    status: 'connected',
    departmentId: 'd1',
    unreadCount: 3,
    color: '#25D366',
    createdAt: nowMinus(60 * 24 * 365),
  },
  {
    id: 'ch2',
    type: 'whatsapp',
    coexistence: { history: false },
    name: 'المبيعات - عقارات',
    identifier: '+968 9999 1111',
    status: 'connected',
    departmentId: 'd1',
    unreadCount: 1,
    color: '#25D366',
    createdAt: nowMinus(60 * 24 * 180),
  },
  {
    id: 'ch3',
    type: 'whatsapp',
    name: 'خدمة العملاء',
    identifier: '+968 9999 2222',
    status: 'connected',
    departmentId: 'd2',
    unreadCount: 2,
    color: '#25D366',
    createdAt: nowMinus(60 * 24 * 90),
  },
  {
    id: 'ch4',
    type: 'whatsapp',
    name: 'الفواتير والدفع',
    identifier: '+968 9999 3333',
    status: 'connected',
    // Demo: Meta has no valid payment method for this number → campaigns fail with 131042.
    demoMetaPaymentMissing: true,
    departmentId: 'd3',
    unreadCount: 0,
    color: '#25D366',
    createdAt: nowMinus(60 * 24 * 60),
  },
  {
    id: 'ch5',
    type: 'messenger',
    name: 'Qhub - Facebook',
    identifier: 'qhub.page',
    status: 'connected',
    departmentId: 'd2',
    unreadCount: 1,
    color: '#0084FF',
    createdAt: nowMinus(60 * 24 * 30),
  },
  {
    id: 'ch6',
    type: 'instagram',
    name: 'qhub_official',
    identifier: '@qhub_official',
    status: 'connected',
    departmentId: 'd2',
    unreadCount: 2,
    color: '#E4405F',
    createdAt: nowMinus(60 * 24 * 25),
  },
  {
    id: 'ch7',
    type: 'widget',
    name: 'موقع Qhub - شات حي',
    identifier: 'qhub.com',
    status: 'connected',
    departmentId: 'd2',
    unreadCount: 0,
    color: '#2563EB',
    createdAt: nowMinus(60 * 24 * 15),
    widgetConfig: {
      primaryColor: '#2563EB',
      position: 'bottom-right',
      welcomeMessage: 'مرحباً 👋 كيف يمكننا مساعدتك اليوم؟',
      teamName: 'فريق Qhub',
      responseTime: 'نرد عادةً خلال دقائق',
      showAvatar: true,
      collectEmail: false,
      enabled: true,
      bubbleIcon: 'chat',
      showBusinessHours: true,
      allowAttachments: true,
      allowVoice: false,
      soundNotification: true,
    },
  },
  {
    id: 'ch8',
    type: 'telegram',
    name: 'Telegram Bot',
    identifier: '@QhubBot',
    status: 'disconnected',
    departmentId: null,
    unreadCount: 0,
    color: '#0088CC',
    createdAt: nowMinus(60 * 24 * 5),
  },
];

// ============================================================
// Agents
// ============================================================
export const agents: Agent[] = [
  {
    id: 'a1',
    name: 'سالم الرواحي',
    email: 'salim@qhub.com',
    role: 'manager',
    roleId: 'role_owner',
    invitationStatus: 'active',
    status: 'online',
    active: true,
    lastActive: nowMinus(2),
    channels: ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7'],
    departments: ['d4'],
  },
  {
    id: 'a2',
    name: 'فاطمة البلوشي',
    email: 'fatma@qhub.com',
    role: 'agent',
    roleId: 'role_support',
    invitationStatus: 'active',
    status: 'online',
    active: true,
    lastActive: nowMinus(5),
    channels: ['ch1', 'ch2'],
    departments: ['d1'],
  },
  {
    id: 'a3',
    name: 'محمد الحارثي',
    email: 'mohammed@qhub.com',
    role: 'agent',
    roleId: 'role_content',
    invitationStatus: 'active',
    status: 'busy',
    active: true,
    lastActive: nowMinus(1),
    channels: ['ch3', 'ch5', 'ch6', 'ch7'],
    departments: ['d2'],
  },
  {
    id: 'a4',
    name: 'نور العلوي',
    email: 'noor@qhub.com',
    role: 'agent',
    roleId: 'role_support',
    invitationStatus: 'active',
    status: 'offline',
    active: true,
    lastActive: nowMinus(180),
    channels: ['ch4'],
    departments: ['d3'],
  },
  {
    id: 'a5',
    name: 'خالد الكندي',
    email: 'khalid@qhub.com',
    role: 'agent',
    roleId: 'role_supervisor',
    invitationStatus: 'active',
    status: 'online',
    active: true,
    lastActive: nowMinus(8),
    channels: ['ch1', 'ch2'],
    departments: ['d1'],
  },
  {
    id: 'a6',
    name: 'أحمد المخيني',
    email: 'ahmed@qhub.com',
    role: 'agent',
    roleId: 'role_support',
    invitationStatus: 'pending',
    invitedAt: nowMinus(60 * 24 * 2),
    status: 'offline',
    active: false,
    lastActive: nowMinus(60 * 24 * 2),
    channels: [],
    departments: ['d1'],
  },
];

// ============================================================
// Contacts
// ============================================================
export const contacts: Contact[] = [
  { id: 'c1', name: 'أحمد الشعيلي', phone: '+96891234567', type: 'customer', notes: 'يبحث عن شقة في مسقط بإيجار شهري لا يتجاوز 350 ر.ع', tags: ['مسقط', 'شقة'], blocked: false, conversationCount: 8, lastContact: nowMinus(15), createdAt: nowMinus(60 * 24 * 30), channels: ['whatsapp'], activityLog: [
    { id: 'al1', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 30) },
    { id: 'al2', action: 'type_changed', details: 'زائر → عميل محتمل', by: 'a2', timestamp: nowMinus(60 * 24 * 25) },
    { id: 'al3', action: 'edited', details: 'تحديث رقم الجوال والملاحظات', by: 'a2', timestamp: nowMinus(60 * 24 * 20) },
    { id: 'al4', action: 'type_changed', details: 'عميل محتمل → عميل', by: 'a1', timestamp: nowMinus(60 * 24 * 10) },
    { id: 'al5', action: 'edited', details: 'إضافة تصنيف "شقة"', by: 'a2', timestamp: nowMinus(60 * 24 * 5) },
  ] },
  { id: 'c2', name: 'سارة المعمري', phone: '+96892345678', type: 'company', notes: 'تملك 3 شقق في الخوض، تريد عرضها للإيجار', tags: ['الخوض', 'مالك ذهبي'], blocked: false, conversationCount: 14, lastContact: nowMinus(20), createdAt: nowMinus(60 * 24 * 90), channels: ['whatsapp', 'messenger'], activityLog: [
    { id: 'al6', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 90) },
    { id: 'al7', action: 'edited', details: 'إضافة ملاحظات عن الشقق المتاحة', by: 'a1', timestamp: nowMinus(60 * 24 * 85) },
    { id: 'al8', action: 'type_changed', details: 'عميل → شركة', by: 'a1', timestamp: nowMinus(60 * 24 * 60) },
    { id: 'al9', action: 'edited', details: 'تحديث التصنيفات وإضافة "مالك ذهبي"', by: 'a3', timestamp: nowMinus(60 * 24 * 30) },
  ] },
  { id: 'c3', name: 'شركة الوفاء للتطوير', phone: '+96893456789', type: 'company', notes: 'شركة تطوير عقاري - مشاريع متعددة', tags: ['B2B', 'مطور'], blocked: false, conversationCount: 23, lastContact: nowMinus(120), createdAt: nowMinus(60 * 24 * 200), channels: ['whatsapp'], activityLog: [
    { id: 'al10', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 200) },
    { id: 'al11', action: 'edited', details: 'إضافة بيانات الشركة والسجل التجاري', by: 'a1', timestamp: nowMinus(60 * 24 * 195) },
    { id: 'al12', action: 'type_changed', details: 'عميل → شركة', by: 'a1', timestamp: nowMinus(60 * 24 * 195) },
    { id: 'al13', action: 'deactivated', details: 'توقف مؤقت بسبب تأخر الدفع', by: 'a3', timestamp: nowMinus(60 * 24 * 100) },
    { id: 'al14', action: 'activated', by: 'a1', timestamp: nowMinus(60 * 24 * 90) },
    { id: 'al15', action: 'edited', details: 'تحديث بيانات التواصل', by: 'a2', timestamp: nowMinus(60 * 24 * 15) },
  ] },
  { id: 'c4', name: 'عبدالله الهنائي', phone: '+96894567890', type: 'lead', tags: ['صلالة'], blocked: false, conversationCount: 3, lastContact: nowMinus(45), createdAt: nowMinus(60 * 24 * 7), channels: ['widget'], activityLog: [
    { id: 'al16', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 7) },
    { id: 'al17', action: 'type_changed', details: 'زائر → عميل محتمل', by: 'a2', timestamp: nowMinus(60 * 24 * 5) },
    { id: 'al18', action: 'edited', details: 'إضافة رقم الجوال', by: 'a2', timestamp: nowMinus(60 * 24 * 5) },
  ] },
  { id: 'c5', name: 'منى الزدجالية', phone: '+96895678901', type: 'vip', notes: 'عميلة VIP - استجابة فورية مطلوبة', tags: ['VIP', 'استجابة سريعة'], blocked: false, conversationCount: 31, lastContact: nowMinus(8), createdAt: nowMinus(60 * 24 * 365), channels: ['whatsapp', 'instagram'], activityLog: [
    { id: 'al19', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 365) },
    { id: 'al20', action: 'type_changed', details: 'عميل → VIP', by: 'a1', timestamp: nowMinus(60 * 24 * 300) },
    { id: 'al21', action: 'edited', details: 'تفعيل أولوية الاستجابة الفورية', by: 'a1', timestamp: nowMinus(60 * 24 * 300) },
    { id: 'al22', action: 'edited', details: 'ربط حساب انستقرام', by: 'a3', timestamp: nowMinus(60 * 24 * 200) },
    { id: 'al23', action: 'edited', details: 'تحديث الملاحظات والتصنيفات', by: 'a2', timestamp: nowMinus(60 * 24 * 50) },
  ] },
  { id: 'c6', name: 'يوسف البوسعيدي', phone: '+96896789012', type: 'customer', tags: ['نزوى'], blocked: false, conversationCount: 5, lastContact: nowMinus(5), createdAt: nowMinus(60 * 24 * 15), channels: ['whatsapp'], activityLog: [
    { id: 'al24', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 15) },
    { id: 'al25', action: 'type_changed', details: 'زائر → عميل', by: 'a5', timestamp: nowMinus(60 * 24 * 12) },
    { id: 'al26', action: 'edited', details: 'إضافة الاسم الكامل والتصنيف', by: 'a5', timestamp: nowMinus(60 * 24 * 12) },
  ] },
  { id: 'c7', name: 'هدى الفارسي', phone: '+96897890123', type: 'company', tags: ['صحار'], blocked: false, conversationCount: 9, lastContact: nowMinus(300), createdAt: nowMinus(60 * 24 * 120), channels: ['whatsapp', 'widget'], activityLog: [
    { id: 'al27', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 120) },
    { id: 'al28', action: 'edited', details: 'إضافة معلومات النشاط التجاري', by: 'a1', timestamp: nowMinus(60 * 24 * 115) },
    { id: 'al29', action: 'type_changed', details: 'عميل → شركة', by: 'a1', timestamp: nowMinus(60 * 24 * 100) },
    { id: 'al30', action: 'deactivated', details: 'طلب العميل إيقاف الرسائل مؤقتاً', by: 'a2', timestamp: nowMinus(60 * 24 * 50) },
    { id: 'al31', action: 'activated', by: 'a1', timestamp: nowMinus(60 * 24 * 30) },
    { id: 'al32', action: 'edited', details: 'ربط قناة الويدجت', by: 'a3', timestamp: nowMinus(60 * 24 * 20) },
  ] },
  { id: 'c8', name: 'بدر السيابي', phone: '+96898901234', username: '@badr.alsiyabi', type: 'lead', tags: ['سيارة', 'تويوتا'], blocked: false, conversationCount: 2, lastContact: nowMinus(35), createdAt: nowMinus(60 * 24 * 3), channels: ['instagram'], activityLog: [
    { id: 'al33', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 3) },
    { id: 'al34', action: 'edited', details: 'إضافة رقم الجوال وحساب انستقرام', by: 'a4', timestamp: nowMinus(60 * 24 * 2) },
    { id: 'al35', action: 'type_changed', details: 'زائر → عميل محتمل', by: 'a4', timestamp: nowMinus(60 * 24 * 2) },
  ] },
  { id: 'c9', name: 'ريم اللواتي', phone: '+96899012345', type: 'customer', tags: ['مسقط', 'فيلا'], blocked: false, conversationCount: 12, lastContact: nowMinus(90), createdAt: nowMinus(60 * 24 * 45), channels: ['whatsapp'], activityLog: [
    { id: 'al36', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 45) },
    { id: 'al37', action: 'type_changed', details: 'زائر → عميل محتمل', by: 'a2', timestamp: nowMinus(60 * 24 * 40) },
    { id: 'al38', action: 'edited', details: 'تحديث البيانات وإضافة تصنيف "فيلا"', by: 'a2', timestamp: nowMinus(60 * 24 * 35) },
    { id: 'al39', action: 'type_changed', details: 'عميل محتمل → عميل', by: 'a1', timestamp: nowMinus(60 * 24 * 20) },
  ] },
  { id: 'c10', name: 'مجموعة العمري التجارية', phone: '+96890123456', type: 'company', tags: ['B2B'], blocked: false, conversationCount: 17, lastContact: nowMinus(420), createdAt: nowMinus(60 * 24 * 180), channels: ['whatsapp', 'messenger'], activityLog: [
    { id: 'al40', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 180) },
    { id: 'al41', action: 'type_changed', details: 'عميل → شركة', by: 'a1', timestamp: nowMinus(60 * 24 * 175) },
    { id: 'al42', action: 'edited', details: 'إضافة بيانات الشركة والسجل التجاري', by: 'a1', timestamp: nowMinus(60 * 24 * 175) },
    { id: 'al43', action: 'edited', details: 'ربط قناة ماسنجر', by: 'a3', timestamp: nowMinus(60 * 24 * 120) },
    { id: 'al44', action: 'deactivated', details: 'انتهاء العقد السنوي', by: 'a1', timestamp: nowMinus(60 * 24 * 60) },
    { id: 'al45', action: 'activated', by: 'a1', timestamp: nowMinus(60 * 24 * 55) },
    { id: 'al46', action: 'edited', details: 'تجديد العقد وتحديث البيانات', by: 'a3', timestamp: nowMinus(60 * 24 * 55) },
  ] },
  { id: 'c11', name: 'علي الجابري', phone: '+96891111111', type: 'customer', tags: ['مسقط'], blocked: true, conversationCount: 1, lastContact: nowMinus(60 * 24 * 60), createdAt: nowMinus(60 * 24 * 80), channels: ['whatsapp'], activityLog: [
    { id: 'al47', action: 'created', by: 'system', timestamp: nowMinus(60 * 24 * 80) },
    { id: 'al48', action: 'type_changed', details: 'زائر → عميل', by: 'a2', timestamp: nowMinus(60 * 24 * 75) },
    { id: 'al49', action: 'deactivated', details: 'رسائل مزعجة متكررة', by: 'a2', timestamp: nowMinus(60 * 24 * 60) },
  ] },
  { id: 'c12', name: 'لطيفة الحبسي', phone: '+96892222222', type: 'vip', tags: ['VIP'], blocked: false, conversationCount: 28, lastContact: nowMinus(25), createdAt: nowMinus(60 * 24 * 300), channels: ['whatsapp'], activityLog: [
    { id: 'al50', action: 'created', by: 'a1', timestamp: nowMinus(60 * 24 * 300) },
    { id: 'al51', action: 'edited', details: 'إضافة بيانات التواصل الكاملة', by: 'a1', timestamp: nowMinus(60 * 24 * 295) },
    { id: 'al52', action: 'type_changed', details: 'عميل → VIP', by: 'a1', timestamp: nowMinus(60 * 24 * 250) },
    { id: 'al53', action: 'edited', details: 'تحديث الملاحظات والأولوية', by: 'a2', timestamp: nowMinus(60 * 24 * 150) },
    { id: 'al54', action: 'edited', details: 'تحديث التصنيفات', by: 'a3', timestamp: nowMinus(60 * 24 * 30) },
  ] },
  { id: 'c13', name: 'خالد البلوشي', phone: '+96899887766', type: 'lead', tags: ['حجز موعد'], blocked: false, conversationCount: 1, lastContact: nowMinus(4), createdAt: nowMinus(60 * 24 * 2), channels: ['whatsapp'], activityLog: [
    { id: 'al60', action: 'created', by: 'a2', timestamp: nowMinus(60 * 24 * 2) },
  ] },
];

// ============================================================
// Conversations
// ============================================================
/**
 * توزيع الطوابع الزمنية على الأسبوع
 *
 * النشاط كان مكدّساً على «اليوم» فكان مخطّط «محادثات آخر 7 أيام» يطلع خطاً مسطّحاً
 * بقفزة واحدة في آخره. صار موزّعاً على الأيام السبعة، بقيدين:
 *
 * 1. `SESSION_GAP_MS` في utils/sessions.ts يساوي 24 ساعة — أي فجوة أطول بين رسالتين
 *    متتاليتين تُنشئ جلسة مستنتَجة. فالمحادثة ذات `sessionCount: 1` لا يجوز أن
 *    تتباعد رسائلها أكثر من يوم، والمحادثة متعددة الجلسات تحتاج الفجوة فعلاً.
 * 2. متوسّط زمن أول ردّ في Overview يحتسب فجوات الوارد←الصادر الأقصر من 60 دقيقة
 *    فقط، فالردّ الأول داخل الجلسة يبقى على بُعد دقائق من سؤاله.
 *
 * الإزاحات داخل اليوم ≤ 30 دقيقة عمداً: `nowMinus(day(n) - k)` نسبي للحظة التشغيل،
 * فإزاحة كبيرة تنزلق لليوم التالي إذا شُغّل التطبيق قرب منتصف الليل.
 */
export const conversations: Conversation[] = [
  {
    id: 'conv1', contactId: 'c1', assignedTo: 'a2', status: 'in_progress', sessionCount: 3,
    channelId: 'ch2', departmentId: 'd1', aiHandedOff: true, handedOffAt: nowMinus(20),
    lastMessage: 'أهلاً أحمد، معك فاطمة من المبيعات. نعم، شقة الخوض ما زالت متاحة',
    lastMessageAt: nowMinus(12), unreadCount: 0,
    notes: ['العميل مهتم جداً، تواصل غداً صباحاً'],
    activityLog: [
      { id: 'e1', type: 'assign', description: 'تم تحويل المحادثة من المساعد الذكي إلى فاطمة البلوشي', by: 'a1', timestamp: nowMinus(20) },
      { id: 'e2', type: 'status', description: 'تغيير الحالة إلى قيد المعالجة', by: 'a2', timestamp: nowMinus(18) },
    ],
    // ثلاث جلسات: قبل 6 أيام، ثم قبل 3، ثم اليوم. الحدّ الأول مستنتَج من فجوة
    // الأيام الثلاثة، والأخير حدث مسجَّل.
    sessionEvents: [
      { type: 'closed', timestamp: nowMinus(day(3) - 10), by: 'a2' },
      { type: 'opened', timestamp: nowMinus(25), by: 'contact' },
    ],
    messages: [
      { id: 'm1', conversationId: 'conv1', direction: 'in', type: 'text', content: 'السلام عليكم', timestamp: nowMinus(day(6)), read: true, delivered: true },
      { id: 'm2', conversationId: 'conv1', direction: 'out', type: 'text', content: 'وعليكم السلام ورحمة الله، أهلاً وسهلاً بك في Qhub. كيف يمكنني مساعدتك؟', timestamp: nowMinus(day(6) - 3), read: true, delivered: true, sender: 'ai' },
      { id: 'm3', conversationId: 'conv1', direction: 'in', type: 'text', content: 'أبحث عن شقة للإيجار في مسقط بميزانية 350 ر.ع', timestamp: nowMinus(day(3)), read: true, delivered: true },
      { id: 'm4', conversationId: 'conv1', direction: 'out', type: 'text', content: 'لدينا عدة خيارات متاحة في الخوض والسيب. هل تفضل غرفة واحدة أم غرفتين؟', timestamp: nowMinus(day(3) - 4), read: true, delivered: true, sender: 'ai' },
      { id: 'm5', conversationId: 'conv1', direction: 'in', type: 'text', content: 'غرفتين من فضلك', timestamp: nowMinus(day(3) - 7), read: true, delivered: true },
      { id: 'm5v', conversationId: 'conv1', direction: 'in', type: 'voice', content: '0:12', timestamp: nowMinus(17), read: true, delivered: true },
      { id: 'm6', conversationId: 'conv1', direction: 'in', type: 'text', content: 'هل الشقة في الخوض ما زالت متاحة؟', timestamp: nowMinus(15), read: true, delivered: true },
      { id: 'm7', conversationId: 'conv1', direction: 'out', type: 'text', content: 'أهلاً أحمد، معك فاطمة من المبيعات. نعم، شقة الخوض ما زالت متاحة', timestamp: nowMinus(12), read: true, delivered: true, sender: 'agent' },
    ],
  },
  {
    // جلستان: سلام قبل 5 أيام، ثم عاد أمس بالطلب. الفجوة تتجاوز اليوم فتُستنتج.
    id: 'conv2', contactId: 'c5', assignedTo: 'a1', status: 'open', sessionCount: 2,
    channelId: 'ch1', departmentId: 'd4',
    lastMessage: 'أريد عرض الفيلا مع معاينة هذا الأسبوع',
    lastMessageAt: nowMinus(day(1) - 10), unreadCount: 1, notes: [], activityLog: [],
    messages: [
      { id: 'm10', conversationId: 'conv2', direction: 'in', type: 'text', content: 'مرحباً سالم', timestamp: nowMinus(day(5)), read: true, delivered: true },
      { id: 'm11', conversationId: 'conv2', direction: 'in', type: 'voice', content: '0:23', timestamp: nowMinus(day(1) - 8), read: false, delivered: true },
      { id: 'm12', conversationId: 'conv2', direction: 'in', type: 'text', content: 'أريد عرض الفيلا مع معاينة هذا الأسبوع', timestamp: nowMinus(day(1) - 10), read: false, delivered: true },
    ],
  },
  {
    id: 'conv3', contactId: 'c3', assignedTo: 'a3', status: 'in_progress', sessionCount: 1,
    channelId: 'ch3', departmentId: 'd2', aiHandedOff: true, handedOffAt: nowMinus(day(2) - 6),
    lastMessage: 'تمام، بانتظاره', lastMessageAt: nowMinus(day(2) - 16),
    unreadCount: 0, notes: ['مراجعة العقد من القانوني'], activityLog: [],
    messages: [
      { id: 'm20', conversationId: 'conv3', direction: 'in', type: 'text', content: 'صباح الخير، نريد متابعة العقد', timestamp: nowMinus(day(2)), read: true, delivered: true },
      { id: 'm21', conversationId: 'conv3', direction: 'out', type: 'text', content: 'صباح النور، سنرسل العقد المعدل قريباً', timestamp: nowMinus(day(2) - 5), read: true, delivered: true, sender: 'ai' },
      { id: 'm22', conversationId: 'conv3', direction: 'out', type: 'text', content: 'معك محمد من خدمة العملاء، العقد المعدل يصلك اليوم', timestamp: nowMinus(day(2) - 14), read: true, delivered: true, sender: 'agent' },
      { id: 'm23', conversationId: 'conv3', direction: 'in', type: 'text', content: 'تمام، بانتظاره', timestamp: nowMinus(day(2) - 16), read: true, delivered: true },
    ],
  },
  {
    id: 'conv4', contactId: 'c4', assignedTo: null, status: 'open', sessionCount: 1,
    channelId: 'ch7', departmentId: 'd2',
    lastMessage: 'هل لديكم سيارات للإيجار اليومي في صلالة؟',
    lastMessageAt: nowMinus(45), unreadCount: 3, notes: [], activityLog: [],
    messages: [
      { id: 'm30', conversationId: 'conv4', direction: 'in', type: 'text', content: 'مرحباً', timestamp: nowMinus(50), read: false, delivered: true },
      { id: 'm31', conversationId: 'conv4', direction: 'in', type: 'text', content: 'استفسار سريع', timestamp: nowMinus(48), read: false, delivered: true },
      { id: 'm32', conversationId: 'conv4', direction: 'in', type: 'text', content: 'هل لديكم سيارات للإيجار اليومي في صلالة؟', timestamp: nowMinus(45), read: false, delivered: true },
    ],
  },
  {
    id: 'conv5', contactId: 'c2', assignedTo: 'a2', status: 'closed', sessionCount: 2,
    channelId: 'ch2', departmentId: 'd1',
    // جلستان: أُرسل العقد قبل 5 أيام، وأكّد الاستلام قبل يومين ثم أُغلقت.
    lastMessage: 'العفو، سعدنا بخدمتك', lastMessageAt: nowMinus(day(2) - 14),
    unreadCount: 0, notes: ['تم توقيع العقد بنجاح'],
    activityLog: [{ id: 'e10', type: 'status', description: 'إغلاق المحادثة', by: 'a2', timestamp: nowMinus(day(2) - 15) }],
    messages: [
      { id: 'm40', conversationId: 'conv5', direction: 'out', type: 'text', content: 'تم إرسال العقد على البريد', timestamp: nowMinus(day(5) - 10), read: true, delivered: true },
      { id: 'm41', conversationId: 'conv5', direction: 'in', type: 'text', content: 'شكراً لتعاونكم، تم استلام العقد', timestamp: nowMinus(day(2) - 12), read: true, delivered: true },
      { id: 'm42', conversationId: 'conv5', direction: 'out', type: 'text', content: 'العفو، سعدنا بخدمتك', timestamp: nowMinus(day(2) - 14), read: true, delivered: true, sender: 'agent' },
    ],
  },
  {
    id: 'conv6', contactId: 'c6', assignedTo: 'a5', status: 'open', sessionCount: 1,
    channelId: 'ch2', departmentId: 'd1',
    lastMessage: 'متى يمكنني المعاينة في نزوى؟', lastMessageAt: nowMinus(day(4) - 20),
    unreadCount: 1, notes: [], activityLog: [],
    messages: [
      { id: 'm50', conversationId: 'conv6', direction: 'in', type: 'text', content: 'متى يمكنني المعاينة في نزوى؟', timestamp: nowMinus(day(4) - 20), read: false, delivered: true },
    ],
  },
  {
    id: 'conv7', contactId: 'c7', assignedTo: 'a3', status: 'closed', sessionCount: 1,
    channelId: 'ch7', departmentId: 'd2',
    lastMessage: 'شكراً جزيلاً', lastMessageAt: nowMinus(day(5) - 25),
    unreadCount: 0, notes: [], activityLog: [],
    messages: [{ id: 'm60', conversationId: 'conv7', direction: 'in', type: 'text', content: 'شكراً جزيلاً', timestamp: nowMinus(day(5) - 25), read: true, delivered: true }],
  },
  {
    id: 'conv8', contactId: 'c8', assignedTo: null, status: 'open', sessionCount: 1,
    channelId: 'ch6', departmentId: 'd2',
    lastMessage: 'أبحث عن تويوتا لاند كروزر', lastMessageAt: nowMinus(day(1) - 8),
    unreadCount: 2, notes: [], activityLog: [],
    messages: [
      { id: 'm70', conversationId: 'conv8', direction: 'in', type: 'text', content: 'مساء الخير', timestamp: nowMinus(day(1) - 5), read: false, delivered: true },
      { id: 'm70v', conversationId: 'conv8', direction: 'in', type: 'voice', content: '0:18', timestamp: nowMinus(day(1) - 7), read: false, delivered: true },
      { id: 'm71', conversationId: 'conv8', direction: 'in', type: 'text', content: 'أبحث عن تويوتا لاند كروزر', timestamp: nowMinus(day(1) - 8), read: false, delivered: true },
    ],
  },
  {
    id: 'conv9', contactId: 'c9', assignedTo: 'a2', status: 'open', sessionCount: 2,
    channelId: 'ch1', departmentId: 'd1',
    lastMessage: 'ممتاز ريم، أرسلت لك مسودة العقد', lastMessageAt: nowMinus(69),
    unreadCount: 0, notes: [], activityLog: [],
    messages: [
      // جلستان: عُرض السعر قبل 4 أيام، ووافق العميل اليوم.
      { id: 'm80', conversationId: 'conv9', direction: 'out', type: 'text', content: 'سعر الفيلا 1200 ر.ع شهرياً', timestamp: nowMinus(day(4) - 6), read: true, delivered: true },
      { id: 'm81', conversationId: 'conv9', direction: 'in', type: 'text', content: 'نعم، هذا السعر مناسب', timestamp: nowMinus(90), read: true, delivered: true },
      { id: 'm82', conversationId: 'conv9', direction: 'out', type: 'text', content: 'ممتاز ريم، أرسلت لك مسودة العقد', timestamp: nowMinus(69), read: true, delivered: true, sender: 'agent' },
    ],
  },
  {
    id: 'conv10', contactId: 'c12', assignedTo: 'a1', status: 'open', sessionCount: 1,
    channelId: 'ch1', departmentId: 'd4',
    lastMessage: 'هل يمكن تجديد العقد بنفس الشروط؟', lastMessageAt: nowMinus(25),
    unreadCount: 1, notes: ['عميلة VIP - رد سريع'], activityLog: [],
    messages: [
      { id: 'm90', conversationId: 'conv10', direction: 'in', type: 'text', content: 'هل يمكن تجديد العقد بنفس الشروط؟', timestamp: nowMinus(25), read: false, delivered: true },
    ],
  },
  {
    id: 'conv11', contactId: 'c10', assignedTo: 'a4', status: 'in_progress', sessionCount: 1,
    channelId: 'ch4', departmentId: 'd3', aiHandedOff: true, handedOffAt: nowMinus(day(3) - 26),
    lastMessage: 'شكراً، بانتظار ردكم', lastMessageAt: nowMinus(day(3) - 30),
    unreadCount: 0, notes: [], activityLog: [],
    messages: [
      { id: 'm100', conversationId: 'conv11', direction: 'in', type: 'text', content: 'هل يمكن تأجيل الدفعة الشهرية؟', timestamp: nowMinus(day(3) - 20), read: true, delivered: true },
      { id: 'm101', conversationId: 'conv11', direction: 'out', type: 'text', content: 'سيتم التحقق من الطلب وإبلاغك خلال 24 ساعة', timestamp: nowMinus(day(3) - 25), read: true, delivered: true, sender: 'ai' },
      { id: 'm102', conversationId: 'conv11', direction: 'out', type: 'text', content: 'معك نور من المالية، رفعنا طلب التأجيل وسنبلغك بالنتيجة', timestamp: nowMinus(day(3) - 28), read: true, delivered: true, sender: 'agent' },
      { id: 'm103', conversationId: 'conv11', direction: 'in', type: 'text', content: 'شكراً، بانتظار ردكم', timestamp: nowMinus(day(3) - 30), read: true, delivered: true },
    ],
  },
  {
    id: 'conv12', contactId: 'c5', assignedTo: 'a3', status: 'open', sessionCount: 1,
    channelId: 'ch6', departmentId: 'd2',
    lastMessage: 'شفت المنشور الجديد عن فيلا الموج', lastMessageAt: nowMinus(50),
    unreadCount: 1, notes: [], activityLog: [],
    messages: [
      { id: 'm110', conversationId: 'conv12', direction: 'in', type: 'text', content: 'شفت المنشور الجديد عن فيلا الموج', timestamp: nowMinus(50), read: false, delivered: true },
    ],
  },
  // ===== AI-handled conversations =====
  {
    id: 'conv13', contactId: 'c6', assignedTo: null, status: 'in_progress', sessionCount: 1,
    channelId: 'ch1', departmentId: 'd2', aiActive: true,
    lastMessage: 'شكراً جزيلاً، سأنتظر التواصل', lastMessageAt: nowMinus(5),
    unreadCount: 0, notes: [], activityLog: [
      { id: 'e30', type: 'note', description: 'المساعد الذكي يتعامل مع المحادثة', by: 'system', timestamp: nowMinus(12) },
    ],
    messages: [
      { id: 'm130', conversationId: 'conv13', direction: 'in', type: 'text', content: 'مرحباً، ممكن أعرف الباقات والأسعار؟', timestamp: nowMinus(12), read: true, delivered: true },
      { id: 'm131', conversationId: 'conv13', direction: 'out', type: 'text', content: 'أهلاً وسهلاً! نوفر 4 باقات تناسب جميع الأحجام:\n• البداية: 7 ر.ع/شهر (قناة واحدة، 3 موظفين)\n• الاحترافية: 19 ر.ع/شهر (3 قنوات، 10 موظفين)\n• الأعمال: 38 ر.ع/شهر (10 قنوات، 25 موظف)\n• المؤسسات: 96 ر.ع/شهر (بلا حدود)', timestamp: nowMinus(11), read: true, delivered: true, sender: 'ai' },
      { id: 'm132', conversationId: 'conv13', direction: 'in', type: 'text', content: 'هل في فترة تجريبية مجانية؟', timestamp: nowMinus(10), read: true, delivered: true },
      { id: 'm133', conversationId: 'conv13', direction: 'out', type: 'text', content: 'نعم! 14 يوم تجريبية مجانية بدون الحاجة لإدخال بطاقة دفع. تقدر تجرب جميع المزايا قبل الاشتراك.', timestamp: nowMinus(9), read: true, delivered: true, sender: 'ai' },
      { id: 'm134', conversationId: 'conv13', direction: 'in', type: 'text', content: 'ممتاز، أريد التواصل مع موظف مبيعات لمعرفة المزيد', timestamp: nowMinus(7), read: true, delivered: true },
      { id: 'm135', conversationId: 'conv13', direction: 'out', type: 'text', content: 'تمام، سيتواصل معك أحد موظفي المبيعات خلال ساعة. تقدر تشاركني رقم تواصل مفضّل؟', timestamp: nowMinus(6), read: true, delivered: true, sender: 'ai' },
      { id: 'm136', conversationId: 'conv13', direction: 'in', type: 'text', content: 'شكراً جزيلاً، سأنتظر التواصل', timestamp: nowMinus(5), read: true, delivered: true },
    ],
  },
  {
    id: 'conv14', contactId: 'c8', assignedTo: null, status: 'closed', sessionCount: 1,
    channelId: 'ch7', departmentId: 'd2', aiActive: true,
    lastMessage: 'تمام، شكراً لك!', lastMessageAt: nowMinus(day(2) - 28),
    unreadCount: 0, notes: [],
    activityLog: [
      { id: 'e40', type: 'status', description: 'تم إغلاق المحادثة تلقائياً بواسطة المساعد الذكي', by: 'system', timestamp: nowMinus(day(2) - 28) },
    ],
    messages: [
      { id: 'm140', conversationId: 'conv14', direction: 'in', type: 'text', content: 'ما هي ساعات العمل؟', timestamp: nowMinus(day(2) - 20), read: true, delivered: true },
      { id: 'm141', conversationId: 'conv14', direction: 'out', type: 'text', content: 'ساعات عملنا من الأحد إلى الخميس، من 9 صباحاً حتى 5 مساءً. وللطوارئ يمكنك التواصل في أي وقت عبر هذه القناة.', timestamp: nowMinus(day(2) - 21), read: true, delivered: true, sender: 'ai' },
      { id: 'm142', conversationId: 'conv14', direction: 'in', type: 'text', content: 'تمام، شكراً لك!', timestamp: nowMinus(day(2) - 28), read: true, delivered: true },
    ],
  },
  {
    id: 'conv15', contactId: 'c2', assignedTo: null, status: 'open', sessionCount: 1,
    channelId: 'ch6', departmentId: 'd2', aiActive: true,
    lastMessage: 'كيف يمكنني ربط حساب الواتساب؟', lastMessageAt: nowMinus(20),
    unreadCount: 1, notes: [], activityLog: [],
    messages: [
      { id: 'm150', conversationId: 'conv15', direction: 'in', type: 'text', content: 'مرحباً', timestamp: nowMinus(22), read: true, delivered: true },
      { id: 'm151', conversationId: 'conv15', direction: 'out', type: 'text', content: 'أهلاً بك! كيف أقدر أساعدك اليوم؟', timestamp: nowMinus(21), read: true, delivered: true, sender: 'ai' },
      { id: 'm152', conversationId: 'conv15', direction: 'in', type: 'text', content: 'كيف يمكنني ربط حساب الواتساب؟', timestamp: nowMinus(20), read: false, delivered: true },
    ],
  },
  {
    // محادثة تجريبية لقالب محادثة: العميل يختار ويرد على كل خطوة.
    id: 'conv_tpl', contactId: 'c13', assignedTo: 'a2', status: 'in_progress', sessionCount: 1,
    channelId: 'ch1', departmentId: 'd1',
    lastMessage: 'تم استلام طلبك ✅ سيتواصل معك أحد موظفينا لتأكيد الموعد.',
    lastMessageAt: nowMinus(4), unreadCount: 0, notes: [], activityLog: [],
    messages: [
      { id: 'mt1', conversationId: 'conv_tpl', direction: 'in', type: 'text', content: 'السلام عليكم، أريد حجز موعد', timestamp: nowMinus(14), read: true, delivered: true },
      { id: 'mt2', conversationId: 'conv_tpl', direction: 'out', type: 'note', content: 'أرسل الموظف قالب «حجز موعد»', timestamp: nowMinus(13), read: true, delivered: true, sender: 'agent' },
      { id: 'mt3', conversationId: 'conv_tpl', direction: 'out', type: 'text', content: 'أهلًا خالد البلوشي 👋\nيسعدنا مساعدتك في حجز موعد.', timestamp: nowMinus(13), read: true, delivered: true, sender: 'agent', chatTemplate: { name: 'حجز موعد' } },
      { id: 'mt4', conversationId: 'conv_tpl', direction: 'out', type: 'text', content: 'ما نوع الخدمة التي تريدها؟', timestamp: nowMinus(13), read: true, delivered: true, sender: 'agent', chatTemplate: { name: 'حجز موعد', options: ['استشارة', 'متابعة', 'أخرى'] } },
      { id: 'mt5', conversationId: 'conv_tpl', direction: 'in', type: 'text', content: 'استشارة', timestamp: nowMinus(11), read: true, delivered: true },
      { id: 'mt6', conversationId: 'conv_tpl', direction: 'out', type: 'text', content: 'اختر اليوم المناسب لك:', timestamp: nowMinus(11), read: true, delivered: true, sender: 'agent', chatTemplate: { name: 'حجز موعد', options: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'] } },
      { id: 'mt7', conversationId: 'conv_tpl', direction: 'in', type: 'text', content: 'الثلاثاء', timestamp: nowMinus(8), read: true, delivered: true },
      { id: 'mt8', conversationId: 'conv_tpl', direction: 'out', type: 'text', content: 'اكتب رقم جوال للتواصل معك:', timestamp: nowMinus(8), read: true, delivered: true, sender: 'agent', chatTemplate: { name: 'حجز موعد' } },
      { id: 'mt9', conversationId: 'conv_tpl', direction: 'in', type: 'text', content: '99887766', timestamp: nowMinus(5), read: true, delivered: true },
      { id: 'mt10', conversationId: 'conv_tpl', direction: 'out', type: 'text', content: 'تم استلام طلبك ✅ سيتواصل معك أحد موظفينا لتأكيد الموعد.', timestamp: nowMinus(4), read: true, delivered: true, sender: 'agent', chatTemplate: { name: 'حجز موعد' } },
      { id: 'mt11', conversationId: 'conv_tpl', direction: 'out', type: 'note', content: 'القالب «حجز موعد»: اكتمل القالب وأجاب العميل على كل الخطوات', timestamp: nowMinus(4), read: true, delivered: true, sender: 'agent' },
    ],
  },
];

// ============================================================
// Template Categories (CRUD-managed by user)
// ============================================================
export const templateCategories: TemplateCategoryItem[] = [
  { id: 'welcome', name: 'ترحيب', color: '#2563EB' },
  { id: 'followup', name: 'متابعة', color: '#06B6D4' },
  { id: 'payment', name: 'دفع', color: '#10B981' },
  { id: 'closing', name: 'إغلاق', color: '#F59E0B' },
  { id: 'custom', name: 'مخصص', color: '#94A3B8' },
];

// ============================================================
// Templates
// ============================================================
export const templates: Template[] = [
  { id: 't1', name: 'ترحيب أولي', category: 'welcome', body: 'مرحباً {{اسم_العميل}}، أهلاً بك في Qhub! كيف يمكنني مساعدتك؟', usageCount: 247, createdAt: nowMinus(60 * 24 * 90) },
  { id: 't2', name: 'متابعة استفسار', category: 'followup', body: 'مرحباً {{اسم_العميل}}، فقط أتابع معك بخصوص استفسارك السابق. هل ما زلت مهتماً؟', usageCount: 134, createdAt: nowMinus(60 * 24 * 60) },
  { id: 't3', name: 'تأكيد موعد المعاينة', category: 'welcome', body: 'تم تأكيد موعد المعاينة ليوم {{التاريخ}}. نتطلع لرؤيتك!', usageCount: 89, createdAt: nowMinus(60 * 24 * 40) },
  { id: 't4', name: 'إغلاق المحادثة', category: 'closing', body: 'شكراً لتواصلك مع Qhub. نتمنى أن نكون قد أجبنا على كل استفساراتك!', usageCount: 312, createdAt: nowMinus(60 * 24 * 120) },
  { id: 't5', name: 'تذكير الدفع', category: 'payment', body: 'مرحباً {{اسم_العميل}}، نذكرك بدفع المستحقات للطلب رقم {{رقم_الطلب}} قبل {{التاريخ}}.', usageCount: 56, createdAt: nowMinus(60 * 24 * 30) },
  { id: 't6', name: 'إيصال دفع', category: 'payment', body: 'تم استلام دفعتك بنجاح. رقم الطلب: {{رقم_الطلب}}. شكراً لك!', usageCount: 78, createdAt: nowMinus(60 * 24 * 20) },
  { id: 't7', name: 'متابعة بعد المعاينة', category: 'followup', body: 'مرحباً {{اسم_العميل}}، نأمل أن المعاينة كانت مفيدة. هل لديك أي استفسار إضافي؟', usageCount: 45, createdAt: nowMinus(60 * 24 * 15) },
  { id: 't8', name: 'عرض سيارات صلالة', category: 'custom', body: 'لدينا عروض حصرية على إيجار السيارات في صلالة لموسم الخريف. للاستفسار راسلنا.', usageCount: 22, createdAt: nowMinus(60 * 24 * 10) },
];

// ============================================================
// Campaigns
// ============================================================
export const campaigns: Campaign[] = [
  { id: 'cm8', name: 'تهنئة العيد', message: 'عيدكم مبارك {{1}} 🌙\nكل عام وأنتم بخير من فريقنا. هديتكم بانتظاركم في المتجر.', targetCount: 2000, sentCount: 0, openRate: 0, status: 'scheduled', scheduledAt: nowMinus(-60 * 24), createdAt: nowMinus(60 * 24 * 2), templateId: 'wt-eid-greeting' },
  { id: 'cm7', name: 'منتجات الأسبوع', message: 'اختر من أحدث منتجاتنا.', targetCount: 850, sentCount: 0, openRate: 0, status: 'failed', scheduledAt: nowMinus(60 * 24 * 4), createdAt: nowMinus(60 * 24 * 6), templateId: 'wt-new-products', failureReason: 'القالب موقوف مؤقتًا من Meta' },
  { id: 'cm6', name: 'عروض أكتوبر', message: 'خصم 30% على كل المنتجات حتى نهاية الشهر. تسوّق الآن.', targetCount: 1200, sentCount: 1200, openRate: 71, status: 'completed', scheduledAt: nowMinus(60 * 24 * 6), createdAt: nowMinus(60 * 24 * 8), templateId: 'wt-end-of-month' },
  { id: 'cm1', name: 'عروض موسم الخريف 2026', message: 'استمتع بعروض حصرية على إيجار السيارات والشاليهات في صلالة لهذا الموسم. للحجز راسلنا الآن!', targetCount: 1245, sentCount: 1245, openRate: 78, status: 'completed', scheduledAt: nowMinus(60 * 24 * 5), createdAt: nowMinus(60 * 24 * 10) },
  { id: 'cm2', name: 'تجديد عقود المالكين', message: 'مرحباً {{اسم_العميل}}، حان وقت تجديد عقد العقار. تواصل معنا لمناقشة الشروط الجديدة.', targetCount: 87, sentCount: 87, openRate: 92, status: 'completed', scheduledAt: nowMinus(60 * 24 * 2), createdAt: nowMinus(60 * 24 * 7) },
  { id: 'cm3', name: 'إطلاق مجمع الخوض الجديد', message: 'يسرنا الإعلان عن افتتاح مجمع الخوض السكني الجديد. شقق فاخرة بأسعار تنافسية.', targetCount: 540, sentCount: 312, openRate: 0, status: 'sending', scheduledAt: nowMinus(60 * 2), createdAt: nowMinus(60 * 24) },
  { id: 'cm4', name: 'استبيان رضا العملاء', message: 'نرحب بتقييمك لخدماتنا. ساعدنا في التحسين عبر الرابط التالي.', targetCount: 0, sentCount: 0, openRate: 0, status: 'draft', scheduledAt: null, createdAt: nowMinus(60 * 12) },
  { id: 'cm5', name: 'عيد الفطر - عروض حصرية', message: 'بمناسبة عيد الفطر، استمتع بخصم 15% على جميع عقود الإيجار الجديدة. عيد سعيد!', targetCount: 2100, sentCount: 1890, openRate: 65, status: 'failed', scheduledAt: nowMinus(60 * 24 * 30), createdAt: nowMinus(60 * 24 * 35) },
];

// ============================================================
// Campaign templates — the seed set every client portal starts with.
// WhatsApp ones carry Meta's review status; Gmail ones have none.
// ============================================================
const wa = (
  id: string,
  name: string,
  status: CampaignTemplate['status'],
  category: 'marketing' | 'utility',
  message: string,
  buttons: CampaignTemplate['buttons'],
  usageCount: number,
  daysAgo: number,
): CampaignTemplate => ({
  id, channel: 'whatsapp', name, language: 'ar', category, status, message, buttons, usageCount, createdAt: nowMinus(60 * 24 * daysAgo),
});

export const campaignTemplates: CampaignTemplate[] = [
  wa('wt-end-of-month', 'end_of_month_offers', 'approved', 'marketing',
    'خصم 30% على كل المنتجات حتى نهاية الشهر. تسوّق الآن.',
    [
      { type: 'url', text: 'تسوّق الآن', url: 'https://example.com/offers' },
      { type: 'phone', text: 'اتصل بنا', phone: '+968 9123 4567' },
      { type: 'quick_reply', text: 'إيقاف الرسائل' },
    ], 14, 30),
  wa('wt-appointment', 'appointment_reminder', 'pending', 'utility',
    'نذكّرك بموعدك غدًا الساعة 5 مساءً. هل تؤكد الحضور؟',
    [
      { type: 'quick_reply', text: 'نعم، سأحضر' },
      { type: 'quick_reply', text: 'أريد تغيير الموعد' },
      { type: 'quick_reply', text: 'إلغاء الموعد' },
    ], 0, 1),
  wa('wt-winter-code', 'winter_discount_code', 'rejected', 'marketing',
    'استخدم الكود WINTER25 واحصل على خصم 25% على طلبك القادم.',
    [
      { type: 'copy_code', text: 'نسخ الكود', code: 'WINTER25' },
      { type: 'url', text: 'اطلب الآن', url: 'https://example.com/shop' },
    ], 0, 3),
  wa('wt-new-products', 'new_products', 'paused', 'marketing',
    'اختر من أحدث منتجاتنا.',
    [{ type: 'url', text: 'اشترِ', url: 'https://example.com/new' }], 6, 40),
  wa('wt-friday', 'friday_offer', 'disabled', 'marketing',
    'خصومات تصل إلى 50% لفترة محدودة.',
    [
      { type: 'url', text: 'تسوّق الآن', url: 'https://example.com/friday' },
      { type: 'phone', text: 'اتصل بنا', phone: '+968 9123 4567' },
    ], 9, 50),
  wa('wt-welcome', 'welcome_new_customers', 'appealed', 'marketing',
    'أهلًا بك في متجرنا! هديتك الأولى بانتظارك.', [], 0, 5),
  wa('wt-eid-greeting', 'eid_greeting', 'approved', 'marketing',
    'عيدكم مبارك {{1}} 🌙\nكل عام وأنتم بخير من فريقنا. هديتكم بانتظاركم في المتجر.',
    [{ type: 'url', text: 'زوروا المتجر', url: 'https://example.com' }], 3, 20),
  wa('wt-back-to-store', 'back_to_store', 'approved', 'marketing',
    'اشتقنا لك {{1}}! سلتك ما زالت بانتظارك، واستخدم الكود BACK10 لخصم 10%.',
    [
      { type: 'copy_code', text: 'نسخ الكود', code: 'BACK10' },
      { type: 'url', text: 'أكمل الطلب', url: 'https://example.com/cart' },
    ], 5, 25),
  {
    id: 'gt-monthly', channel: 'email', name: 'نشرة العروض الشهرية',
    message: 'عروض هذا الشهر وصلت! اكتشف خصومات تصل إلى 40% على منتجات مختارة.',
    usageCount: 4, createdAt: nowMinus(60 * 24 * 35),
  },
  {
    id: 'gt-welcome', channel: 'email', name: 'ترحيب بعميل جديد',
    message: 'أهلًا بك! سعداء بانضمامك، وهذه هديتك الأولى.',
    usageCount: 7, createdAt: nowMinus(60 * 24 * 60),
  },
];

// ============================================================
// Notifications
// ============================================================
export const notifications: Notification[] = [
  { id: 'n1', title: 'محادثة جديدة', body: 'منى الزدجالية بدأت محادثة جديدة', timestamp: nowMinus(8), read: false, type: 'conversation' },
  { id: 'n2', title: 'رسالة جديدة', body: 'أحمد الشعيلي: هل الشقة في الخوض ما زالت متاحة؟', timestamp: nowMinus(15), read: false, type: 'message' },
  { id: 'n9', title: 'يتجدد رقم بعد 5 أيام', body: 'يتجدد \u2066+447700900318\u2069 في 2 يناير. سنخصم رسوم الشهر من بطاقتك قبل الموعد بيومين، فتأكد أنها صالحة وفيها رصيد كافٍ.', timestamp: nowMinus(30), read: false, type: 'system', link: '/numbers/num_gb1', audience: { permission: 'numbers.manage' } },
  { id: 'n3', title: 'حملة مكتملة', body: 'تم إرسال حملة "تجديد عقود المالكين" بنجاح', timestamp: nowMinus(60 * 2), read: true, type: 'campaign' },
  { id: 'n4', title: 'إسناد محادثة', body: 'تم إسناد محادثة جديدة إليك', timestamp: nowMinus(60 * 5), read: true, type: 'system' },
  { id: 'n10', title: 'اعتُمدت المستندات', body: 'ادفع الشهر الأول لتفعيل \u2066+97145550127\u2069.', timestamp: nowMinus(60 * 20), read: false, type: 'system', link: '/numbers/num_ae1?pay=1', audience: { permission: 'numbers.manage' } },
  { id: 'n8', title: 'تعذّر تجديد رقم', body: 'تعذّر خصم رسوم التجديد من بطاقتك لـ \u2066+4930555012345\u2069. نحاول مرة أخرى بعد 24 ساعة، وإن تعذّر الدفع ينتهي إيجار الرقم ويتوقف.', timestamp: nowMinus(60 * 12), read: false, type: 'system', link: '/numbers/num_de1', audience: { permission: 'numbers.manage' } },
  { id: 'n7', title: 'مكالمة فائتة', body: 'اتصل \u2066+447911123456\u2069 على الدعم — بريطانيا ولم يُرد عليه.', timestamp: nowMinus(60 * 24), read: false, type: 'system', link: '/numbers/num_gb1?tab=logs', audience: { permission: 'numbers.view' } },
  { id: 'n5', title: 'كسبت 4,500 نقطة', body: 'اشتركت شركة الريان في باقة الأعمال (سنوي) من خلال رابطك.', timestamp: nowMinus(60 * 24 * 2), read: false, type: 'system', link: '/referral' },
  { id: 'n11', title: 'انتهى إيجار رقم', body: 'تعذّر الدفع مرة أخرى، فانتهى إيجار \u2066+14165550190\u2069 وتوقف الرقم.', timestamp: nowMinus(60 * 24 * 3), read: true, type: 'system', link: '/numbers/num_ca1', audience: { permission: 'numbers.manage' } },
  { id: 'n6', title: 'كسبت 500 نقطة', body: 'اشترك متجر نور في باقة البداية (شهري) من خلال رابطك.', timestamp: nowMinus(60 * 24 * 7), read: false, type: 'system', link: '/referral' },
];

// ============================================================
// Integrations
// ============================================================
export const integrations: Integration[] = [
  { id: 'i1', type: 'messenger', name: 'Facebook Messenger', description: 'استقبل رسائل صفحتك على فيسبوك', connected: true, accountName: 'qhub.page', lastSync: nowMinus(5) },
  { id: 'i2', type: 'instagram', name: 'Instagram Direct', description: 'استقبل رسائل انستجرام المباشرة', connected: true, accountName: '@qhub_official', lastSync: nowMinus(12) },
  { id: 'i3', type: 'telegram', name: 'Telegram Bot', description: 'بوت تيليجرام لاستقبال الاستفسارات', connected: false },
  { id: 'i4', type: 'tiktok', name: 'TikTok', description: 'استقبل الرسائل المباشرة والتعليقات من TikTok', connected: false },
  { id: 'i5', type: 'slack', name: 'Slack', description: 'إشعارات داخلية على قناة Slack', connected: false },
  { id: 'i6', type: 'zapier', name: 'Zapier', description: 'اربط Qhub بآلاف التطبيقات الأخرى', connected: false },
  { id: 'i7', type: 'webhook', name: 'Custom Webhook', description: 'استقبل أحداث المحادثات على خادمك الخاص', connected: false },
];

// ============================================================
// Widget config defaults
// ============================================================
export const widgetConfig: WidgetConfig = {
  primaryColor: '#2563EB',
  position: 'bottom-right',
  welcomeMessage: 'مرحباً 👋 كيف يمكننا مساعدتك اليوم؟',
  teamName: 'فريق Qhub',
  responseTime: 'نرد عادةً خلال دقائق',
  showAvatar: true,
  collectEmail: false,
  enabled: true,
  bubbleIcon: 'chat',
  showBusinessHours: true,
  allowAttachments: true,
  allowVoice: false,
  soundNotification: true,
};

export { departments as initialDepartments, channels as initialChannels };
