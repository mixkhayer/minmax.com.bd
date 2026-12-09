# Prompt J: বর্তমান MINMAX ONE সাইটকে আরও উন্নত করা (AI Studio-তে সেই প্রজেক্টেই দিন)

> ব্যবহারবিধি: যে AI Studio প্রজেক্টে minmaxbd.ai.studio সাইটটি আছে, সেখানেই এই প্রম্পট দিন। কারণ কোড সেখানেই আছে, আর ডিজাইন যেটা আপনার ভালো লেগেছে সেটা সেখান থেকেই ধরে রাখা যাবে।
> সাথে সাইটের ৫–৮টি স্ক্রিনশট (হোম, প্রোডাক্ট, কনফিগারেটর, মোবাইল ভিউ) attach করলে ফল আরও ভালো হবে।

---

```
This project is the current website "MINMAX ONE – Warehouse Racking & Enterprise Platform" for MinMax Family (MinMax Rack Industry Ltd.), published at minmaxbd.ai.studio. The owner likes its overall look and feel. Your job is to make it clearly BETTER, not to redesign it from scratch.

## Step 1: Audit first (do not change anything yet)
Review the existing code and screens and report, in a short table:
1. What works well and must be preserved (visual identity, layout patterns, tone of voice, any strong sections).
2. Weaknesses by category: first impression/hero, navigation, product pages, trust signals, quote/conversion flow, content depth, mobile experience, performance, SEO/rendering, accessibility, security, code quality.
3. Placeholders and any made-up content (numbers, client names, claims, photos) that must be replaced or clearly marked.
Wait for my "go" only if you find a critical decision I must make; otherwise continue to Step 2.

## Step 2: Upgrade plan (keep the look the owner likes, raise the quality)

### A. Credibility and content (biggest difference between a good and a world-class site)
- Engineering-led product pages: for each rack family give a real spec table (frame and beam sizes, steel thickness/grade, load per beam level/per frame, height/width/depth ranges, finish, applicable standards "to be confirmed by our engineers"), typical applications, pros/cons, and "which rack is right for me" guidance. Mark every unverified number as "Placeholder – verify" in the admin so nothing false goes live.
- Proof section: certificates (ISO 9001:2015 from QC), test reports, factory video, project gallery, case studies with measurable results (storage capacity gained, project duration), client logos and testimonials from the ERP (only with permission records).
- A "How we work" timeline: Consultation → Site survey → Layout & engineering → Manufacturing → Installation → Handover → After-sales, each with what the customer receives.
- Clear contact paths: quote, call, WhatsApp, book a site survey (calendar-style form).

### B. Interactive tools that competitors rarely have
1. **Rack Configurator** with live visual preview, instant BOM and price range, saved link, PDF export, and lead creation in CRM.
2. **Warehouse Layout Planner**: input warehouse size, pallet size, aisle width, forklift type; get a suggested layout, pallet positions and capacity, plus a downloadable summary.
3. **Space & ROI calculator**: current vs. proposed storage, extra pallet positions, estimated payback range (assumptions editable and clearly shown).
4. **AR / 3D viewer** for main rack types using a lightweight `<model-viewer>`-style component with graceful fallback to images.
5. **Customer quote tracker**: a customer enters quote number + email/phone and sees status (Received → Engineering → Quoted → Order → Production → Delivery → Installation) driven by ERP data, no login needed for basic status.
6. **"Factory Live" transparency section** (optional toggle): ERP-driven public numbers such as projects completed this year, monthly production capacity, countries served. Only data approved for publishing.

### C. Technical excellence
- **Rendering for SEO**: public pages must be server-side rendered or prerendered (static generation) so search engines and social previews see full content. If the current app is a client-only single-page app, migrate the public site to a framework that supports this (for example Next.js or Astro) while keeping the same visual design, and keep the ERP under `/app`.
- Proper per-page metadata (title, description, canonical, Open Graph with a real preview image, Twitter cards), JSON-LD (Organization, LocalBusiness, Product, FAQPage, BreadcrumbList, Article), XML sitemap, robots.txt, and a 301 redirect map from old URLs on minmax.com.bd.
- Performance: Lighthouse ≥ 90 in all four categories on mobile; LCP < 2.5 s, CLS < 0.1, INP < 200 ms; responsive AVIF/WebP images, lazy-loading, font subsetting, code-splitting, CDN caching.
- Accessibility WCAG 2.2 AA, keyboard navigation, reduced-motion support.
- Security: server-side only secrets (never expose API keys in client code), form spam protection, CSP and security headers, input sanitization, rate limits.
- Multilingual: English and Bangla now, architecture ready for Arabic (RTL), Hindi, Spanish; hreflang tags; currency and unit (mm/inch, kg/lb) switcher.
- Analytics-ready: privacy-friendly analytics hooks, conversion events for quote, configurator completion, brochure download, call/WhatsApp clicks; cookie consent.

### D. Visual polish (within the existing style)
- Consistent design tokens, refined typography scale, 8-point spacing, high-quality image treatments, subtle scroll animations and micro-interactions that respect reduced motion, skeleton loading states, polished empty/error states.
- Hero with real factory/installation video or a high-quality still (slot with clear "replace me" guidance) and a strong, specific value proposition.
- Great mobile experience: thumb-friendly sticky CTA bar (Call / WhatsApp / Quote), simplified forms, fast tap targets.

### E. ERP connection (must keep working)
All published content (products, certificates, case studies, clients, careers, blog, capacity figures, quote status) must come from the ERP's approved "published" data, with the approval workflows already defined. Add a Website Health panel in the ERP for Marketing: stale pages, missing alt text/specs/images, broken links, form conversions.

## Step 3: Deliver
1. Implement the upgrades in priority order: (1) SEO rendering and performance, (2) product and trust content structure, (3) configurator and planner, (4) quote tracker, (5) polish and extras.
2. After each major block, run a self-check (build passes, no console errors, mobile layout, Lighthouse estimate) and fix issues.
3. Finish with a summary: what was kept, what was improved, what still uses placeholders, and the exact assets/information I must provide (factory photos/videos, catalogs, certificates, testimonials, verified specs, client logos with permission).

Hard rules: do not invent certifications, awards, statistics, client names or testimonials; do not copy text or images from other websites; do not hotlink images from minmax.com.bd or other sites; keep all secrets server-side.
```

