export type SpiceWeight = '200g' | '500g' | 'combo';
export type OrderStatus = 'pending' | 'shipped' | 'delivered';

export interface SpiceProduct {
  id: string;
  nameBn: string;
  nameEn: string;
  origin: string;
  category: 'daily' | 'special';
  description: string;
  image: string;
  imageAlt: string;
  accentBg: string;
  price200: number;
  price500?: number;
  isCombo?: boolean;
}

export interface CartItem {
  productId: string;
  nameBn: string;
  nameEn: string;
  weight: SpiceWeight;
  weightLabel: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface OrderFeedback {
  rating: number;
  review: string;
  submittedAt: string;
}

export interface OrderRecord {
  orderId: string;
  receiptNumber?: string;
  customerName: string;
  phone: string;
  address: string;
  deliveryNotes?: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  paymentStatus?: 'paid' | 'cod_due';
  transactionId?: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
  createdAtTs?: number;
  status?: OrderStatus;
  tags?: string[];
  feedback?: OrderFeedback;
}

export const MAX_ORDER_TAGS = 8;
export const MAX_TAG_LENGTH = 24;
export const MAX_FEEDBACK_LENGTH = 300;

export const PRESET_ORDER_TAGS: readonly string[] = [
  'Gift',
  'Urgent',
  'Regular',
  'VIP',
];

export function sanitizeOrderTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of rawTags) {
    if (typeof raw !== 'string') continue;
    const normalized = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(normalized);
    if (cleaned.length >= MAX_ORDER_TAGS) break;
  }

  return cleaned;
}

export const HERO_IMAGE = '/src/assets/images/hero_bengali_spices_1796023855409.jpg';

