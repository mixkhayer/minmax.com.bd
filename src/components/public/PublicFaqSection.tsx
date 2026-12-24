import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Headphones,
  Search,
  Sofa,
  Wrench,
  X,
} from 'lucide-react';
import { FaqEntry, Language } from '../../core/types';

type FaqCategoryId =
  | 'all'
  | 'manufacturing'
  | 'corporation'
  | 'consumer_care'
  | 'furniture'
  | 'cms';

interface KnowledgeFaqEntry {
  id: string;
  category: Exclude<FaqCategoryId, 'all'>;
  stageTagEn: string;
  stageTagBn: string;
  questionEn: string;
  questionBn: string;
  answerEn: string;
  answerBn: string;
  actionLabelEn?: string;
  actionLabelBn?: string;
  actionPath?: string;
}

const CURATED_FAQS: KnowledgeFaqEntry[] = [
  // Stage 01–08: Every Essential Stage for a Rack Manufacturing Company
  {
    id: 'mfg-01-audit',
    category: 'manufacturing',
    stageTagEn: '01. Consultation & Site Audit',
    stageTagBn: '০১. পরামর্শ ও সাইট অডিট',
    questionEn: 'What happens during the initial warehouse site survey and slab load audit?',
    questionBn: 'প্রাথমিক ওয়্যারহাউস সাইট সার্ভে এবং ফ্লোর স্ল্যাব লোড অডিটে কী করা হয়?',
    answerEn:
      'Our Uttara HQ engineering team measures clear height, column grids, aisle turning radius, dock positions, and concrete floor flatness/thickness. We capture pallet dimensions, SKU velocity, and forklift mast height so the rack geometry fits your real workflow without wasted cubic volume.',
    answerBn:
      'আমাদের উত্তরা এইচকিউ ইঞ্জিনিয়ারিং টিম আপনার গুদামের ক্লিয়ার হাইট, কলাম গ্রিড, ফর্কলিফট টার্নিং রেডিয়াস, ডক পজিশন ও কংক্রিট ফ্লোরের পুরুত্ব পরিমাপ করে। প্যালেট সাইজ ও পণ্য চলাচলের ধরন অনুযায়ী সর্বোচ্চ জায়গা ব্যবহারের পরিকল্পনা তৈরি করা হয়।',
    actionLabelEn: 'Book Site Consultation',
    actionLabelBn: 'সাইট কনসাল্টেশন বুক করুন',
    actionPath: '/consultation',
  },
  {
    id: 'mfg-02-cad',
    category: 'manufacturing',
    stageTagEn: '02. Structural Design & CAD Engineering',
    stageTagBn: '০২. স্ট্রাকচারাল ডিজাইন ও সিএডি',
    questionEn: 'Which engineering standards do you follow for rack load calculations and CAD drawings?',
    questionBn: 'র‍্যাকের লোড ক্যালকুলেশন ও সিএডি ড্রয়িংয়ে কোন ইঞ্জিনিয়ারিং স্ট্যান্ডার্ড অনুসরণ করা হয়?',
    answerEn:
      'Every racking layout is structurally calculated to EN 15512 and FEM safety factors, checking upright buckling, beam deflection (limited to L/200), seismic bracing, and base-plate anchor shear. Clients receive 2D CAD floor layouts, elevation views, and a frozen Bill of Materials before fabrication.',
    answerBn:
      'প্রতিটি র‍্যাকিং লেআউট EN 15512 এবং FEM নিরাপত্তা মানদণ্ড অনুযায়ী হিসাব করা হয়—যেখানে আপরাইট বাকলিং, বিম ডিফ্লেকশন (L/200 সীমা), ব্রেসিং এবং বেস-প্লেট অ্যাঙ্করিং পরীক্ষা করা হয়। ফ্যাব্রিকেশনের আগে ২ডি সিএডি লেআউট ও চূড়ান্ত BOM প্রদান করা হয়।',
    actionLabelEn: 'Try Rack Configurator',
    actionLabelBn: 'র‍্যাক কনফিগারেটর খুলুন',
    actionPath: '/configurator',
  },
  {
    id: 'mfg-03-steel',
    category: 'manufacturing',
    stageTagEn: '03. Raw Steel & Roll Forming',
    stageTagBn: '০৩. কাঁচা স্টিল ও রোল ফর্মিং',
    questionEn: 'What grade of steel coils and roll-forming tolerances are used at the Gazipur plant?',
    questionBn: 'গাজীপুর প্ল্যান্টে কোন গ্রেডের স্টিল কয়েল ও রোল-ফর্মিং নির্ভুলতা ব্যবহৃত হয়?',
    answerEn:
      'We slit and CNC roll-form certified Q235B/Q355B structural steel coils with mill-test certificates. Automated punch lines maintain tight teardrop perforation pitch (±0.2 mm) so beams lock cleanly into upright columns across every bay and expansion order.',
    answerBn:
      'আমরা মিল-টেস্ট সার্টিফিকেটযুক্ত Q235B/Q355B স্ট্রাকচারাল স্টিল কয়েল স্লিটিং ও সিএনসি রোল-ফর্মিং করি। অটোমেটেড পাঞ্চিং লাইনে ±০.২ মিমি নির্ভুলতায় ছিদ্র তৈরি হয় যাতে প্রতিটি বিম ও আপরাইট নিখুঁতভাবে লক হয়।',
  },
  {
    id: 'mfg-04-welding',
    category: 'manufacturing',
    stageTagEn: '04. Welding & Surface Pre-Treatment',
    stageTagBn: '০৪. ওয়েল্ডিং ও সারফেস প্রি-ট্রিটমেন্ট',
    questionEn: 'How do you prevent rust and prepare welded rack frames before painting?',
    questionBn: 'রঙ করার আগে ওয়েল্ড করা ফ্রেমগুলোতে মরিচা প্রতিরোধে কী প্রক্রিয়া অনুসরণ করা হয়?',
    answerEn:
      'After MIG/CO₂ structural welding of connectors, base plates, and bracing, every component passes through our 7-tank chemical pre-treatment line (degreasing, acid pickling, water rinses, zinc phosphating, and passivation) so powder coating bonds deeply and resists humid warehouse environments.',
    answerBn:
      'কানেক্টর, বেস প্লেট ও ব্রেসিংয়ে MIG/CO₂ ওয়েল্ডিংয়ের পর প্রতিটি অংশ ৭-ট্যাঙ্ক কেমিক্যাল প্রি-ট্রিটমেন্ট লাইন (ডিগ্রিজিং, পিকলিং, রিন্সিং, জিঙ্ক ফসফেটিং ও প্যাসিভেশন) দিয়ে যায় যাতে আর্দ্র গুদামেও মরিচা না ধরে।',
  },
  {
    id: 'mfg-05-coating',
    category: 'manufacturing',
    stageTagEn: '05. Powder Coating & Oven Curing',
    stageTagBn: '০৫. পাউডার কোটিং ও ওভেন কিউরিং',
    questionEn: 'What coating thickness and industrial color finishes are standard?',
    questionBn: 'পাউডার কোটিংয়ের পুরুত্ব ও স্ট্যান্ডার্ড কালার ফিনিশ কী কী?',
    answerEn:
      'Electrostatic epoxy-polyester powder is applied and cured in thermal ovens at controlled temperatures to achieve 65–85 µm dry film thickness (DFT). Standard palettes use high-visibility safety orange beams with deep industrial blue uprights, and custom corporate RAL colors are available on project orders.',
    answerBn:
      'ইলেক্ট্রোস্ট্যাটিক ইপক্সি-পলিয়েস্টার পাউডার স্প্রে করে নিয়ন্ত্রিত তাপমাত্রায় ওভেনে কিউরিং করা হয় যাতে ৬৫–৮৫ মাইক্রন (DFT) কোটিং নিশ্চিত হয়। স্ট্যান্ডার্ডে কমলা বিম ও নীল আপরাইট ব্যবহৃত হয়; প্রজেক্ট অর্ডারে কাস্টম RAL রঙ করা যায়।',
  },
  {
    id: 'mfg-06-qc',
    category: 'manufacturing',
    stageTagEn: '06. Quality Control & Load Testing',
    stageTagBn: '০৬. মান নিয়ন্ত্রণ ও লোড টেস্টিং',
    questionEn: 'How does MinMax verify every batch before it leaves the factory floor?',
    questionBn: 'কারখানা থেকে পাঠানোর আগে প্রতিটি ব্যাচের গুণগত মান কীভাবে যাচাই করা হয়?',
    answerEn:
      'Each production work order carries a traceable batch QR traveler. QC inspectors log weld integrity checks, ultrasonic DFT thickness readings (65–85 µm), dimensional tolerances, and deflection load tests before clearing pallets for dispatch under ISO 9001:2015 procedures.',
    answerBn:
      'প্রতিটি ওয়ার্ক অর্ডারে ট্রেসযোগ্য কিউআর ট্রাভেলার থাকে। ISO 9001:2015 প্রক্রিয়ায় ওয়েল্ড মান, ৬৫–৮৫ মাইক্রন DFT রিডিং, মাপের নির্ভুলতা ও লোড-ডিফ্লেকশন পরীক্ষা পাস করার পরই ডিসপ্যাচ অনুমোদন দেওয়া হয়।',
    actionLabelEn: 'View Quality Standards',
    actionLabelBn: 'কোয়ালিটি স্ট্যান্ডার্ড দেখুন',
    actionPath: '/quality',
  },
  {
    id: 'mfg-07-install',
    category: 'manufacturing',
    stageTagEn: '07. Dispatch & On-Site Installation',
    stageTagBn: '০৭. ডিসপ্যাচ ও অন-সাইট ইনস্টলেশন',
    questionEn: 'Do you handle nationwide transport, anchor bolting, and safety handover?',
    questionBn: 'সারাদেশে পরিবহন, অ্যাঙ্কর বোল্টিং ও সেফটি হ্যান্ডওভার কি আপনারা করেন?',
    answerEn:
      'Yes. Bundled pallet loads are tagged with serialized QR pallet labels and shipped directly from Gazipur across Bangladesh. Our certified erection crews assemble, plumb-align, torque-anchor every base plate, install upright guards and load-capacity plaques, and sign a joint handover certificate.',
    answerBn:
      'হ্যাঁ। গাজীপুর থেকে কিউআর প্যালেট লেবেলসহ সারাদেশে সরাসরি সরবরাহ করা হয়। আমাদের প্রশিক্ষিত ইন্সটলেশন টিম র‍্যাক স্থাপন, সোজা অ্যালাইনমেন্ট, অ্যাঙ্কর বোল্টিং, সেফটি গার্ড ও লোড প্ল্যাকার্ড বসিয়ে যৌথ হ্যান্ডওভার সার্টিফিকেট দেয়।',
    actionLabelEn: 'Track an Order / Quote',
    actionLabelBn: 'অর্ডার / কোট ট্র্যাক করুন',
    actionPath: '/quote-tracker',
  },
  {
    id: 'mfg-08-warranty',
    category: 'manufacturing',
    stageTagEn: '08. Maintenance, Reconfiguration & Warranty',
    stageTagBn: '০৮. রক্ষণাবেক্ষণ, পুনর্বিন্যাস ও ওয়ারেন্টি',
    questionEn: 'What structural warranty and periodic safety inspections are provided after handover?',
    questionBn: 'হ্যান্ডওভারের পর কী ধরনের স্ট্রাকচারাল ওয়ারেন্টি ও সেফটি ইন্সপেকশন পাওয়া যায়?',
    answerEn:
      'All MinMax fabricated racking carries a documented structural manufacturing warranty backed by EN 15635 inspection checklists. We supply matched replacement beams/uprights for forklift-impact repairs, offer annual rack-safety audits, and can reconfigure or expand existing bays as your SKU mix grows.',
    answerBn:
      'সকল মিনম্যাক্স র‍্যাকিংয়ে EN 15635 ইন্সপেকশন গাইডলাইনসহ স্ট্রাকচারাল ওয়ারেন্টি থাকে। ফর্কলিফট আঘাতে ক্ষতিগ্রস্ত বিম বা আপরাইটের রিপ্লেসমেন্ট, বার্ষিক সেফটি অডিট এবং ভবিষ্যতে র‍্যাক সম্প্রসারণ বা পুনর্বিন্যাস সুবিধা দেওয়া হয়।',
  },

  // MinMax Corporation
  {
    id: 'corp-01-scope',
    category: 'corporation',
    stageTagEn: 'MinMax Corporation · Industrial Supply',
    stageTagBn: 'মিনম্যাক্স কর্পোরেশন · ইন্ডাস্ট্রিয়াল সাপ্লাই',
    questionEn: 'What solutions does MinMax Corporation deliver beyond warehouse racking?',
    questionBn: 'ওয়্যারহাউস র‍্যাকিংয়ের বাইরে মিনম্যাক্স কর্পোরেশন কী কী সমাধান দেয়?',
    answerEn:
      'MinMax Corporation acts as our corporate engineering and B2B supply arm—delivering turnkey industrial projects, material handling equipment (pallets, hand pallet trucks, trolleys, conveyors), safety barriers, dock levelers, and multi-site enterprise rollouts under single-point contract accountability.',
    answerBn:
      'মিনম্যাক্স কর্পোরেশন আমাদের কর্পোরেট ইঞ্জিনিয়ারিং ও বিটুবি সাপ্লাই বিভাগ—যেখানে টার্নকি ইন্ডাস্ট্রিয়াল প্রজেক্ট, ম্যাটেরিয়াল হ্যান্ডলিং ইকুইপমেন্ট (প্যালেট, হ্যান্ড ট্রলি, কনভেয়র), সেফটি ব্যারিয়ার ও মাল্টি-সাইট প্রজেক্ট এক চুক্তিতে সরবরাহ করা হয়।',
    actionLabelEn: 'Explore Group Concerns',
    actionLabelBn: 'গ্রুপ প্রতিষ্ঠানগুলো দেখুন',
    actionPath: '/concern',
  },
  {
    id: 'corp-02-tenders',
    category: 'corporation',
    stageTagEn: 'MinMax Corporation · B2B & Tenders',
    stageTagBn: 'মিনম্যাক্স কর্পোরেশন · বিটুবি ও টেন্ডার',
    questionEn: 'Can MinMax Corporation participate in corporate RFQs, annual rate contracts, and tenders?',
    questionBn: 'কর্পোরেট RFQ, বার্ষিক রেট কন্ট্রাক্ট ও টেন্ডারে কি মিনম্যাক্স কর্পোরেশন অংশ নেয়?',
    answerEn:
      'Yes. We support RMG conglomerates, pharmaceutical plants, 3PL operators, telecom hubs, and institutional buyers with compliant technical bids, VAT/tax documentation, ISO 9001/14001/45001 certificates, phased billing milestones, and dedicated key-account coordination.',
    answerBn:
      'হ্যাঁ। আরএমজি, ফার্মাসিউটিক্যালস, ৩পিএল, টেলিকম ও কর্পোরেট ক্রেতাদের জন্য কারিগরি প্রস্তাবনা, ভ্যাট/ট্যাক্স ডকুমেন্ট, ISO 9001/14001/45001 সনদ, ধাপে ধাপে বিলিং এবং ডেডিকেটেড অ্যাকাউন্ট ম্যানেজারসহ টেন্ডারে অংশগ্রহণ করা হয়।',
  },
  {
    id: 'corp-03-turnkey',
    category: 'corporation',
    stageTagEn: 'MinMax Corporation · Integration',
    stageTagBn: 'মিনম্যাক্স কর্পোরেশন · ইন্টিগ্রেশন',
    questionEn: 'How do clients bundle racking, mezzanine decks, and material handling in one order?',
    questionBn: 'র‍্যাকিং, মেজানাইন ফ্লোর ও ম্যাটেরিয়াল হ্যান্ডলিং কি একসাথে অর্ডার করা যায়?',
    answerEn:
      'Our project team coordinates MinMax Rack Industry Ltd. fabrication with MinMax Corporation equipment sourcing so mezzanine steel decks, stairs, railings, wire-mesh decking, and pallet trucks arrive on a synchronized dispatch calendar with unified warranty paperwork.',
    answerBn:
      'আমাদের প্রজেক্ট টিম মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেডের ফ্যাব্রিকেশন ও মিনম্যাক্স কর্পোরেশনের ইকুইপমেন্ট সোর্সিং সমন্বয় করে, যাতে মেজানাইন ডেক, সিঁড়ি, রেইলিং ও প্যালেট ট্রলি একই সময়সূচীতে ডেলিভারি ও একীভূত ওয়ারেন্টি পায়।',
    actionLabelEn: 'Request Corporate Proposal',
    actionLabelBn: 'কর্পোরেট প্রস্তাবনা চান',
    actionPath: '/contact',
  },

  // MinMax Consumer Care
  {
    id: 'care-01-sla',
    category: 'consumer_care',
    stageTagEn: 'MinMax Consumer Care · Support SLA',
    stageTagBn: 'মিনম্যাক্স কনজিউমার কেয়ার · সাপোর্ট এসএলএ',
    questionEn: 'How quickly does MinMax Consumer Care respond to service requests or complaints?',
    questionBn: 'সার্ভিস রিকোয়েস্ট বা অভিযোগে মিনম্যাক্স কনজিউমার কেয়ার কত দ্রুত সাড়া দেয়?',
    answerEn:
      'Every logged service ticket or complaint receives a unique tracking ID and is routed directly to our Quality Control & Consumer Care desk with a 24-hour initial response SLA. Urgent structural safety concerns receive prioritized engineer dispatch.',
    answerBn:
      'প্রতিটি সার্ভিস টিকেট বা অভিযোগে একটি ইউনিক ট্র্যাকিং আইডি তৈরি হয় এবং সরাসরি কোয়ালিটি কন্ট্রোল ও কনজিউমার কেয়ার ডেস্কে ২৪ ঘণ্টার প্রাথমিক সাড়া SLA-সহ পাঠানো হয়। জরুরি নিরাপত্তা বিষয়ে অগ্রাধিকার ভিত্তিতে ইঞ্জিনিয়ার পাঠানো হয়।',
    actionLabelEn: 'Submit Support Ticket',
    actionLabelBn: 'সাপোর্ট টিকেট জমা দিন',
    actionPath: '/complaints',
  },
  {
    id: 'care-02-spares',
    category: 'consumer_care',
    stageTagEn: 'MinMax Consumer Care · Spare Parts',
    stageTagBn: 'মিনম্যাক্স কনজিউমার কেয়ার · স্পেয়ার পার্টস',
    questionEn: 'Can I order replacement beams, locking pins, row spacers, or damaged uprights?',
    questionBn: 'ক্ষতিগ্রস্ত বিম, লকিং পিন, রো-স্পেসার বা আপরাইটের স্পেয়ার পার্টস কি আলাদাভাবে পাওয়া যায়?',
    answerEn:
      'Yes. Because every rack component is standardized via SKU and batch QR IDs, MinMax Consumer Care can pull your exact engineering specification and supply matching beams, safety locking pins, footplates, wire decks, and row spacers without replacing the entire bay.',
    answerBn:
      'হ্যাঁ। প্রতিটি র‍্যাক কম্পোনেন্ট SKU ও কিউআর আইডিতে সংরক্ষিত থাকায় মিনম্যাক্স কনজিউমার কেয়ার পুরো র‍্যাক পরিবর্তন না করেই মিলিয়ে বিম, লকিং পিন, ফুটপ্লেট ও রো-স্পেসার সরবরাহ করতে পারে।',
  },
  {
    id: 'care-03-amc',
    category: 'consumer_care',
    stageTagEn: 'MinMax Consumer Care · AMC & Safety',
    stageTagBn: 'মিনম্যাক্স কনজিউমার কেয়ার · এএমসি ও সেফটি',
    questionEn: 'Does MinMax Consumer Care offer Annual Maintenance Contracts (AMC) and rack relocation?',
    questionBn: 'বার্ষিক রক্ষণাবেক্ষণ চুক্তি (AMC) ও গুদাম স্থানান্তর/র‍্যাক রিলোকেশন সুবিধা কি আছে?',
    answerEn:
      'Yes. Our AMC packages cover scheduled bolt-torque checks, upright damage grading (green/amber/red traffic-light audit), powder-coat touch-ups, and operator safety refreshers. When relocating facilities, our crew handles dismantling, labeling, transport, and certified re-installation.',
    answerBn:
      'হ্যাঁ। আমাদের এএমসি প্যাকেজে নির্ধারিত বোল্ট-টর্ক চেক, আপরাইট ড্যামেজ অডিট, কোটিং টাচ-আপ ও অপারেটর সেফটি ব্রিফিং অন্তর্ভুক্ত থাকে। গুদাম স্থানান্তরের সময় ডিসম্যান্টলিং, লেবেলিং, পরিবহন ও পুনঃস্থাপন সেবাও দেওয়া হয়।',
  },

  // MinMax Furniture
  {
    id: 'furn-01-range',
    category: 'furniture',
    stageTagEn: 'MinMax Furniture · Product Lines',
    stageTagBn: 'মিনম্যাক্স ফার্নিচার · পণ্যের তালিকা',
    questionEn: 'What types of office, industrial, and institutional furniture does MinMax Furniture build?',
    questionBn: 'মিনম্যাক্স ফার্নিচার কোন ধরনের অফিস, ইন্ডাস্ট্রিয়াল ও প্রাতিষ্ঠানিক আসবাব তৈরি করে?',
    answerEn:
      'MinMax Furniture manufactures heavy-duty steel almirahs, employee changing lockers, modular office workstations, executive desks, filing cabinets, lab workbenches, canteen tables, and archive shelving—built with the same Gazipur precision roll-forming and powder-coating lines.',
    answerBn:
      'মিনম্যাক্স ফার্নিচার হেভি-ডিউটি স্টিল আলমারি, কর্মীদের লকার, মডুলার অফিস ওয়ার্কস্টেশন, এক্সিকিউটিভ ডেস্ক, ফাইল ক্যাবিনেট, ল্যাব ওয়ার্কবেঞ্চ, ক্যান্টিন টেবিল ও আর্কাইভ শেল্ভিং তৈরি করে—গাজীপুরের একই নির্ভুল কোটিং ও ফ্যাব্রিকেশন লাইনে।',
    actionLabelEn: 'Browse Products Catalog',
    actionLabelBn: 'পণ্য ক্যাটালগ দেখুন',
    actionPath: '/products',
  },
  {
    id: 'furn-02-custom',
    category: 'furniture',
    stageTagEn: 'MinMax Furniture · Custom Sizing',
    stageTagBn: 'মিনম্যাক্স ফার্নিচার · কাস্টম ডিজাইন',
    questionEn: 'Can we customize locker compartments, cabinet dimensions, and brand colors?',
    questionBn: 'লকারের কম্পার্টমেন্ট, ক্যাবিনেটের মাপ ও রঙ কি চাহিদা অনুযায়ী কাস্টমাইজ করা যায়?',
    answerEn:
      'Yes. We tailor compartment counts (2-door to 18-door worker lockers), master-key or padlock latches, ventilation louvers, sheet thickness, melamine/steel tabletops, and corporate RAL powder-coat finishes to fit RMG factories, hospitals, schools, and modern corporate offices.',
    answerBn:
      'হ্যাঁ। আরএমজি ফ্যাক্টরি, হাসপাতাল, স্কুল ও কর্পোরেট অফিসের জন্য ২-ডোর থেকে ১৮-ডোর লকার, মাস্টার-কি বা প্যাডলক ল্যাচ, ভেন্টিলেশন লুভার, শিট পুরুত্ব ও পছন্দের RAL রঙ অনুযায়ী কাস্টমাইজ করা হয়।',
  },
  {
    id: 'furn-03-bulk',
    category: 'furniture',
    stageTagEn: 'MinMax Furniture · Bulk Delivery',
    stageTagBn: 'মিনম্যাক্স ফার্নিচার · বাল্ক অর্ডার ও ডেলিভারি',
    questionEn: 'Do you support bulk office fit-outs with on-site delivery and assembly?',
    questionBn: 'বাল্ক অফিস ফিট-আউট অর্ডারে কি অন-সাইট ডেলিভারি ও অ্যাসেম্বলি করা হয়?',
    answerEn:
      'Yes. Knock-down and welded furniture units are packed for damage-free transport anywhere in Bangladesh. Our installation team handles room-by-room placement, leveling, door alignment, and handover sign-off for complete office and factory welfare spaces.',
    answerBn:
      'হ্যাঁ। সারাদেশে নিরাপদ পরিবহনের উপযোগী প্যাকিংসহ সরবরাহ করা হয়। আমাদের ইনস্টলেশন টিম রুম-অনুযায়ী স্থাপন, লেভেলিং, ডোর অ্যালাইনমেন্ট ও হ্যান্ডওভার সম্পন্ন করে।',
  },
];

