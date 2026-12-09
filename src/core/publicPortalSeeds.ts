import {
  BrochureAsset,
  CustomerComplaint,
  IndustrySectorItem,
  ManufacturingStageItem,
  NewsUpdateItem,
  SiteSettings,
  StorageSolutionItem,
} from './types';

export const DEFAULT_SITE_SETTINGS_EXTENSION: Partial<SiteSettings> = {
  monthlyCapacityTons: '420+ Tons / mo',
  factoryFloorAreaSqft: '48,000 sq. ft. (Hotapara, Gazipur)',
  cncLinesCount: '4 Roll-Forming & CNC Press Brake Lines',
  powderCoatingSpec: '7-Tank Chemical Pre-Treatment · 65–85 µm Epoxy-Polyester',
  aboutMissionEn:
    'Engineer precision, ISO 9001:2015 compliant steel storage and industrial systems in Bangladesh that multiply usable warehouse volume while safeguarding people and inventory.',
  aboutMissionBn:
    'বাংলাদেশে আইএসও ৯০০১:২০১৫ মানসম্মত নিখুঁত স্টিল স্টোরেজ ও ইন্ডাস্ট্রিয়াল সিস্টেম উৎপাদন করে গুদামের ধারণক্ষমতা ও কর্মস্থলের নিরাপত্তা সর্বোচ্চ পর্যায়ে উন্নীত করা।',
  aboutVisionEn:
    'To be South Asia’s most trusted structural storage partner—connecting Gazipur precision fabrication with real-time ERP traceability across every bay installed.',
  aboutVisionBn:
    'গাজীপুরের আধুনিক উৎপাদন ব্যবস্থা ও ইআরপি-নিয়ন্ত্রিত মান ব্যবস্থাপনার মাধ্যমে দক্ষিণ এশিয়ার সবচেয়ে নির্ভরযোগ্য স্টোরেজ সমাধানদাতা হয়ে ওঠা।',
  engineeringStandardsEn:
    'Beams engineered to L/200 max deflection at working load, 1.65× structural upright buckling safety factor, and HILTI/anchor-grade slab bolting checks.',
  engineeringStandardsBn:
    'কার্যকরী লোডে L/২০০ সর্বোচ্চ ডিফ্লেকশন সীমা, ১.৬৫ গুণ স্ট্রাকচারাল সেফটি ফ্যাক্টর এবং ফ্লোর স্ল্যাব অ্যাঙ্করিং যাচাইসহ প্রকৌশল নকশা।',
  qualityPolicyEn:
    'Zero uninspected steel coils enter roll forming. Every batch passes heat-number verification, ultrasonic/visual MIG weld checks, 7-tank phosphating pH balance, and dry film thickness gauging.',
  qualityPolicyBn:
    'প্রতিটি স্টিল কয়েল হিট-নম্বর যাচাই, ওয়েল্ডিং পরিদর্শন, ৭-ট্যাংক প্রি-ট্রিটমেন্ট এবং ড্রাই ফিল্ম থিকনেস পরীক্ষার পরই সরবরাহ করা হয়।',
  complaintSlaHours: 24,
  consultationSlots: ['10:00 AM – 11:00 AM', '12:00 PM – 01:00 PM', '03:00 PM – 04:00 PM', '04:30 PM – 05:30 PM'],
  showNewsSection: true,
  showBrochuresPage: true,
  showConsultationBooking: true,
  showComplaintsPortal: true,
};