export const SPICE_PRODUCTS: SpiceProduct[] = [
  {
    id: 'turmeric',
    nameBn: 'হলুদ গুঁড়া',
    nameEn: 'Turmeric',
    origin: 'খাগড়াছড়ির পাহাড়ি হলুদ',
    category: 'daily',
    description: 'উচ্চ কারকিউমিন সমৃদ্ধ, কৃত্রিম রঙ ও কেমিক্যাল মুক্ত খাঁটি গুঁড়া।',
    image: '/src/assets/images/spice_turmeric_powder_1796023856453.jpg',
    imageAlt: 'মাটির বাটিতে খাগড়াছড়ির পাহাড়ি খাঁটি হলুদ গুঁড়া ও কাঁচা হলুদ',
    accentBg: 'from-amber-100 to-orange-50',
    price200: 140,
    price500: 320,
  },
  {
    id: 'chili',
    nameBn: 'মরিচ গুঁড়া',
    nameEn: 'Chili',
    origin: 'বগুড়ার ঝাল মরিচ',
    category: 'daily',
    description: 'বাছাইকৃত বোঁটাহীন রোদে শুকানো মরিচ, প্রাকৃতিক ঝাল ও গাঢ় রঙ।',
    image: '/src/assets/images/spice_chili_powder_1796023855279.jpg',
    imageAlt: 'সিরামিক বাটিতে বগুড়ার শুকনো মরিচের খাঁটি গুঁড়া',
    accentBg: 'from-red-100 to-orange-50',
    price200: 160,
    price500: 370,
  },
  {
    id: 'coriander',
    nameBn: 'ধনিয়া গুঁড়া',
    nameEn: 'Coriander',
    origin: 'পাবনার সতেজ ধনিয়া',
    category: 'daily',
    description: 'হালকা টেলে গুঁড়া করা সতেজ ধনিয়া, তরকারিতে আনে অপূর্ব সুবাস।',
    image: '/src/assets/images/spice_coriander_powder_1796023856416.jpg',
    imageAlt: 'কাঠের বাটিতে সদ্য পেষা ধনিয়া গুঁড়া ও আস্ত ধনিয়া',
    accentBg: 'from-stone-200 to-amber-50',
    price200: 120,
    price500: 280,
  },
  {
    id: 'cumin',
    nameBn: 'জিরা গুঁড়া',
    nameEn: 'Cumin',
    origin: 'বাছাইকৃত ভাজা জিরা',
    category: 'daily',
    description: 'ধুলোবালি মুক্ত পরিষ্কার জিরা থেকে তৈরি খাঁটি ও সুগন্ধি গুঁড়া।',
    image: '/src/assets/images/spice_cumin_powder_1796023856074.jpg',
    imageAlt: 'পিতলের বাটিতে ভাজা জিরা গুঁড়া ও আস্ত জিরা',
    accentBg: 'from-amber-200/70 to-stone-100',
    price200: 260,
    price500: 620,
  },
  {
    id: 'garam-masala',
    nameBn: 'শাহী গরম মসলা',
    nameEn: 'Garam Masala',
    origin: 'এলাচ, দারুচিনি ও লবঙ্গের ব্লেন্ড',
    category: 'special',
    description: 'মাংস, বিরিয়ানি ও রোস্টের জন্য ঘরোয়া রেসিপিতে তৈরি ঐতিহ্যবাহী গরম মসলা।',
    image: '/src/assets/images/spice_garam_masala_1796023857065.jpg',
    imageAlt: 'পিতলের বাটিতে শাহী গরম মসলা ও আস্ত এলাচ দারুচিনি',
    accentBg: 'from-orange-100 to-amber-50',
    price200: 310,
    price500: 730,
  },
  {
    id: 'black-pepper',
    nameBn: 'কালো গোলমরিচ গুঁড়া',
    nameEn: 'Black Pepper',
    origin: 'পাহাড়ি বাগানের গোলমরিচ',
    category: 'special',
    description: 'ঝাঁঝালো ও তীব্র সুবাসযুক্ত খাঁটি কালো গোলমরিচ, স্যুপ ও ভুনার জন্য সেরা।',
    image: '/src/assets/images/hero_bengali_spices_1796023855409.jpg',
    imageAlt: 'পিতলের বাটিতে আস্ত ও গুঁড়া কালো গোলমরিচ ও দেশি মসলা',
    accentBg: 'from-stone-200 to-stone-100',
    price200: 290,
    price500: 680,
  },
  {
    id: 'family-combo',
    nameBn: 'ফ্যামিলি কম্বো প্যাক',
    nameEn: 'Family Combo (6 Spices)',
    origin: '৬টি মসলা (২০০ গ্রাম করে মোট ১.২ কেজি)',
    category: 'special',
    description: 'হলুদ, মরিচ, ধনিয়া, জিরা, শাহী গরম মসলা ও গোলমরিচ—এক প্যাকেটে পুরো মাসের বাজার।',
    image: '/src/assets/images/hero_bengali_spices_1796023855409.jpg',
    imageAlt: 'বাংলার ৬টি খাঁটি মসলার ফ্যামিলি কম্বো প্যাক',
    accentBg: 'from-amber-100 to-emerald-50',
    price200: 1200,
    isCombo: true,
  },
];

export const WHY_CHOOSE_US = [
  {
    id: 'pure',
    title: '১০০% ভেজালমুক্ত',
    description: 'কোনো ধরনের কৃত্রিম রঙ, প্রিজারভেটিভ বা ভুসি ছাড়াই সম্পূর্ণ বিশুদ্ধ মসলার নিশ্চয়তা।',
    icon: 'shield' as const,
    tone: 'bg-tertiary-fixed text-on-tertiary-fixed',
  },
  {
    id: 'farm',
    title: 'সরাসরি বাগান থেকে সংগৃহীত',
    description: 'দেশের সেরা মসলা উৎপাদনকারী অঞ্চলের কৃষকদের কাছ থেকে সরাসরি সতেজ ফসল সংগ্রহ।',
    icon: 'sprout' as const,
    tone: 'bg-primary-fixed text-on-primary-fixed',
  },
  {
    id: 'packaging',
    title: 'স্বাস্থ্যসম্মত প্যাকেজিং',
    description: 'ফুড-গ্রেড এয়ারটাইট জিপার পাউচ যা মসলার প্রাকৃতিক ঘ্রাণ ও সতেজতা দীর্ঘদিন ধরে রাখে।',
    icon: 'package' as const,
    tone: 'bg-secondary-fixed text-on-secondary-fixed',
  },
  {
    id: 'delivery',
    title: 'সারাদেশে হোম ডেলিভারি',
    description: 'ঢাকা ও সারাদেশের যেকোনো প্রান্তে দ্রুততম সময়ে ক্যাশ অন ডেলিভারি সুবিধা।',
    icon: 'truck' as const,
    tone: 'bg-primary-fixed text-on-primary-fixed',
  },
];

