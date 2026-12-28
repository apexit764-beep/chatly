/**
 * Demo only: scripted calls the AI voice assistant "has". On staging the transcript, summary and
 * fields come from the voice-agent provider after each call.
 */
export type Urgency = 'high' | 'medium' | 'low';
export interface VoiceScenario {
  lines: { who: 'agent' | 'caller'; text: string }[];
  summary: string;
  reason: string;
  urgency: Urgency;
  callback: string;
  dialect: string;
}

export const VOICE_SCENARIOS: VoiceScenario[] = [
  {
    lines: [
      { who: 'agent', text: 'أهلًا بك، معك المساعد الصوتي. كيف أقدر أساعدك اليوم؟' },
      { who: 'caller', text: 'مرحبا، طلبت طلبية من أسبوع وما وصلتني لحد الآن.' },
      { who: 'agent', text: 'نعتذر عن التأخير. ممكن رقم الطلب أو الاسم المسجّل؟' },
      { who: 'caller', text: 'الطلب رقم 4821.' },
      { who: 'agent', text: 'شكرًا لك. سجّلت طلبك، وسيتواصل معك أحد الزملاء لتأكيد موعد التوصيل. متى يناسبك الاتصال؟' },
      { who: 'caller', text: 'بعد العصر يكون أفضل.' },
      { who: 'agent', text: 'تمام، سنتواصل معك بعد العصر. شكرًا لاتصالك.' },
    ],
    summary: 'العميل يستفسر عن تأخر الطلب رقم 4821 منذ أسبوع، ويطلب التواصل لتأكيد موعد التوصيل.',
    reason: 'تأخر توصيل طلب',
    urgency: 'high',
    callback: 'بعد العصر',
    dialect: 'عربية — لهجة خليجية',
  },
  {
    lines: [
      { who: 'agent', text: 'أهلًا بك، معك المساعد الصوتي. كيف أقدر أساعدك؟' },
      { who: 'caller', text: 'أبغى أحجز موعد زيارة للفرع.' },
      { who: 'agent', text: 'أكيد. أي يوم يناسبك؟' },
      { who: 'caller', text: 'يوم الأحد الصبح إذا ممكن.' },
      { who: 'agent', text: 'سجّلت طلب موعد يوم الأحد صباحًا، وسيتواصل معك الفريق للتأكيد.' },
    ],
    summary: 'العميل يطلب حجز موعد زيارة للفرع يوم الأحد صباحًا.',
    reason: 'حجز موعد',
    urgency: 'medium',
    callback: 'الأحد صباحًا',
    dialect: 'عربية — لهجة خليجية',
  },
  {
    lines: [
      { who: 'agent', text: 'أهلًا بك، معك المساعد الصوتي. كيف أقدر أساعدك؟' },
      { who: 'caller', text: 'حابب أعرف أسعار الباقات عندكم.' },
      { who: 'agent', text: 'لدينا أربع باقات تبدأ من الباقة الأساسية. تحب يتواصل معك أحد من فريق المبيعات بالتفاصيل؟' },
      { who: 'caller', text: 'أيوه، في أي وقت.' },
      { who: 'agent', text: 'تمام، سجّلت طلبك وسيتواصل معك فريق المبيعات قريبًا.' },
    ],
    summary: 'العميل يستفسر عن أسعار الباقات ويطلب تواصل فريق المبيعات.',
    reason: 'استفسار عن الأسعار',
    urgency: 'low',
    callback: 'أي وقت',
    dialect: 'عربية — لهجة مصرية',
  },
];

export const URGENCY_LABEL: Record<Urgency, string> = { high: 'عالية', medium: 'متوسطة', low: 'منخفضة' };
