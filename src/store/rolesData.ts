import type { PermissionKey, Role } from '@/types';

export interface PermissionDef {
  key: PermissionKey;
  label: string;
  description: string;
}

/** The product a permission group belongs to: one tab each in the role editor. */
export type PermissionApp = 'chat' | 'store' | 'calling';

export const PERMISSION_APPS: { key: PermissionApp; label: string }[] = [
  { key: 'chat', label: 'Q Chat' },
  { key: 'store', label: 'Q Store' },
  { key: 'calling', label: 'Q Calling' },
];

export interface PermissionGroup {
  key: string;
  label: string;
  icon: string;
  /** Defaults to `chat`. */
  app?: PermissionApp;
  permissions: PermissionDef[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    key: 'overview',
    label: 'نظرة عامة',
    icon: 'LayoutDashboard',
    permissions: [
      { key: 'overview.view', label: 'عرض النظرة العامة', description: 'الوصول للوحة النظرة العامة والإحصائيات السريعة' },
      { key: 'overview.export', label: 'تصدير بيانات النظرة العامة', description: 'تنزيل الإحصائيات والمخططات' },
    ],
  },
  {
    key: 'conversations',
    label: 'المحادثات',
    icon: 'MessageSquare',
    permissions: [
      { key: 'conversations.view', label: 'التعامل مع المحادثات', description: 'العرض وبدء محادثة جديدة والرد وإضافة ملاحظة وتغيير الحالة' },
      { key: 'conversations.assign_department', label: 'إضافة المحادثة إلى قسم', description: 'نقل المحادثة إلى قسم' },
      { key: 'conversations.assign_agent', label: 'إسناد المحادثة إلى موظف', description: 'إسناد المحادثة لزميل' },
      { key: 'conversations.export', label: 'تصدير المحادثة', description: 'تنزيل سجل المحادثة' },
    ],
  },
  {
    key: 'contacts',
    label: 'جهات الاتصال',
    icon: 'Users',
    permissions: [
      { key: 'contacts.view', label: 'عرض جهات الاتصال', description: 'الوصول لقاعدة العملاء' },
      { key: 'contacts.create', label: 'إضافة جهة اتصال', description: 'إنشاء عميل جديد' },
      { key: 'contacts.edit', label: 'تعديل جهة اتصال', description: 'تحديث بيانات العميل' },
      { key: 'contacts.delete', label: 'حذف جهة اتصال', description: 'حذف نهائي' },
      { key: 'contacts.export', label: 'تصدير جهات الاتصال', description: 'تنزيل قائمة العملاء — حساس' },
      { key: 'contacts.import', label: 'استيراد جهات اتصال', description: 'رفع ملف CSV' },
    ],
  },
  {
    key: 'channels',
    label: 'القنوات',
    icon: 'Smartphone',
    permissions: [
      { key: 'channels.view', label: 'عرض القنوات', description: 'رؤية قائمة القنوات المربوطة' },
      { key: 'channels.connect', label: 'ربط قناة جديدة', description: 'إضافة حساب واتساب/Instagram/إلخ' },
      { key: 'channels.configure', label: 'تعديل إعدادات القناة', description: 'تغيير الاسم، القسم، إلخ' },
      { key: 'channels.delete', label: 'حذف/فصل القناة', description: 'إنهاء الربط' },
    ],
  },
  {
    key: 'campaigns',
    label: 'الحملات',
    icon: 'Megaphone',
    permissions: [
      { key: 'campaigns.view', label: 'عرض الحملات', description: 'متابعة حملات WhatsApp والبريد الإلكتروني' },
      { key: 'campaigns.create', label: 'إنشاء حملة', description: 'تكوين حملة WhatsApp أو Email جديدة' },
      { key: 'campaigns.send', label: 'تشغيل/إرسال حملة', description: 'إرسال جماعي للعملاء — حساس' },
    ],
  },
  {
    key: 'templates',
    label: 'القوالب والردود',
    icon: 'MessageSquareQuote',
    permissions: [
      { key: 'templates.view', label: 'عرض القوالب', description: 'استخدام القوالب الموجودة' },
      { key: 'templates.create', label: 'إنشاء قالب', description: 'صنع قالب جديد' },
      { key: 'templates.edit', label: 'تعديل قالب', description: 'تحديث القوالب' },
      { key: 'templates.delete', label: 'حذف قالب', description: 'إزالة قالب' },
    ],
  },
  {
    key: 'reports',
    label: 'التقارير',
    icon: 'BarChart3',
    permissions: [
      { key: 'reports.view', label: 'عرض التقارير', description: 'الوصول للإحصائيات' },
      { key: 'reports.export', label: 'تصدير التقارير', description: 'تنزيل PDF/Excel' },
    ],
  },
  {
    key: 'team',
    label: 'الفريق والأقسام',
    icon: 'Users',
    permissions: [
      { key: 'team.view', label: 'عرض الفريق', description: 'رؤية قائمة الموظفين' },
      { key: 'team.invite', label: 'دعوة موظف جديد', description: 'إرسال دعوة' },
      { key: 'team.edit_member', label: 'تعديل بيانات موظف', description: 'تغيير الدور، القسم، إلخ' },
      { key: 'team.remove_member', label: 'إزالة موظف', description: 'حذف من الحساب' },
      { key: 'team.manage_roles', label: 'إدارة الأدوار والصلاحيات', description: 'تغيير الصلاحيات — صلاحية حرجة' },
      { key: 'departments.view', label: 'عرض الأقسام', description: 'رؤية هيكل الأقسام' },
      { key: 'departments.manage', label: 'إدارة الأقسام', description: 'إنشاء/تعديل/حذف' },
    ],
  },
  {
    key: 'ai',
    label: 'الذكاء الاصطناعي وقاعدة المعرفة',
    icon: 'Bot',
    permissions: [
      { key: 'ai.view', label: 'عرض إعدادات الذكاء الاصطناعي', description: 'الوصول لصفحة إعدادات المساعد الذكي' },
      { key: 'ai.configure', label: 'تعديل إعدادات الذكاء الاصطناعي', description: 'تعديل تعليمات المساعد الذكي، المواضيع الممنوعة، وشروط التحويل لموظف' },
      { key: 'ai.questions', label: 'أسئلة تحتاج إجابة', description: 'رؤية أسئلة العملاء التي لم يعرفها المساعد في الحسابات المسنَدة إليه، والإجابة عنها، وتغيير مدة الانتظار، واستلام إشعاراتها' },
      { key: 'knowledge_base.view', label: 'عرض قاعدة المعرفة', description: 'الوصول لمقالات وأدلة الدعم' },
      { key: 'knowledge_base.manage', label: 'إدارة قاعدة المعرفة', description: 'إنشاء/تعديل/حذف المقالات' },
    ],
  },
  {
    key: 'tags',
    label: 'الوسوم',
    icon: 'Tag',
    permissions: [
      { key: 'tags.view', label: 'عرض الوسوم', description: 'رؤية قائمة الوسوم واستخدامها' },
      { key: 'tags.manage', label: 'إدارة الوسوم', description: 'إنشاء/تعديل/حذف الوسوم' },
    ],
  },
  {
    key: 'feedback',
    label: 'التقييمات والملاحظات',
    icon: 'Star',
    permissions: [
      { key: 'feedback.view', label: 'عرض التقييمات', description: 'الوصول لتقييمات وملاحظات العملاء' },
      { key: 'feedback.manage', label: 'إدارة التقييمات', description: 'حذف أو أرشفة التقييمات' },
    ],
  },
  {
    key: 'notifications',
    label: 'الإشعارات',
    icon: 'Bell',
    permissions: [
      { key: 'notifications.view', label: 'عرض الإشعارات', description: 'استلام وعرض الإشعارات' },
      { key: 'notifications.manage', label: 'إدارة إعدادات الإشعارات', description: 'تعديل تفضيلات التنبيهات' },
    ],
  },
  {
    key: 'developers',
    label: 'المطورين',
    icon: 'Code2',
    permissions: [
      { key: 'developers.view', label: 'عرض صفحة المطورين', description: 'الوصول لخدمة رسائل التحقق (OTP) والسجلات والتوثيق' },
      { key: 'developers.keys', label: 'إدارة مفاتيح API', description: 'إنشاء وتدوير وإلغاء المفاتيح — حساس' },
      { key: 'developers.configure', label: 'تعديل إعدادات OTP والويبهوك', description: 'رقم الإرسال وطول الكود ومدته والويبهوك' },
      { key: 'developers.logs', label: 'عرض سجل الطلبات', description: 'طلبات التحقق بأسبابها، والأرقام مُقنَّعة' },
    ],
  },
  {
    key: 'integrations',
    label: 'مصادر البيانات الخارجية',
    icon: 'Database',
    permissions: [
      { key: 'integrations.view', label: 'عرض التكاملات', description: 'قائمة التكاملات وحالتها وسجل المزامنة' },
      { key: 'integrations.manage', label: 'إدارة التكاملات', description: 'إضافة وتعديل وفصل التكاملات وبيانات الاتصال — حساس' },
      { key: 'integrations.search', label: 'البحث في البيانات الخارجية', description: 'البحث في الكيانات المسموحة من الصفحة ومن المحادثات' },
    ],
  },
  {
    key: 'chat_templates',
    label: 'قوالب المحادثة',
    icon: 'Workflow',
    app: 'store',
    permissions: [
      { key: 'chat_templates.view', label: 'عرض قوالب المحادثة', description: 'قائمة القوالب، والقوالب الجاهزة من Qhub، ومعاينتها' },
      { key: 'chat_templates.manage', label: 'إنشاء القوالب وتعديلها', description: 'إنشاء قالب أو نسخه أو إنشاؤه بالذكاء الاصطناعي، وتعديل خطواته' },
      { key: 'chat_templates.activate', label: 'تشغيل القوالب وإيقافها', description: 'تشغيل القالب على أرقام واتساب أو إيقافه' },
      { key: 'chat_templates.delete', label: 'حذف القوالب', description: 'حذف القالب نهائيًا' },
    ],
  },
  {
    key: 'numbers',
    label: 'الأرقام والاتصالات',
    icon: 'PhoneCall',
    app: 'calling',
    permissions: [
      { key: 'numbers.view', label: 'عرض الأرقام', description: 'الأرقام وحالتها وسجل المكالمات والرسائل والرصيد' },
      { key: 'numbers.manage', label: 'إدارة الأرقام', description: 'شراء وحذف الأرقام، المستندات، الإعدادات، وشحن الرصيد — مالي' },
      { key: 'numbers.use', label: 'الاتصال والإرسال', description: 'إجراء المكالمات وإرسال SMS من أرقام الشركة' },
      { key: 'numbers.internal', label: 'المكالمات الداخلية', description: 'الاتصال بالزملاء واستقبال مكالماتهم داخل Qhub' },
    ],
  },
  {
    key: 'billing',
    label: 'الفوترة والإعدادات',
    icon: 'CreditCard',
    permissions: [
      { key: 'billing.view', label: 'عرض الفوترة', description: 'رؤية الفواتير والاشتراك' },
      { key: 'billing.manage', label: 'إدارة الفوترة', description: 'تحديث الباقة، طرق الدفع — حرج' },
      { key: 'settings.view', label: 'عرض الإعدادات', description: 'الوصول لإعدادات الحساب' },
      { key: 'settings.edit', label: 'تعديل الإعدادات', description: 'تغيير الإعدادات العامة' },
    ],
  },
];

