import type { BusinessSettings, Product } from '../types.ts';

export const INITIAL_ADMIN_EMAIL = 'mdamir87sk@gmail.com';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_royal_egg_feast_1796622681593.jpg';

export const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'omelette-1-egg',
    name: 'Omelette (1 Egg)',
    description:
      'Fluffy single-egg desi omelette folded hot with finely chopped onions, green chillies, fresh coriander, and house masala.',
    price: 20,
    category: 'Omelettes',
    imageUrl: '/src/assets/images/product_omelette_single_1796622681137.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: true,
    sortOrder: 1,
  },
  {
    id: 'omelette-2-eggs',
    name: 'Omelette (2 Eggs)',
    description:
      'Hearty double-egg royal masala omelette with golden crisp edges, diced onions, juicy tomatoes, green chillies, and cilantro.',
    price: 35,
    category: 'Omelettes',
    imageUrl: '/src/assets/images/product_omelette_double_1796622683787.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: true,
    sortOrder: 2,
  },
  {
    id: 'boiled-eggs-2-pieces',
    name: 'Boiled Eggs (2 Pieces)',
    description:
      'Two farm-fresh perfectly boiled eggs halved and seasoned with roasted jeera, kala namak, chaat masala, and fresh coriander.',
    price: 25,
    category: 'Boiled & Poached',
    imageUrl: '/src/assets/images/product_boiled_eggs_1796622683193.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: true,
    sortOrder: 3,
  },
  {
    id: 'anda-bhurji-2-eggs',
    name: 'Anda Bhurji (2 Eggs)',
    description:
      'Sizzling street-style desi scrambled eggs slow-tossed with caramelized onions, tomatoes, turmeric, and aromatic spices.',
    price: 40,
    category: 'Bhurji Specials',
    imageUrl: '/src/assets/images/product_anda_bhurji_1796622684777.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: true,
    sortOrder: 4,
  },
  {
    id: 'poach-2-eggs',
    name: 'Poach (2 Eggs)',
    description:
      'Two rich golden-yolk half-fry poached eggs with crisp spiced edges, finished with freshly cracked black pepper and herbs.',
    price: 35,
    category: 'Boiled & Poached',
    imageUrl: '/src/assets/images/product_poach_eggs_1796622683474.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: true,
    sortOrder: 5,
  },
  {
    id: 'poach-1-egg',
    name: 'Poach (1 Egg)',
    description:
      'Single glossy golden-yolk half-fry poached egg seared on a hot tawa with a sprinkle of black salt and chaat masala.',
    price: 20,
    category: 'Boiled & Poached',
    imageUrl: '/src/assets/images/product_poach_eggs_1796622683474.jpg',
    isAvailable: true,
    isSoldOut: false,
    isWeightBased: false,
    defaultWeightKg: 0,
    isFeatured: false,
    sortOrder: 6,
  },
];

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  businessName: 'Raja Anda Dukaan',
  taglineHindi: 'स्वाद ऐसा कि बार-बार खाने का मन करे!',
  taglineEnglish: 'Tasty • Healthy • Desi Swad',
  whatsappNumber: '+91 7634801373',
  phoneNumber: '+91 7634801373',
  address: 'Pani Tanki, Gaya, Bihar, India – 823002',
  openingTime: '07:00 AM',
  closingTime: '10:30 PM',
  isOpen: true,
  deliveryAvailable: true,
  deliveryCharge: 0,
  minimumOrderAmount: 0,
  estimatedDeliveryTime: '',
  deliveryZones: [],
  deliveryInstructions: '',
  codEnabled: true,
  phonePeQrImageUrl: '',
  upiScanInstructions:
    'Scan the official PhonePe Merchant QR using PhonePe, Google Pay, or Paytm, complete payment for the exact bill total, and enter your UTR / Transaction ID below.',
  weightChargeEnabled: true,
  weightChargePerKg: 5,
  notificationSoundEnabled: true,
};
