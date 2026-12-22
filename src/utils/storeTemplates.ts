/**
 * «قوالب بيع جاهزة»: Qhub's ready-made store templates (menu with pictures, sizes and stock, cart,
 * location and payment). «استخدم القالب» copies one into the client's templates as a draft.
 */
import {
  CUSTOMER_NAME_TAG,
  SHOP_TEXT,
  blankTemplate,
  newId,
  newStep,
  type ChatStep,
  type ChatTemplate,
  type ShopItem,
  type ShopSize,
} from '@/utils/chatTemplates';

const img = (name: string): string => `/chat-templates/demo/${name}.jpg`;

export interface StoreTemplate {
  key: string;
  template: ChatTemplate;
  features: string[];
  /** Pictures on the card. */
  strip: string[];
}

function item(title: string, desc: string, price: number, picture: string, stock: number | null = null, sizes?: ShopSize[]): ShopItem {
  return { id: newId('it'), title, desc, price, stock, image: img(picture), sizes };
}

function catalog(text: string, items: ShopItem[]): ChatStep {
  const s = newStep('catalog');
  s.text = text;
  s.shop = { items, currency: SHOP_TEXT.currency, pickLabel: SHOP_TEXT.pickLabel, askQty: true, cart: true };
  return s;
}

function checkout(): ChatStep {
  const s = newStep('checkout');
  s.checkout = { askLocation: true, cod: true, payUrl: 'https://pay.qhub.chat/demo-store', doneText: SHOP_TEXT.doneText };
  s.go = 'end';
  return s;
}

/** Steps point at each other by id, so they are built first and wired after. */
function restaurant(): ChatTemplate {
  const t = blankTemplate('منيو المطعم والطلب أونلاين');
  const hello = newStep('msg');
  hello.text = `أهلًا ${CUSTOMER_NAME_TAG} 👋\nمرحبًا بك في مطعمنا 🍔 اطلب وجبتك ونوصلها لباب بيتك.`;
  hello.image = img('burger');
  const menu = newStep('btn');
  menu.text = 'ماذا تحب أن تطلب؟';
  const meals = catalog('🍔 الوجبات — اسحب لرؤية المزيد:', [
    item('برجر كلاسيك', 'لحم بقري، خس، طماطم، صوص خاص', 35, 'burger'),
    item('دبل تشيز برجر', 'قطعتا لحم مع جبنة شيدر مضاعفة', 45, 'cheeseburger', 6),
    item('ساندويتش دجاج كرسبي', 'صدر دجاج مقرمش مع كول سلو', 29, 'sandwich'),
    item('بيتزا مارغريتا', 'صلصة طماطم وجبنة موزاريلا', 40, 'pizza', 3),
  ]);
  const drinks = catalog('🥤 المشروبات:', [
    item('عصير برتقال طازج', 'برتقال طبيعي 100%', 15, 'juice'),
    item('موهيتو', 'نعناع وليمون مع صودا', 18, 'mojito'),
    item('مشروب غازي', 'علبة 330 مل', 8, 'soda'),
  ]);
  const sweets = catalog('🍰 الحلويات:', [
    item('تشيز كيك', 'بصوص التوت', 22, 'cheesecake', 4),
    item('براونيز', 'شوكولاتة داكنة مع جوز', 18, 'brownie'),
  ]);
  const done = checkout();
  menu.opts = [
    { label: '🍔 الوجبات', go: meals.id },
    { label: '🥤 المشروبات', go: drinks.id },
    { label: '🍰 الحلويات', go: sweets.id },
  ];
  [meals, drinks, sweets].forEach((c) => { c.go = done.id; c.shop!.moreGo = menu.id; });
  t.steps = [hello, menu, meals, drinks, sweets, done];
  return t;
}

const SIZES = (s: number | null, m: number | null, l: number | null, xl: number | null): ShopSize[] => [
  { label: 'S', stock: s },
  { label: 'M', stock: m },
  { label: 'L', stock: l },
  { label: 'XL', stock: xl },
];