// All permissions for easy lookup
export const ALL_PERMISSIONS: PermissionKey[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.key)
);

// Default roles
// Owner is the only built-in role with full permissions — cannot be edited or deleted.
// All other roles are created by the admin and can be customized.
export const defaultRoles: Role[] = [
  {
    id: 'role_owner',
    name: 'ادمن',
    description: 'صلاحيات كاملة دائماً، لا يمكن تعديل صلاحياته',
    color: '#F59E0B',
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    id: 'role_support',
    name: 'وكيل',
    description: 'الرد على المحادثات والتعامل مع العملاء — قابل للتخصيص',
    color: '#2563EB',
    isSystem: false,
    permissions: [
      'conversations.view',
      'conversations.assign_agent',
      'contacts.view',
      'contacts.create',
      'contacts.edit',
      'channels.view',
      'templates.view',
      'chat_templates.view',
      'team.view',
      'departments.view',
      'overview.view',
      'knowledge_base.view',
      'tags.view',
      'feedback.view',
      'notifications.view',
      'numbers.internal',
    ],
  },
  {
    id: 'role_supervisor',
    name: 'مشرف الدعم',
    description: 'وكيل يجيب أيضًا عن أسئلة العملاء التي لم يعرفها المساعد الذكي',
    color: '#7C3AED',
    isSystem: false,
    permissions: [
      'conversations.view',
      'conversations.assign_agent',
      'contacts.view',
      'contacts.create',
      'contacts.edit',
      'channels.view',
      'templates.view',
      'chat_templates.view',
      'team.view',
      'departments.view',
      'overview.view',
      'knowledge_base.view',
      'tags.view',
      'feedback.view',
      'notifications.view',
      'ai.view',
      'ai.questions',
      'numbers.internal',
    ],
  },
  {
    id: 'role_content',
    name: 'مسؤول المحتوى',
    description: 'يعدّل معرفة المساعد الذكي وقاعدة المعرفة، دون أسئلة العملاء',
    color: '#0EA5E9',
    isSystem: false,
    permissions: [
      'conversations.view',
      'conversations.assign_agent',
      'contacts.view',
      'contacts.create',
      'contacts.edit',
      'channels.view',
      'templates.view',
      'chat_templates.view',
      'team.view',
      'departments.view',
      'overview.view',
      'knowledge_base.view',
      'tags.view',
      'feedback.view',
      'notifications.view',
      'ai.view',
      'ai.configure',
      'knowledge_base.manage',
      'numbers.internal',
    ],
  },
];
