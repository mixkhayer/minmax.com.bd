export interface ProductPhotoItem {
  id: string;
  slug: string;
  src: string;
  titleEn: string;
  titleBn: string;
  captionEn: string;
  captionBn: string;
  specLabel: string;
  altEn: string;
  altBn: string;
  ctaPath: string;
  ctaLabelEn: string;
  ctaLabelBn: string;
}

/**
 * Verified documentary architectural product photographs served from /public/assets/products/.
 * All source images are 1200x896 (~4:3) with straight vertical geometry and safe outer margins.
 */
export const PRODUCT_PHOTO_GALLERY: ProductPhotoItem[] = [
  {
    id: 'selective-pallet-rack',
    slug: 'selective-pallet-rack',
    src: '/assets/products/selective-pallet-rack.jpg',
    titleEn: 'Selective Pallet Rack',
    titleBn: 'সিলেক্টিভ প্যালেট র‍্যাক',
    captionEn: 'Heavy-duty upright frames with steel-blue box beams and 100% direct pallet access.',
    captionBn: 'সরাসরি প্রতিটি প্যালেটে প্রবেশযোগ্য হেভি-ডিউটি আপরাইট ফ্রেম ও লোড বিম সিস্টেম।',
    specLabel: '1,500 – 4,000 kg / level',
    altEn: 'Heavy-duty selective pallet racking inside an industrial warehouse with navy upright frames and steel-blue load beams',
    altBn: 'নেভি আপরাইট ফ্রেম ও স্টিল-ব্লু লোড বিমসহ ইন্ডাস্ট্রিয়াল ওয়্যারহাউসে সিলেক্টিভ প্যালেট র‍্যাকিং',
    ctaPath: '/products/selective-pallet-rack',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
  {
    id: 'drive-in-pallet-rack',
    slug: 'drive-in-pallet-rack',
    src: '/assets/products/drive-in-rack.jpg',
    titleEn: 'Drive-In Pallet Rack',
    titleBn: 'ড্রাইভ-ইন প্যালেট র‍্যাক',
    captionEn: 'Symmetrical high-density steel lanes with floor guide rails for reach trucks and cold chains.',
    captionBn: 'ফ্লোর গাইড রেলসহ উচ্চ-ঘনত্বের গভীর লেন প্যালেট স্টোরেজ সিস্টেম।',
    specLabel: 'Up to 78% cube density',
    altEn: 'High-density drive-in pallet racking with symmetrical steel lanes, floor guide rails, and reach truck parked clear',
    altBn: 'ফ্লোর গাইড রেলসহ উচ্চ-ঘনত্বের ড্রাইভ-ইন প্যালেট র‍্যাকিং লেন',
    ctaPath: '/products/drive-in-pallet-rack',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
  {
    id: 'mezzanine-rack',
    slug: 'mezzanine-rack',
    src: '/assets/products/mezzanine-floor.jpg',
    titleEn: 'Steel Mezzanine Floor',
    titleBn: 'স্টিল মেজানাইন ফ্লোর',
    captionEn: 'Multi-tier structural platforms with bolted handrails, steel stairs, and perforated walkways.',
    captionBn: 'বোল্টেড হ্যান্ডরেইল, সিঁড়ি ও পারফোরেটেড ওয়াকওয়েসহ মাল্টি-টিয়ার মেজানাইন প্ল্যাটফর্ম।',
    specLabel: '350 – 1,000 kg / sqm',
    altEn: 'Multi-tier steel mezzanine floor and shelving installation with bolted handrails, stairs, and perforated walkways',
    altBn: 'বোল্টেড হ্যান্ডরেইল ও সিঁড়িসহ ইন্ডাস্ট্রিয়াল স্টিল মেজানাইন ফ্লোর',
    ctaPath: '/products/mezzanine-rack',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
  {
    id: 'cantilever-rack',
    slug: 'cantilever-rack',
    src: '/assets/products/cantilever-rack.jpg',
    titleEn: 'Cantilever Rack',
    titleBn: 'ক্যান্টিলিভার র‍্যাক',
    captionEn: 'Heavy anchored navy columns and unobstructed load arms for steel pipes and long structural stock.',
    captionBn: 'স্টিল পাইপ ও লম্বা স্ট্রাকচারাল মালামালের জন্য বোল্টেড কলাম ও ওপেন-ফ্রন্ট আর্ম।',
    specLabel: 'Long-span pipe & bar',
    altEn: 'Cantilever racking holding long-span steel pipes and structural profiles with bolted concrete anchors',
    altBn: 'স্টিল পাইপ ও লম্বা প্রোফাইল সংরক্ষণের জন্য ক্যান্টিলিভার র‍্যাকিং',
    ctaPath: '/products/cantilever-rack',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
  {
    id: 'longspan-rack',
    slug: 'longspan-rack',
    src: '/assets/products/longspan-shelving.jpg',
    titleEn: 'Longspan Shelving',
    titleBn: 'লংস্প্যান শেলভিং',
    captionEn: 'Medium-duty hand-loaded shelving rows engineered for bulky cartons, spare parts, and picking.',
    captionBn: 'কার্টন, স্পেয়ার পার্টস ও ম্যানুয়াল পিকিংয়ের জন্য মিডিয়াম-ডিউটি লংস্প্যান শেলভিং।',
    specLabel: '300 – 800 kg / level',
    altEn: 'Medium-duty longspan shelving rows in a distribution center holding unbranded cartons with navy and steel-blue uprights',
    altBn: 'ডিস্ট্রিবিউশন সেন্টারে কার্টনসহ মিডিয়াম-ডিউটি লংস্প্যান শেলভিং',
    ctaPath: '/products/longspan-rack',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
  {
    id: 'warehouse-accessories',
    slug: 'guard-rail',
    src: '/assets/products/warehouse-accessories.jpg',
    titleEn: 'Warehouse Accessories',
    titleBn: 'ওয়্যারহাউস অ্যাক্সেসরিজ',
    captionEn: 'Powder-coated upright column guards, wire mesh decking panels, steel pallets, and corner protectors.',
    captionBn: 'পাউডার-কোটেড কলাম গার্ড, ওয়্যার মেশ ডেকিং, স্টিল প্যালেট ও কর্নার প্রটেক্টর।',
    specLabel: 'Impact & deck protection',
    altEn: 'Warehouse steel accessories including upright column guards, wire mesh decking panels, steel pallets, and corner protectors',
    altBn: 'কলাম গার্ড, ওয়্যার মেশ ডেকিং, স্টিল প্যালেট ও কর্নার প্রটেক্টর',
    ctaPath: '/products/guard-rail',
    ctaLabelEn: 'Inspect Specs',
    ctaLabelBn: 'স্পেসিফিকেশন দেখুন',
  },
];

const PRODUCT_PHOTO_BY_SLUG: Record<string, ProductPhotoItem> = {
  'selective-pallet-rack': PRODUCT_PHOTO_GALLERY[0],
  'double-deep-pallet-rack': PRODUCT_PHOTO_GALLERY[0],
  'drive-in-pallet-rack': PRODUCT_PHOTO_GALLERY[1],
  'mezzanine-rack': PRODUCT_PHOTO_GALLERY[2],
  'rack-support-platform': PRODUCT_PHOTO_GALLERY[2],
  'cantilever-rack': PRODUCT_PHOTO_GALLERY[3],
  'longspan-rack': PRODUCT_PHOTO_GALLERY[4],
  'guard-rail': PRODUCT_PHOTO_GALLERY[5],
  'warehouse-accessories': PRODUCT_PHOTO_GALLERY[5],
};

export const FEATURED_CORE_PRODUCT_SLUGS = [
  'selective-pallet-rack',
  'drive-in-pallet-rack',
  'mezzanine-rack',
  'cantilever-rack',
  'longspan-rack',
  'guard-rail',
] as const;

export function getProductPhotoBySlug(slug?: string | null): ProductPhotoItem | undefined {
  if (!slug) return undefined;
  return PRODUCT_PHOTO_BY_SLUG[slug];
}

export function resolveProductPhotoUrl(slug?: string | null, fallbackUrl?: string | null): string | null {
  const matched = getProductPhotoBySlug(slug);
  if (matched) return matched.src;
  return fallbackUrl || null;
}