export function createSeedNewsUpdates(now: string): NewsUpdateItem[] {
  return [
    {
      id: 'news-001',
      slug: 'gazipur-roll-forming-line-expansion-2026',
      titleEn: 'Hotapara Gazipur Plant Commissions High-Speed 90x70mm Omega Upright Roll-Forming Line',
      titleBn: 'হোতাপাড়া গাজীপুর কারখানায় নতুন হাই-স্পিড ওমেগা আপরাইট রোল-ফর্মিং লাইন চালু',
      category: 'Factory Milestone',
      summaryEn:
        'New servo-punched roll-forming capability increases heavy pallet upright capacity by 35% with 50mm & 75mm pitch repeatability.',
      summaryBn:
        'নতুন সার্ভো-পাঞ্চড রোল-ফর্মিং লাইন হেভি প্যালেট আপরাইটের উৎপাদন ক্ষমতা ৩৫% বৃদ্ধি করেছে।',
      bodyEn:
        'MinMax Rack Industry Ltd. has commissioned an automated cold-roll forming line dedicated to 1.8mm–2.5mm high-tensile CRCA pallet uprights. Integrated ERP QR travelers now track every coil batch from slitting through 7-tank electrostatic powder coating.',
      bodyBn:
        'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড ১.৮–২.৫ মিমি উচ্চ-শক্তির সিআরসিএ স্টিলের আপরাইট উৎপাদনের জন্য স্বয়ংক্রিয় রোল-ফর্মিং লাইন চালু করেছে, যা ইআরপি কিউআর ট্রেসেবিলিটির সাথে সরাসরি যুক্ত।',
      publishedAt: '2026-12-04',
      featured: true,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'news-002',
      slug: 'chattogram-cold-chain-pallet-handover',
      titleEn: 'Turnkey 3,200 Pallet Position Cold-Chain Depot Handed Over in Chattogram',
      titleBn: 'চট্টগ্রামে ৩,২০০ প্যালেট পজিশন কোল্ড-চেইন ডিপো প্রকল্প হস্তান্তর সম্পন্ন',
      category: 'Project Handover',
      summaryEn:
        'Zero-downtime installation completed in 19 working days with anti-corrosion zinc-rich primer finish and aisle guard rails.',
      summaryBn:
        'অ্যান্টি-করোশন জিঙ্ক-সমৃদ্ধ কোটিং ও সেফটি গার্ড রেলসহ ১৯ কর্মদিবসে ইনস্টলেশন সম্পন্ন হয়েছে।',
      bodyEn:
        'Our field engineering crew completed laser plumb alignment, wedge floor anchoring, and safe working load signage across 6 cold chambers operating at -22°C.',
      bodyBn:
        'আমাদের ফিল্ড ইঞ্জিনিয়ারিং দল মাইনাস ২২ ডিগ্রি সেলসিয়াস তাপমাত্রার ৬টি চেম্বারে লেজার অ্যালাইনমেন্ট ও সেফটি লোড-সাইনেজসহ প্রকল্পটি হস্তান্তর করেছে।',
      publishedAt: '2026-11-22',
      featured: false,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'news-003',
      slug: 'dhaka-logistics-automation-expo-2026',
      titleEn: 'MinMax Family Showcases Modular Mezzanine & QR Inventory ERP at Dhaka Logistics Summit',
      titleBn: 'ঢাকা লজিস্টিকস সামিটে মিনম্যাক্স ফ্যামিলির মডুলার মেজানাইন ও কিউআর ইআরপি প্রদর্শনী',
      category: 'Trade Fair',
      summaryEn:
        'Live demonstrations of instant structural BOM sizing and Gazipur factory production tracking drew over 180 warehouse directors.',
      summaryBn:
        'লাইভ বিওএম ক্যালকুলেটর ও কারখানা উৎপাদন ট্র্যাকিং প্রদর্শনীতে ১৮০+ ওয়্যারহাউস পরিচালক অংশ নেন।',
      bodyEn:
        'Operations leaders from RMG, pharmaceuticals, and 3PL logistics tested live deflection sizing and scheduled site surveys across Gazipur, Savar, and Cumilla EPZ.',
      bodyBn:
        'গার্মেন্টস, ফার্মা ও ৩পিএল খাতের প্রতিনিধিরা সরাসরি ডিফ্লেকশন ক্যালকুলেশন পরীক্ষা করেন এবং সাইট সার্ভের বুকিং সম্পন্ন করেন।',
      publishedAt: '2026-11-10',
      featured: false,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
  ];
}

export function createSeedStorageSolutions(now: string): StorageSolutionItem[] {
  return [
    {
      id: 'sol-001',
      slug: 'high-bay-selective-pallet-systems',
      titleEn: 'High-Bay Selective Pallet Racking',
      titleBn: 'হাই-বে সিলেক্টিভ প্যালেট র‍্যাকিং',
      summaryEn:
        '100% direct SKU selectivity up to 11.5m vertical height with adjustable box beams, safety lock pins, and aisle column guards.',
      summaryBn:
        '১১.৫ মিটার উচ্চতা পর্যন্ত প্রতিটি প্যালেটে সরাসরি অ্যাক্সেস ও অ্যাডজাস্টেবল বিম সুবিধা।',
      idealForEn: '3PL Distribution Hubs, Export RMG Cartons, FMCG Depots',
      idealForBn: '৩পিএল ডিস্ট্রিবিউশন, রপ্তানি গার্মেন্টস ও এফএমসিজি গুদাম',
      loadRangeLabel: '1,500 – 4,000 kg / level',
      spaceGainLabel: '+160% – +220% volume gain',
      linkedProductSlug: 'selective-pallet-rack',
      order: 1,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'sol-002',
      slug: 'multi-tier-mezzanine-platforms',
      titleEn: 'Rack-Supported Mezzanine & Multi-Tier Decks',
      titleBn: 'র‍্যাক-সাপোর্টেড মেজানাইন ও মাল্টি-টিয়ার ডেক',
      summaryEn:
        'Double or triple usable warehouse floor footprint using structural uprights, chequered steel decking, staircases, and pallet gates.',
      summaryBn:
        'চেকার্ড স্টিল ডেকিং ও সেফটি রেলিংসহ গুদামের ভেতরেই দ্বিগুণ বা তিনগুণ কার্যকর তলা তৈরি।',
      idealForEn: 'E-Commerce Fulfillment, Spare Parts, Accessories Packing Floors',
      idealForBn: 'ই-কমার্স ফুলফিলমেন্ট, স্পেয়ার পার্টস ও অ্যাক্সেসরিজ ফ্লোর',
      loadRangeLabel: '350 – 1,000 kg / sqm',
      spaceGainLabel: '2.0× – 3.0× usable floor',
      linkedProductSlug: 'mezzanine-rack',
      order: 2,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'sol-003',
      slug: 'dense-cold-chain-drive-in',
      titleEn: 'Dense Cold-Chain Drive-In & Double-Deep Lanes',
      titleBn: 'কোল্ড-চেইন ড্রাইভ-ইন ও ডাবল-ডিপ সিস্টেম',
      summaryEn:
        'Maximize cubic freezer utilization by cutting forklift aisle footprint up to 40% with galvanized or low-temp coated rails.',
      summaryBn:
        'ফর্কলিফট আইল কমিয়ে কোল্ড স্টোরেজের কিউবিক স্পেসের সর্বোচ্চ ব্যবহার নিশ্চিত করা।',
      idealForEn: 'Agro Cold Storage, Frozen Foods, Beverage & Batch Manufacturing',
      idealForBn: 'এগ্রো কোল্ড স্টোরেজ, ফ্রোজেন ফুড ও বেভারেজ কারখানা',
      loadRangeLabel: '1,500 – 3,500 kg / bay',
      spaceGainLabel: 'Up to 78% cube density',
      linkedProductSlug: 'drive-in-pallet-rack',
      order: 3,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'sol-004',
      slug: 'longspan-industrial-and-lab-systems',
      titleEn: 'Longspan Hand-Loaded Shelving, Guard Rails & Lab Systems',
      titleBn: 'লংসপ্যান শেলভিং, গার্ড রেল ও ল্যাব ফার্নিচার সিস্টেম',
      summaryEn:
        'Ergonomic picking shelves, SS-304 cleanroom tables, RMG cutting tables, and forklift impact safety barriers.',
      summaryBn:
        'ম্যানুয়াল পিকিং শেলভিং, এসএস-৩০৪ ল্যাব টেবিল, গার্মেন্টস কাটিং টেবিল ও সেফটি গার্ড রেল।',
      idealForEn: 'Pharmaceutical QC Labs, Garment Floors, Hospital & Bank Archives',
      idealForBn: 'ফার্মাসিউটিক্যাল ল্যাব, গার্মেন্টস ফ্লোর ও হাসপাতাল আর্কাইভ',
      loadRangeLabel: '150 – 800 kg / shelf',
      spaceGainLabel: 'Fast pick + OSHA impact safety',
      linkedProductSlug: 'longspan-rack',
      order: 4,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
  ];
}

export function createSeedIndustrySectors(now: string): IndustrySectorItem[] {
  return [
    {
      id: 'ind-001',
      slug: 'rmg-textile-accessories',
      nameEn: 'RMG, Textile & Garments Accessories',
      nameBn: 'গার্মেন্টস, টেক্সটাইল ও অ্যাক্সেসরিজ',
      detailEn:
        'Fabric roll pallet racks, carton mezzanine tiers, inspection tables, and export packing floor workflows engineered for Savar, Gazipur, and Narayanganj plants.',
      detailBn:
        'সাভার, গাজীপুর ও নারায়ণগঞ্জের কারখানার জন্য ফ্যাব্রিক রোল র‍্যাক, মেজানাইন ও কাটিং-প্যাকিং টেবিল।',
      recommendedSystems: 'Selective Pallet Rack · Mezzanine Platform · Garments Furniture',
      loadProfile: '500 – 2,500 kg / level',
      order: 1,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'ind-002',
      slug: 'pharmaceuticals-cold-chain',
      nameEn: 'Pharmaceuticals, Healthcare & Cold Chain',
      nameBn: 'ফার্মাসিউটিক্যালস, হেলথকেয়ার ও কোল্ড চেইন',
      detailEn:
        'SS-304 hygienic cleanroom workbenches, FIFO batch shelving, and anti-corrosion racks built for GMP depots and temperature-controlled freezers.',
      detailBn:
        'জিএমপি ডিপো ও কোল্ড স্টোরেজের জন্য এসএস-৩০৪ ক্লিনরুম টেবিল এবং অ্যান্টি-করোশন র‍্যাক।',
      recommendedSystems: 'Drive-In Freezer Rack · Longspan Shelving · SS-304 Lab Tables',
      loadProfile: '300 – 2,000 kg / level',
      order: 2,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'ind-003',
      slug: 'logistics-3pl-ecommerce',
      nameEn: '3PL Logistics Hubs & E-Commerce Fulfillment',
      nameBn: '৩পিএল লজিস্টিকস হাব ও ই-কমার্স ফুলফিলমেন্ট',
      detailEn:
        'High-bay reach-truck aisles, fast-pick multi-tier shelving, and aisle impact guard rails for rapid order turnover.',
      detailBn:
        'দ্রুত অর্ডার প্রসেসিংয়ের জন্য হাই-বে র‍্যাক, মাল্টি-টিয়ার পিকিং শেলফ ও ফর্কলিফট গার্ড রেল।',
      recommendedSystems: 'Selective Pallet Rack · Double-Deep · Heavy Guard Rails',
      loadProfile: '1,500 – 4,000 kg / level',
      order: 3,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'ind-004',
      slug: 'fmcg-agro-beverage',
      nameEn: 'FMCG, Agro Processing & Beverage Plants',
      nameBn: 'এফএমসিজি, এগ্রো ও বেভারেজ শিল্প',
      detailEn:
        'High-throughput pallet lanes and heavy anchor footplates supporting continuous forklift loading and seasonal inventory peaks.',
      detailBn:
        'নিরবচ্ছিন্ন ফর্কলিফট লোডিং ও মৌসুমি স্টক ব্যবস্থাপনার জন্য হেভি-ডিউটি প্যালেট লেন।',
      recommendedSystems: 'Double-Deep Pallet Rack · Drive-In Rack · Column Guards',
      loadProfile: '2,000 – 3,500 kg / level',
      order: 4,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'ind-005',
      slug: 'automotive-steel-hardware',
      nameEn: 'Automotive, Engineering & Die-Mold Depots',
      nameBn: 'অটোমোটিভ, প্রকৌশল ও ডাই-মোল্ড ডিপো',
      detailEn:
        'Heavy die-mold drawer racks, cantilever long-bar racks, and reinforced workbenches for high point loads.',
      detailBn:
        'ভারী ডাই-মোল্ড র‍্যাক, লম্বা পাইপ/বার র‍্যাক এবং হেভি ইন্ডাস্ট্রিয়াল ওয়ার্কবেঞ্চ।',
      recommendedSystems: 'Rack Support Platform · Heavy Workbenches · Longspan Rack',
      loadProfile: '800 – 4,000 kg / bay',
      order: 5,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'ind-006',
      slug: 'banks-hospitals-archives',
      nameEn: 'Banks, Corporates & Institutional Archives',
      nameBn: 'ব্যাংক, কর্পোরেট ও প্রাতিষ্ঠানিক আর্কাইভ',
      detailEn:
        'Bolt-free slotted angle shelving, lockable file vaults, and hospital SS utility furniture across Bangladesh.',
      detailBn:
        'নথিপত্র সংরক্ষণের জন্য স্লটেড অ্যাঙ্গেল শেলভিং, লকার ও হাসপাতালের স্টেইনলেস স্টিল ফার্নিচার।',
      recommendedSystems: 'Slotted Angle Rack · Island Gondola · Institutional Furniture',
      loadProfile: '80 – 300 kg / shelf',
      order: 6,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
  ];
}

export function createSeedManufacturingStages(): ManufacturingStageItem[] {
  return [
    {
      id: 'mfg-01',
      step: '01',
      nameEn: 'CRCA & HR Steel Coil Inspection & Slitting',
      nameBn: 'স্টিল কয়েল মান পরীক্ষা ও স্লিটিং',
      detailEn: 'Verified mill test coils sheared to exact structural strip tolerances with heat-batch QR tagging.',
      detailBn: 'হিট-ব্যাচ কিউআর ট্যাগসহ নির্ধারিত পুরুত্ব ও মাপে স্টিল কয়েল স্লিটিং।',
      qcCheckpoint: 'Micrometer gauge & yield certificate check',
      order: 1,
      publishedToWeb: true,
    },
    {
      id: 'mfg-02',
      step: '02',
      nameEn: 'CNC Servo Punching & Cold Roll Forming',
      nameBn: 'সিএনসি পাঞ্চিং ও কোল্ড রোল-ফর্মিং',
      detailEn: 'Multi-pass cold roll forming of 90×70mm uprights and interlocking box beams at 50mm/75mm pitch.',
      detailBn: '৯০×৭০ মিমি আপরাইট এবং বক্স বিমের নিখুঁত রোল-ফর্মিং ও পাঞ্চিং।',
      qcCheckpoint: 'Pitch vernier & profile twist tolerance check',
      order: 2,
      publishedToWeb: true,
    },
    {
      id: 'mfg-03',
      step: '03',
      nameEn: 'Jig-Aligned MIG / CO₂ Structural Welding',
      nameBn: 'জিগ-অ্যালাইনড এমআইজি ওয়েল্ডিং',
      detailEn: 'Precision fixture welding of 4-claw beam end-connectors, footplates, and bracing gussets.',
      detailBn: 'বিম কানেক্টর ও বেস প্লেটের মজবুত ও নিখুঁত ওয়েল্ডিং।',
      qcCheckpoint: 'Weld penetration & squareness fixture check',
      order: 3,
      publishedToWeb: true,
    },
    {
      id: 'mfg-04',
      step: '04',
      nameEn: '7-Tank Chemical Pre-Treatment Line',
      nameBn: '৭-ট্যাংক রাসায়নিক প্রি-ট্রিটমেন্ট',
      detailEn: 'Sequential degreasing, acid pickling, water rinsing, zinc phosphating, and passivation for rust immunity.',
      detailBn: 'মরিচা প্রতিরোধে ডিগ্রিজিং, পিকলিং ও জিঙ্ক ফসফেটিং প্রক্রিয়া।',
      qcCheckpoint: 'Bath titration & pH log per shift',
      order: 4,
      publishedToWeb: true,
    },
    {
      id: 'mfg-05',
      step: '05',
      nameEn: 'Electrostatic Powder Coating & Curing Oven',
      nameBn: 'ইলেকট্রোস্ট্যাটিক পাউডার কোটিং ও ওভেন কিউরিং',
      detailEn: 'Epoxy-polyester industrial RAL finish cured at 200°C for high abrasion and chip resistance.',
      detailBn: '২০০° সে. তাপমাত্রায় কিউরড দীর্ঘস্থায়ী ইন্ডাস্ট্রিয়াল পাউডার কোটিং।',
      qcCheckpoint: 'DFT micron check (65–85 µm) & cross-hatch adhesion',
      order: 5,
      publishedToWeb: true,
    },
    {
      id: 'mfg-06',
      step: '06',
      nameEn: 'Final QA, Load Plaque Prep & Export Crating',
      nameBn: 'ফাইনাল কিউএ ও রপ্তানি-মান প্যাকেজিং',
      detailEn: 'Batch bundle strapping, QR traveler sign-off, anchor kits packing, and dispatch release.',
      detailBn: 'কিউআর ট্রাভেলার স্বাক্ষর, অ্যাংকর কিট ও নিরাপদ ডিসপ্যাচ প্যাকেজিং।',
      qcCheckpoint: 'ISO 9001:2015 dispatch sign-off sheet',
      order: 6,
      publishedToWeb: true,
    },
  ];
}

export function createSeedBrochures(now: string): BrochureAsset[] {
  return [
    {
      id: 'bro-001',
      code: 'MM-BRO-CORP-2026',
      titleEn: 'MinMax Family Corporate Profile & Capabilities Pack (2026)',
      titleBn: 'মিনম্যাক্স ফ্যামিলি কর্পোরেট প্রোফাইল ও সক্ষমতা পুস্তিকা (২০২৬)',
      category: 'Corporate Profile',
      summaryEn:
        'Complete company overview covering Gazipur Plant, 1,600+ completed installations, group concerns, and ISO 9001:2015 workflow.',
      summaryBn:
        'গাজীপুর কারখানা, ১,৬০০+ সম্পন্ন প্রকল্প ও আইএসও মান ব্যবস্থাপনার সম্পূর্ণ বিবরণী।',
      version: 'v2026.2',
      fileSizeLabel: '1.8 MB (PDF Spec)',
      fileDataUrl: null,
      fileName: 'MinMax-Family-Corporate-Brochure-2026.pdf',
      downloadCount: 84,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'bro-002',
      code: 'MM-BRO-PALLET-2026',
      titleEn: 'Heavy-Duty Selective, Double-Deep & Drive-In Pallet Rack Catalog',
      titleBn: 'হেভি-ডিউটি প্যালেট র‍্যাকিং সিস্টেম ক্যাটালগ',
      category: 'Product Catalog',
      summaryEn:
        'Upright section profiles (90×70mm), beam load tables, aisle clearance tables, and anchor bolt schedules.',
      summaryBn:
        'আপরাইট সেকশন, বিম লোড চার্ট ও ফর্কলিফট আইল মাপের প্রযুক্তিগত নির্দেশিকা।',
      version: 'v2026.1',
      fileSizeLabel: '2.4 MB (PDF Spec)',
      fileDataUrl: null,
      fileName: 'MinMax-Pallet-Racking-Catalog.pdf',
      downloadCount: 119,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'bro-003',
      code: 'MM-BRO-MEZZ-2026',
      titleEn: 'Structural Mezzanine Floor & Multi-Tier Engineering Guide',
      titleBn: 'মেজানাইন ফ্লোর ও মাল্টি-টিয়ার ইঞ্জিনিয়ারিং গাইড',
      category: 'Engineering Spec',
      summaryEn:
        'Floor decking options (chequered plate, GI perforated, heavy board), column grids, and staircase safety guidelines.',
      summaryBn:
        'মেজানাইন ডেকিং, কলাম গ্রিড ও সিঁড়ি নিরাপত্তার কারিগরি স্পেসিফিকেশন।',
      version: 'v2026.1',
      fileSizeLabel: '1.5 MB (PDF Spec)',
      fileDataUrl: null,
      fileName: 'MinMax-Mezzanine-Engineering-Guide.pdf',
      downloadCount: 62,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
    {
      id: 'bro-004',
      code: 'MM-BRO-QC-2026',
      titleEn: 'ISO 9001:2015 Powder Coating & SEMA Rack Safety Audit Checklist',
      titleBn: 'আইএসও ৯০০১:২০১৫ কোটিং ও র‍্যাক সেফটি অডিট চেকলিস্ট',
      category: 'Safety & QC',
      summaryEn:
        'Pre-treatment specifications, DFT thickness acceptance limits, and annual warehouse rack impact inspection form.',
      summaryBn:
        'পাউডার কোটিং পুরুত্বের মানদণ্ড এবং বার্ষিক গুদাম নিরাপত্তা পরিদর্শন ফরম।',
      version: 'v2026.1',
      fileSizeLabel: '920 KB (PDF Spec)',
      fileDataUrl: null,
      fileName: 'MinMax-QC-Safety-Audit-Checklist.pdf',
      downloadCount: 47,
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    },
  ];
}

export function createSeedCustomerComplaints(now: string): CustomerComplaint[] {
  return [
    {
      id: 'cmp-001',
      ticketNumber: 'CMP-2026-0201',
      customerName: 'Mahmudul Hasan',
      companyName: 'Apex Cold Chain Depot (Demo Ticket)',
      email: 'ops@apexcold.example',
      phone: '+8801711000201',
      orderOrQuoteRef: 'QT-2026-1042',
      category: 'Coating & Finish',
      severity: 'medium',
      subject: 'Transit abrasion marks on 4 box beam flanges at Bay C',
      description:
        'Four 2700mm box beams arrived with minor transit scratches near the connector end. Requesting touch-up epoxy paint kit or inspection during anchoring.',
      status: 'action_in_progress',
      assignedDepartment: 'Quality Control (QC/QA)',
      resolutionNote:
        'QC Field Team dispatched Gazipur touch-up RAL-2004 coating kit; installation supervisor scheduled inspection on 14-12-2026.',
      resolvedAt: null,
      createdAt: '2026-12-06T09:30:00.000Z',
      updatedAt: now,
      syncStatus: 'synced',
    },
  ];
}