---

## আমি যা দেখতে পেরেছি, আর পারিনি

- **পেয়েছি:** সাইটের টাইটেল "MINMAX ONE – Warehouse Racking & Enterprise Platform", ট্যাগলাইন "Engineering Smarter Storage. Building Stronger Businesses.", আর মেটা বিবরণে 16+ বছর ও 1,600+ প্রজেক্ট।
- **পাইনি:** ডিজাইন, রং, সেকশন বা ফিচার। পেজটির বিষয়বস্তু ব্রাউজারে জাভাস্ক্রিপ্ট দিয়ে লোড হয় বলে আমার টুল শুধু মেটা তথ্য পড়তে পেরেছে। তাই প্রম্পটটি সাইটের নির্দিষ্ট ডিজাইনের কথা না ধরে AI Studio-কে নিজের কোড অডিট করতে বলে।

## এখান থেকে একটি গুরুত্বপূর্ণ ইঙ্গিত
আমার টুল পেজের ভেতরের লেখা পায়নি, মানে সাইটটি সম্ভবত **ক্লায়েন্ট-সাইড রেন্ডার** করা (Single Page App)। গুগলও অনেক ক্ষেত্রে এমন পেজের কনটেন্ট দেরিতে বা অসম্পূর্ণ পড়ে, সোশ্যাল প্রিভিউও ভালো আসে না। "বিশ্বসেরা" সাইটের জন্য এটাই সবচেয়ে বড় প্রযুক্তিগত উন্নতি, তাই প্রম্পটে ধাপ C-তে সবার আগে রেখেছি। ডিজাইন একই থাকবে, শুধু পেছনের রেন্ডারিং বদলাবে।

## আর কিছু মনে রাখবেন
- `ai.studio` লিংকটি প্রিভিউ ঠিকানা। আসল লঞ্চের জন্য Vercel-এ নিজের ডোমেইনে তুলতে হবে। সাইটটি এখন নতুন ডোমেইনে আসছে, তাই পুরনো `minmax.com.bd`-র লিংকগুলোর জন্য 301 রিডাইরেক্ট দরকার, নইলে গুগলে বছরের পর বছর জমানো র‍্যাংক হারাবেন।
- "বেটার" মানে শুধু বেশি অ্যানিমেশন নয়। কনফিগারেটর, কোটেশন ট্র্যাকার ও ROI ক্যালকুলেটরের মতো টুল এবং আসল ছবি, ভিডিও ও যাচাই-করা স্পেক-ই প্রতিযোগীদের থেকে আলাদা করবে।