export const CUSTOMER_REVIEWS = [
  {
    id: 'r1',
    name: 'ফারহানা আক্তার',
    location: 'ধানমন্ডি, ঢাকা',
    initial: 'ফ',
    tone: 'bg-primary-fixed text-on-primary-fixed',
    quote:
      'হলুদ আর মরিচের গুঁড়ার ঘ্রাণ একদম মায়ের হাতের পাটায় বাটা মসলার মতো। প্যাকেট খোলার সাথে সাথেই বোঝা যায় কোনো ভেজাল নেই।',
  },
  {
    id: 'r2',
    name: 'তানভীর আহমেদ',
    location: 'নাসিরাবাদ, চট্টগ্রাম',
    initial: 'ত',
    tone: 'bg-tertiary-fixed text-on-tertiary-fixed',
    quote:
      'শাহী গরম মসলা দিয়ে মাংস রান্না করে পরিবারের সবাই খুব প্রশংসা করেছে। ডেলিভারিও পেয়েছি মাত্র ২ দিনের মধ্যে। অসংখ্য ধন্যবাদ।',
  },
  {
    id: 'r3',
    name: 'নুসরাত জাহান',
    location: 'উত্তরা, ঢাকা',
    initial: 'ন',
    tone: 'bg-secondary-fixed text-on-secondary-fixed',
    quote:
      'বাজারের খোলা মসলায় সবসময় ভয় থাকতো। খাঁটি মসলার জিরা আর ধনিয়া গুঁড়া ব্যবহার করে আমি পুরোপুরি নিশ্চিন্ত।',
  },
];

const BENGALI_DIGITS: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[digit] ?? digit);
}

const ENGLISH_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toEnglishDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => ENGLISH_DIGITS[digit] ?? digit);
}

export function formatBdt(amount: number): string {
  const formatted = amount.toLocaleString('en-US');
  return `৳${toBengaliDigits(formatted)}`;
}

export function getWeightLabel(weight: SpiceWeight): string {
  if (weight === '500g') return '৫০০ গ্রাম';
  if (weight === 'combo') return 'কম্বো (১.২ কেজি)';
  return '২০০ গ্রাম';
}

const STATUS_RANK: Record<OrderStatus, number> = {
  pending: 0,
  shipped: 1,
  delivered: 2,
};

export function resolveMockOrderStatus(
  order: OrderRecord,
  index: number,
  nowMs: number,
): OrderStatus {
  let timeDerived: OrderStatus;

  if (typeof order.createdAtTs === 'number') {
    const elapsedSeconds = Math.max(0, (nowMs - order.createdAtTs) / 1000);
    if (elapsedSeconds >= 120) {
      timeDerived = 'delivered';
    } else if (elapsedSeconds >= 45) {
      timeDerived = 'shipped';
    } else {
      timeDerived = 'pending';
    }
  } else {
    timeDerived =
      index === 0 ? 'pending' : index === 1 ? 'shipped' : 'delivered';
  }

  if (!order.status) return timeDerived;
  return STATUS_RANK[order.status] >= STATUS_RANK[timeDerived]
    ? order.status
    : timeDerived;
}

export function getNextOrderStatus(current: OrderStatus): OrderStatus | null {
  if (current === 'pending') return 'shipped';
  if (current === 'shipped') return 'delivered';
  return null;
}