function clothing(): ChatTemplate {
  const t = blankTemplate('متجر الملابس بالمقاسات والمخزون');
  const hello = newStep('msg');
  hello.text = `أهلًا ${CUSTOMER_NAME_TAG} 👋\nتسوّق أحدث الموديلات واختر مقاسك، ونوصل طلبك لحد بابك.`;
  hello.image = img('denimjacket');
  const menu = newStep('list');
  menu.text = 'اختر القسم:';
  menu.btnLabel = 'الأقسام';
  const pants = catalog('👖 البناطيل:', [
    item('جينز سليم فيت', 'قطن مرن، لون أزرق داكن', 149, 'jeans', null, SIZES(0, 5, 8, 2)),
    item('كارجو واسع', 'جيوب جانبية، قماش متين', 169, 'cargo', null, SIZES(3, 0, 6, 4)),
    item('شينو كلاسيك', 'مناسب للعمل والخروج', 129, 'chinos', null, SIZES(5, 7, 0, 0)),
  ]);
  const hoodies = catalog('🧥 الهوديز:', [
    item('هودي', 'قطن ثقيل مع قبعة', 189, 'hoodie', null, SIZES(4, 6, 6, 3)),
    item('هودي بسحّاب', 'سحّاب كامل وجيبان', 209, 'ziphoodie', null, SIZES(0, 2, 5, 1)),
  ]);
  const tees = catalog('👕 التيشيرتات:', [
    item('تيشيرت سادة', 'قطن 100%', 79, 'tshirt', null, SIZES(9, 9, 9, 4)),
    item('تيشيرت مطبوع', 'طباعة أمامية', 89, 'printed', null, SIZES(2, 4, 0, 3)),
  ]);
  const jackets = catalog('🧥 الجاكيتات:', [
    item('جاكيت جينز', 'جينز كلاسيك بأزرار', 249, 'denimjacket', null, SIZES(1, 3, 2, 0)),
    item('جاكيت بومبر', 'خفيف ومبطّن', 279, 'bomber', null, SIZES(0, 2, 3, 2)),
  ]);
  const done = checkout();
  menu.opts = [
    { label: 'البناطيل', go: pants.id },
    { label: 'الهوديز', go: hoodies.id },
    { label: 'التيشيرتات', go: tees.id },
    { label: 'الجاكيتات', go: jackets.id },
  ];
  [pants, hoodies, tees, jackets].forEach((c) => { c.go = done.id; c.shop!.moreGo = menu.id; });
  t.steps = [hello, menu, pants, hoodies, tees, jackets, done];
  return t;
}

export const STORE_TEMPLATES: StoreTemplate[] = [
  {
    key: 'restaurant',
    template: restaurant(),
    features: ['منيو بالصور (كاروسيل)', 'أقسام المنيو', 'سلة وكمية', 'الموقع والدفع', 'رقم طلب'],
    strip: ['burger', 'pizza', 'juice', 'cheesecake'].map(img),
  },
  {
    key: 'clothing',
    template: clothing(),
    features: ['أقسام المنتجات', 'كاروسيل بالمخزون', 'المقاسات المتاحة فقط', 'سلة وكمية', 'الموقع والدفع'],
    strip: ['jeans', 'hoodie', 'tshirt', 'denimjacket'].map(img),
  },
];

/** How the customer goes through a store template (stage wording). */
export const STORE_HOW = [
  'يرى العميل الأصناف ككاروسيل صور بالسعر والمخزون',
  'يختار المقاس المتوفر والكمية، ويضيف أكثر من صنف للسلة',
  'يرسل موقعه بضغطة ويختار الدفع عند الاستلام أو رابط الدفع',
  'يصله تأكيد برقم الطلب، ويصل الطلب كاملًا لفريقك',
];