interface PublicFaqSectionProps {
  cmsFaqs: FaqEntry[];
  language: Language;
  onNavigate: (path: string) => void;
}

export const PublicFaqSection: React.FC<PublicFaqSectionProps> = ({
  cmsFaqs,
  language,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const [activeCategory, setActiveCategory] = useState<FaqCategoryId>('all');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<string[]>([CURATED_FAQS[0].id]);

  const allEntries = useMemo<KnowledgeFaqEntry[]>(() => {
    const extraCms: KnowledgeFaqEntry[] = (cmsFaqs || []).map((f, idx) => ({
      id: `cms-${f.id}`,
      category: 'cms',
      stageTagEn: `General FAQ · 0${idx + 1}`,
      stageTagBn: `সাধারণ প্রশ্নোত্তর · ০${idx + 1}`,
      questionEn: f.questionEn,
      questionBn: f.questionBn,
      answerEn: f.answerEn,
      answerBn: f.answerBn,
    }));
    return [...CURATED_FAQS, ...extraCms];
  }, [cmsFaqs]);

  const categories: Array<{
    id: FaqCategoryId;
    labelEn: string;
    labelBn: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', labelEn: 'All Stages & Units', labelBn: 'সব ধাপ ও প্রতিষ্ঠান', icon: Search },
    { id: 'manufacturing', labelEn: 'Rack Manufacturing', labelBn: 'র‍্যাক উৎপাদন ধাপ', icon: Wrench },
    { id: 'corporation', labelEn: 'MinMax Corporation', labelBn: 'মিনম্যাক্স কর্পোরেশন', icon: Building2 },
    { id: 'consumer_care', labelEn: 'Consumer Care', labelBn: 'কনজিউমার কেয়ার', icon: Headphones },
    { id: 'furniture', labelEn: 'MinMax Furniture', labelBn: 'মিনম্যাক্স ফার্নিচার', icon: Sofa },
    ...(cmsFaqs.length > 0
      ? [{ id: 'cms' as FaqCategoryId, labelEn: 'Engineering & Delivery', labelBn: 'ইঞ্জিনিয়ারিং ও ডেলিভারি', icon: ArrowRight }]
      : []),
  ];

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { all: allEntries.length };
    for (const item of allEntries) {
      map[item.category] = (map[item.category] || 0) + 1;
    }
    return map;
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (activeCategory !== 'all' && entry.category !== activeCategory) return false;
      if (!q) return true;
      return (
        entry.questionEn.toLowerCase().includes(q) ||
        entry.questionBn.toLowerCase().includes(q) ||
        entry.answerEn.toLowerCase().includes(q) ||
        entry.answerBn.toLowerCase().includes(q) ||
        entry.stageTagEn.toLowerCase().includes(q) ||
        entry.stageTagBn.toLowerCase().includes(q)
      );
    });
  }, [allEntries, activeCategory, query]);

  function toggleItem(id: string) {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleExpandAllToggle() {
    const visibleIds = filteredEntries.map((e) => e.id);
    const allOpen = visibleIds.length > 0 && visibleIds.every((id) => openIds.includes(id));
    setOpenIds(allOpen ? [] : visibleIds);
  }

  const allVisibleOpen =
    filteredEntries.length > 0 && filteredEntries.every((e) => openIds.includes(e.id));

  return (
    <section
      id="faq"
      data-testid="public-advanced-faq"
      className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] py-16 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Sticky Editorial Guide & Search Rail */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[var(--brand-interactive)]">
              {isBn ? 'জ্ঞানভাণ্ডার ও প্রায়শই জিজ্ঞাসিত প্রশ্ন' : 'Knowledge Base · Frequently Asked Questions'}
            </p>
            <h2
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--text-primary)] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {isBn
                ? 'র‍্যাক উৎপাদন থেকে শুরু করে মিনম্যাক্স গ্রুপের প্রতিটি সেবার উত্তর'
                : 'Answers for Every Rack Stage & MinMax Group Concern'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'সাইট অডিট, সিএডি ডিজাইন, ফ্যাব্রিকেশন, কোটিং ও ইনস্টলেশন থেকে শুরু করে মিনম্যাক্স কর্পোরেশন, কনজিউমার কেয়ার এবং ফার্নিচার সম্পর্কে বিস্তারিত জানুন।'
                : 'Clear guidance across every fabrication stage—plus MinMax Corporation, MinMax Consumer Care, and MinMax Furniture.'}
            </p>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="faq-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isBn ? 'প্রশ্ন খুঁজুন (যেমন: কোটিং, লকার, ওয়ারেন্টি)...' : 'Search coating, CAD, tenders, lockers...'
              }
              aria-label="Search frequently asked questions"
              className="w-full h-10 pl-9 pr-9 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear FAQ search"
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Vertical Category Navigation */}
          <nav aria-label="FAQ categories" className="border-t border-[var(--border-subtle)] pt-3 space-y-1">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`faq-cat-${cat.id}`}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    const firstInCat = allEntries.find(
                      (item) => cat.id === 'all' || item.category === cat.id
                    );
                    if (firstInCat) {
                      setOpenIds((prev) => (prev.includes(firstInCat.id) ? prev : [...prev, firstInCat.id]));
                    }
                  }}
                  className={`w-full h-10 px-3 rounded-md flex items-center justify-between gap-2 text-xs transition-colors ${
                    active
                      ? 'bg-[var(--brand-primary)] text-white font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate whitespace-nowrap">
                      {isBn ? cat.labelBn : cat.labelEn}
                    </span>
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      active ? 'text-white/85' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {countsByCategory[cat.id] || 0}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Direct Action Callout (Clean Hairline, No Phone Clutter) */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {isBn ? 'নির্দিষ্ট প্রজেক্ট বা স্পেসিফিকেশন নিয়ে কথা বলতে চান?' : 'Need a project-specific engineering answer?'}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/consultation')}
                className="px-4 py-2 rounded-md text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {isBn ? 'কনসাল্টেশন বুক করুন' : 'Book Consultation'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-4 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap"
              >
                {isBn ? 'কোটেশন চান' : 'Request Quote'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Editorial Accordion Stream */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)] text-xs">
            <span className="text-[var(--text-secondary)] font-mono tabular-nums">
              {filteredEntries.length} {isBn ? 'টি উত্তর পাওয়া গেছে' : `result${filteredEntries.length === 1 ? '' : 's'}`}
            </span>
            {filteredEntries.length > 0 && (
              <button
                type="button"
                onClick={handleExpandAllToggle}
                className="text-xs font-medium text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
              >
                {allVisibleOpen
                  ? isBn
                    ? 'সব বন্ধ করুন'
                    : 'Collapse all'
                  : isBn
                  ? 'সব খুলুন'
                  : 'Expand all'}
              </button>
            )}
          </div>

          {filteredEntries.length === 0 ? (
            <div className="py-14 px-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isBn ? 'আপনার অনুসন্ধানের সাথে কোনো প্রশ্ন মেলেনি।' : 'No matching questions found.'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {isBn
                  ? 'অন্য কোনো শব্দ দিয়ে খুঁজুন অথবা সব বিভাগ দেখতে ফিল্টার রিসেট করুন।'
                  : 'Try a different term like "powder coating", "spare parts", "tenders", or "lockers".'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory('all');
                }}
                className="px-4 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {isBn ? 'ফিল্টার রিসেট করুন' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
              {filteredEntries.map((item) => {
                const isOpen = openIds.includes(item.id);
                return (
                  <article key={item.id} className="py-5 first:pt-2">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleItem(item.id)}
                      className="w-full text-left flex items-start justify-between gap-4 group focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] rounded-sm"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-[12px] text-[var(--text-secondary)]">
                          {isBn ? item.stageTagBn : item.stageTagEn}
                        </div>
                        <h3 className="text-[15px] sm:text-base font-display font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-interactive)] transition-colors leading-snug">
                          {isBn ? item.questionBn : item.questionEn}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 mt-1 text-[var(--text-secondary)] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[var(--brand-interactive)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isOpen && (
                      <div className="mt-3 pr-6 space-y-3">
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                          {isBn ? item.answerBn : item.answerEn}
                        </p>
                        {item.actionPath && (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.actionPath!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
                          >
                            <span>{isBn ? item.actionLabelBn : item.actionLabelEn}</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
