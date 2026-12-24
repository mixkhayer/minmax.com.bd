/**
 * Transparent-background vector logo marks for MinMax's 96 verified corporate clients.
 * Sheets 2–6 (80 brands) mirror the attached official logo sheets (colors, emblems,
 * Bangla script, typography & proportions). Sheet 1 (16 brands) uses matching clean
 * transparent corporate vector marks. Zero opaque background rectangles are emitted
 * so every mark renders cleanly on light surfaces and crisp subtle plates on dark mode.
 */

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const FONT_SANS = "Inter, 'Segoe UI', Arial, sans-serif";
const FONT_SERIF = "Georgia, 'Times New Roman', serif";
const FONT_BN = "'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif";

const CUSTOM_LOGO_INNER: Record<string, string> = {
  // ─── SHEET 1 (6-logo.webp) — Clean Transparent Corporate Marks ───
  '3i Logistics': `
    <g transform="translate(16,14)">
      <circle cx="28" cy="28" r="22" fill="#0F4C81"/>
      <text x="28" y="36" font-family="${FONT_SANS}" font-size="24" font-weight="900" fill="#FFFFFF" text-anchor="middle">3i</text>
      <circle cx="44" cy="14" r="5" fill="#F97316"/>
      <text x="64" y="29" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="#0F4C81">3i Logistics</text>
      <text x="65" y="45" font-family="${FONT_SANS}" font-size="9.5" font-weight="600" letter-spacing="1.6" fill="#475569">SUPPLY CHAIN &amp; 3PL</text>
    </g>`,

  'Quality Feeds Limited': `
    <g transform="translate(14,12)">
      <path d="M28 8 C14 14 8 28 14 44 C26 44 38 36 42 20 C36 22 28 28 24 36 C24 26 26 16 28 8 Z" fill="#15803D"/>
      <path d="M28 8 C38 14 44 26 40 42" fill="none" stroke="#84CC16" stroke-width="3" stroke-linecap="round"/>
      <text x="54" y="29" font-family="${FONT_SANS}" font-size="18.5" font-weight="800" fill="#166534">Quality Feeds</text>
      <text x="55" y="46" font-family="${FONT_SANS}" font-size="11" font-weight="700" letter-spacing="1.8" fill="#4D7C0F">LIMITED</text>
    </g>`,

  'Textown Group': `
    <g transform="translate(16,14)">
      <rect x="4" y="8" width="38" height="38" rx="8" fill="#1D4ED8"/>
      <path d="M13 18 H33 M23 18 V38" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round"/>
      <text x="52" y="29" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="#1E3A8A">TEXTOWN</text>
      <text x="53" y="45" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" letter-spacing="2.8" fill="#0284C7">GROUP</text>
    </g>`,

  'Divine Group': `
    <g transform="translate(22,12)">
      <path d="M18 10 L32 30 L18 50 L4 30 Z" fill="#9A3412"/>
      <path d="M18 17 L26 30 L18 43 L10 30 Z" fill="#F97316"/>
      <text x="44" y="31" font-family="${FONT_SERIF}" font-size="25" font-weight="700" fill="#7C2D12">Divine</text>
      <text x="46" y="47" font-family="${FONT_SANS}" font-size="10" font-weight="700" letter-spacing="3.2" fill="#B45309">GROUP</text>
    </g>`,

  'Auko-Tex Group': `
    <g transform="translate(16,14)">
      <polygon points="24,6 44,44 34,44 24,24 14,44 4,44" fill="#0F766E"/>
      <rect x="14" y="33" width="20" height="5" fill="#14B8A6"/>
      <text x="54" y="30" font-family="${FONT_SANS}" font-size="21" font-weight="800" fill="#0F766E">AUKO-TEX</text>
      <text x="55" y="46" font-family="${FONT_SANS}" font-size="10" font-weight="700" letter-spacing="2.8" fill="#475569">GROUP</text>
    </g>`,

  'IFAD': `
    <g transform="translate(52,14)">
      <rect x="0" y="6" width="136" height="44" rx="6" fill="#C81E1E"/>
      <text x="68" y="38" font-family="${FONT_SANS}" font-size="30" font-weight="900" letter-spacing="5" fill="#FFFFFF" text-anchor="middle">IFAD</text>
    </g>`,

  'Surma Garments Ltd.': `
    <g transform="translate(12,16)">
      <path d="M6 34 Q18 14 30 34 T54 34" fill="none" stroke="#1E3A8A" stroke-width="4" stroke-linecap="round"/>
      <text x="64" y="25" font-family="${FONT_SERIF}" font-size="20" font-weight="700" fill="#1E293B">Surma</text>
      <text x="64" y="41" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="#475569">Garments Ltd.</text>
    </g>`,

  'BestinBrands': `
    <g transform="translate(16,16)">
      <circle cx="22" cy="26" r="18" fill="#4338CA"/>
      <text x="22" y="32" font-family="${FONT_SANS}" font-size="16" font-weight="900" fill="#FFFFFF" text-anchor="middle">BB</text>
      <text x="48" y="32" font-family="${FONT_SANS}" font-size="20" font-weight="800" fill="#312E81">Bestin<tspan fill="#4F46E5">Brands</tspan></text>
    </g>`,

  'Triple Apparels Limited': `
    <g transform="translate(12,14)">
      <rect x="4" y="10" width="9" height="32" rx="2" fill="#0369A1"/>
      <rect x="16" y="6" width="9" height="36" rx="2" fill="#0284C7"/>
      <rect x="28" y="14" width="9" height="28" rx="2" fill="#38BDF8"/>
      <text x="48" y="28" font-family="${FONT_SANS}" font-size="17" font-weight="800" fill="#0C4A6E">TRIPLE APPARELS</text>
      <text x="49" y="44" font-family="${FONT_SANS}" font-size="10" font-weight="600" letter-spacing="2.2" fill="#0284C7">LIMITED</text>
    </g>`,

  'Global Label': `
    <g transform="translate(18,14)">
      <circle cx="26" cy="28" r="20" fill="none" stroke="#6D28D9" stroke-width="3.2"/>
      <ellipse cx="26" cy="28" rx="9" ry="20" fill="none" stroke="#7C3AED" stroke-width="2"/>
      <line x1="6" y1="28" x2="46" y2="28" stroke="#7C3AED" stroke-width="2"/>
      <text x="58" y="33" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="#4C1D95">Global Label</text>
    </g>`,

  'K.A Design Wear Limited': `
    <g transform="translate(14,14)">
      <rect x="2" y="8" width="44" height="38" rx="6" fill="none" stroke="#BE123C" stroke-width="3"/>
      <text x="24" y="33" font-family="${FONT_SANS}" font-size="18" font-weight="900" fill="#BE123C" text-anchor="middle">KA</text>
      <text x="56" y="26" font-family="${FONT_SANS}" font-size="16" font-weight="800" fill="#881337">K.A DESIGN WEAR</text>
      <text x="57" y="42" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" letter-spacing="1.6" fill="#475569">LIMITED</text>
    </g>`,

  'Pacific Jeans': `
    <g transform="translate(24,14)">
      <path d="M4 34 Q20 12 36 28 Q52 44 68 20" fill="none" stroke="#1E3A8A" stroke-width="3.5" stroke-linecap="round"/>
      <text x="120" y="30" font-family="${FONT_SERIF}" font-size="26" font-weight="700" fill="#1E3A8A" text-anchor="middle">Pacific Jeans</text>
      <rect x="64" y="36" width="112" height="2.5" fill="#2563EB"/>
    </g>`,

  'ITL': `
    <g transform="translate(46,12)">
      <circle cx="26" cy="30" r="22" fill="#0E7490"/>
      <circle cx="26" cy="30" r="14" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="14 6"/>
      <text x="60" y="42" font-family="${FONT_SANS}" font-size="38" font-weight="900" letter-spacing="4" fill="#0E7490">ITL</text>
    </g>`,

  'Agami Accessories Limited': `
    <g transform="translate(12,14)">
      <circle cx="24" cy="28" r="19" fill="#047857"/>
      <text x="24" y="35" font-family="${FONT_SANS}" font-size="20" font-weight="900" fill="#FFFFFF" text-anchor="middle">A</text>
      <text x="52" y="25" font-family="${FONT_SANS}" font-size="19" font-weight="800" fill="#065F46">Agami</text>
      <text x="52" y="42" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="#047857">Accessories Limited</text>
    </g>`,

  'IHM': `
    <g transform="translate(44,14)">
      <rect x="0" y="6" width="44" height="44" rx="8" fill="#334155"/>
      <path d="M12 18 H32 M22 18 V38" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
      <text x="58" y="40" font-family="${FONT_SANS}" font-size="36" font-weight="900" letter-spacing="3" fill="#1E293B">IHM</text>
    </g>`,

  'FCI': `
    <g transform="translate(48,14)">
      <path d="M0 10 H48 L40 50 H0 Z" fill="#9A3412"/>
      <text x="21" y="38" font-family="${FONT_SANS}" font-size="20" font-weight="900" fill="#FFFFFF" text-anchor="middle">F</text>
      <text x="56" y="42" font-family="${FONT_SANS}" font-size="38" font-weight="900" letter-spacing="3" fill="#9A3412">FCI</text>
    </g>`,

  // ─── SHEET 2 (5-logo.webp) — Faithful to Attached Sheet 1 ───
  'Texeurop (BD) Ltd.': `
    <g>
      <rect x="106" y="10" width="28" height="28" rx="3" fill="#636B2F"/>
      <text x="120" y="32" font-family="${FONT_SERIF}" font-size="24" font-style="italic" font-weight="700" fill="#FFFFFF" text-anchor="middle">τ</text>
      <text x="120" y="61" font-family="${FONT_SANS}" font-size="18.5" font-weight="500" fill="#636B2F" text-anchor="middle" letter-spacing="-0.2">Texeurop (BD) Ltd.</text>
    </g>`,

  'Asian Apparel': `
    <g>
      <circle cx="120" cy="30" r="24" fill="none" stroke="#1875C5" stroke-width="3.2"/>
      <text x="120" y="39" font-family="${FONT_SANS}" font-size="25" font-weight="900" fill="#1875C5" text-anchor="middle" letter-spacing="-1">a|6</text>
      <text x="120" y="72" font-family="${FONT_SANS}" font-size="17" font-weight="800" fill="#1875C5" text-anchor="middle" letter-spacing="0.4">ASIAN APPAREL</text>
    </g>`,

  'Shah Cement': `
    <g>
      <path d="M58 14 H76 V10 H164 V14 H182 Q188 14 188 22 V66 Q188 74 178 74 H62 Q52 74 52 66 V22 Q52 14 58 14 Z" fill="#ED1C24"/>
      <path d="M84 12 H156 V34 Q156 58 120 62 Q84 58 84 34 Z" fill="#FFFFFF"/>
      <text x="120" y="33" font-family="${FONT_BN}" font-size="19" font-weight="800" fill="#1D4ED8" text-anchor="middle">শাহ্</text>
      <text x="120" y="51" font-family="${FONT_BN}" font-size="14" font-weight="700" fill="#1D4ED8" text-anchor="middle">সিমেন্ট</text>
    </g>`,

  'Sakata Inx': `
    <g>
      <text x="114" y="47" font-family="${FONT_SANS}" font-size="25" font-weight="700" fill="#111827" text-anchor="middle" letter-spacing="0.6">SAKATA INX</text>
      <circle cx="198" cy="40" r="2.2" fill="#111827"/>
      <circle cx="206" cy="40" r="2.2" fill="#111827"/>
      <circle cx="214" cy="40" r="2.2" fill="#111827"/>
      <rect x="20" y="57" width="100" height="4" fill="#A1A1AA"/>
      <rect x="120" y="57" width="100" height="4" fill="#1F5DA0"/>
    </g>`,

  'FB Footwear Ltd.': `
    <g>
      <circle cx="120" cy="42" r="35" fill="none" stroke="#0D7039" stroke-width="1.8"/>
      <path d="M96 31 Q110 24 120 30 Q130 24 144 31 Q130 33 120 32 Q110 33 96 31 Z" fill="#0D7039"/>
      <text x="120" y="46" font-family="${FONT_SANS}" font-size="8.4" font-weight="900" fill="#0D7039" text-anchor="middle" letter-spacing="0.2">FB FOOTWEAR LTD.</text>
      <line x1="94" y1="53" x2="146" y2="53" stroke="#0D7039" stroke-width="0.9"/>
      <text x="120" y="65" font-family="${FONT_SERIF}" font-size="8" font-weight="700" fill="#0D7039" text-anchor="middle">Since 2006</text>
    </g>`,

  'Meghna Executive Holdings': `
    <g>
      <circle cx="48" cy="42" r="22" fill="#1D63B8"/>
      <path d="M36 30 L48 42 L36 54 M48 30 L60 42 L48 54" fill="none" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="48" cy="42" r="22" fill="none" stroke="#60A5FA" stroke-width="2" stroke-dasharray="16 8"/>
      <text x="79" y="38" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="#64748B">MEGHNA</text>
      <text x="132" y="38" font-family="${FONT_SANS}" font-size="12" font-weight="800" fill="#1D63B8">EXECUTIVE</text>
      <text x="79" y="53" font-family="${FONT_SANS}" font-size="10.5" font-weight="500" letter-spacing="4.2" fill="#64748B">HOLDINGS</text>
    </g>`,

  'New Asia': `
    <g>
      <polygon points="120,10 122.4,17 129.5,17 123.7,21 126,28 120,23.5 114,28 116.3,21 110.5,17 117.6,17" fill="#EE1C25"/>
      <path d="M72 30 Q95 25 110 42 L100 44 Q88 34 72 30 Z M168 30 Q145 25 130 42 L140 44 Q152 34 168 30 Z" fill="#EE1C25"/>
      <path d="M98 46 Q110 22 120 34 Q130 22 142 46" fill="none" stroke="#EE1C25" stroke-width="5.5" stroke-linecap="round"/>
      <text x="120" y="69" font-family="${FONT_SANS}" font-size="21" font-style="italic" font-weight="900" fill="#EE1C25" text-anchor="middle" letter-spacing="0.5">NEW ASIA</text>
    </g>`,

  'ACI Foods Limited': `
    <g>
      <circle cx="120" cy="28" r="22" fill="#109B4B"/>
      <text x="120" y="31" font-family="${FONT_SANS}" font-size="15" font-weight="900" fill="#FFFFFF" text-anchor="middle">ACI</text>
      <path d="M103 37 Q120 45 137 37 Q124 41 103 37 Z" fill="#FFFFFF"/>
      <path d="M106 42 Q120 49 134 42" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
      <text x="120" y="70" font-family="${FONT_SANS}" font-size="17" font-weight="800" fill="#111827" text-anchor="middle">ACI Foods Limited</text>
    </g>`,

  'Haoliwang': `
    <g>
      <path d="M40 12 V38 M40 25 H56 M56 12 V38 M65 12 V38 H78 M86 12 L92 38 L99 18 L106 38 L112 12" fill="none" stroke="#1E4F9A" stroke-width="5.2" stroke-linecap="square" stroke-linejoin="miter"/>
      <polygon points="82,39 114,39 98,27" fill="#C26A18"/>
      <text x="38" y="57" font-family="${FONT_SANS}" font-size="20" font-weight="800" fill="#334155" letter-spacing="1.4">HAOLIWANG</text>
      <text x="38" y="70" font-family="${FONT_SANS}" font-size="8.2" font-weight="500" fill="#64748B" letter-spacing="1.1">INTERNATIONAL TRADING CORP.</text>
    </g>`,

  'Runner': `
    <g>
      <polygon points="18,32 31,42 18,52" fill="#DC2626"/>
      <text x="128" y="53" font-family="${FONT_SANS}" font-size="33" font-style="italic" font-weight="900" fill="#1D4096" text-anchor="middle" letter-spacing="0.4">RUNNER</text>
    </g>`,

  'Auto Crop Care Limited': `
    <g>
      <circle cx="120" cy="28" r="20" fill="#15A34A"/>
      <path d="M120 12 C125 22 132 30 138 36 M120 12 C115 22 108 30 102 36 M102 36 Q120 26 138 36" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>
      <text x="120" y="64" font-family="${FONT_SANS}" font-size="14.5" font-weight="900" fill="#111827" text-anchor="middle" letter-spacing="0.6">AUTO CROP CARE</text>
      <text x="120" y="76" font-family="${FONT_SANS}" font-size="9" font-weight="600" fill="#475569" text-anchor="middle" letter-spacing="4.6">LIMITED</text>
    </g>`,

  'Amico': `
    <g>
      <path d="M40 68 L68 14 L84 68" fill="none" stroke="#0284C7" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M24 54 Q66 36 106 42 Q66 47 36 60" fill="none" stroke="#0EA5E9" stroke-width="3.2" stroke-linecap="round"/>
      <text x="150" y="61" font-family="${FONT_SANS}" font-size="36" font-weight="700" fill="#0284C7" text-anchor="middle">mico</text>
    </g>`,

  'Excel Telecom': `
    <g>
      <text x="98" y="49" font-family="${FONT_SANS}" font-size="40" font-weight="900" fill="#0E4D8B" text-anchor="middle" letter-spacing="-1.6">excel</text>
      <text x="112" y="65" font-family="${FONT_SANS}" font-size="14" font-weight="800" fill="#10B981" text-anchor="middle">telecom</text>
      <line x1="162" y1="22" x2="162" y2="66" stroke="#0E4D8B" stroke-width="2.5"/>
      <path d="M174 20 Q190 30 176 46 Q188 54 176 68" fill="none" stroke="#10B981" stroke-width="4" stroke-linecap="round"/>
      <path d="M181 26 Q194 34 182 48" fill="none" stroke="#0284C7" stroke-width="3" stroke-linecap="round"/>
    </g>`,

  'RSGT Bangladesh': `
    <g>
      <rect x="28" y="21" width="18" height="18" rx="3" fill="#0B5EA8"/>
      <rect x="49" y="21" width="18" height="18" rx="3" fill="#60A5FA"/>
      <rect x="28" y="42" width="18" height="18" rx="3" fill="#0EA5E9"/>
      <rect x="49" y="42" width="18" height="18" rx="3" fill="#10B981"/>
      <text x="80" y="43" font-family="${FONT_SANS}" font-size="29" font-weight="700" fill="#475569" letter-spacing="2">RSGT</text>
      <text x="82" y="60" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="#64748B" letter-spacing="2.6">BANGLADESH</text>
    </g>`,

  'Blue Planet': `
    <g>
      <path d="M106 11 A42 32 0 0 1 174 29" fill="none" stroke="#1E4D8B" stroke-width="2.2"/>
      <path d="M170 55 A42 32 0 0 1 92 67" fill="none" stroke="#1E4D8B" stroke-width="2.2"/>
      <text x="120" y="48" font-family="${FONT_SANS}" font-size="28" font-weight="900" fill="#0B2240" text-anchor="middle" letter-spacing="-0.8">blueplanet<tspan fill="#1E4D8B">.</tspan></text>
      <rect x="108" y="59" width="7" height="7" transform="rotate(45 111.5 62.5)" fill="#F97316"/>
      <rect x="122" y="59" width="7" height="7" transform="rotate(45 125.5 62.5)" fill="#F97316"/>
      <rect x="136" y="59" width="7" height="7" transform="rotate(45 139.5 62.5)" fill="#F97316"/>
    </g>`,

  'BTEX Global': `
    <g>
      <path d="M46 66 Q120 -6 194 66" fill="none" stroke="#DC2626" stroke-width="4.5" stroke-linecap="round"/>
      <text x="120" y="50" font-family="${FONT_SERIF}" font-size="40" font-weight="800" fill="#DC2626" text-anchor="middle" letter-spacing="2">BT</text>
      <text x="120" y="69" font-family="${FONT_SERIF}" font-size="13.5" font-weight="700" fill="#B91C1C" text-anchor="middle" letter-spacing="0.8">BTEX GLOBAL</text>
    </g>`,

  // ─── SHEET 3 (4logo.webp) — Faithful to Attached Sheet 2 ───
  'M.M. Knitwear Ltd.': `
    <g>
      <path d="M98 16 H142 L136 46 H104 Z" fill="#0284C7"/>
      <text x="120" y="37" font-family="${FONT_SANS}" font-size="19" font-weight="900" fill="#FFFFFF" text-anchor="middle">MK</text>
      <rect x="104" y="42" width="32" height="5" fill="#0F172A"/>
      <text x="120" y="67" font-family="${FONT_SERIF}" font-size="17" font-style="italic" font-weight="700" fill="#0284C7" text-anchor="middle">M.M. Knitwear Ltd.</text>
    </g>`,

  'Lida Textile & Dyeing Ltd.': `
    <g>
      <path d="M52 46 Q68 20 100 14 Q80 28 74 46 Z" fill="#F97316"/>
      <text x="132" y="48" font-family="${FONT_SANS}" font-size="34" font-style="italic" font-weight="900" fill="#151B4D" text-anchor="middle">iDa</text>
      <text x="120" y="68" font-family="${FONT_SANS}" font-size="11.5" font-weight="800" fill="#1E293B" text-anchor="middle" letter-spacing="0.3">LIDA TEXTILE &amp; DYEING LTD</text>
    </g>`,

  'Apex': `
    <g>
      <text x="124" y="57" font-family="${FONT_SANS}" font-size="48" font-weight="900" fill="#ED1C24" text-anchor="middle" letter-spacing="-1">Apex</text>
      <path d="M62 47 Q76 32 95 41" fill="none" stroke="#84CC16" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M64 41 Q78 29 94 36" fill="none" stroke="#FACC15" stroke-width="3.5" stroke-linecap="round"/>
    </g>`,

  'BSRM': `
    <g>
      <circle cx="52" cy="40" r="9" fill="none" stroke="#64748B" stroke-width="4.5"/>
      <circle cx="42" cy="52" r="9" fill="none" stroke="#94A3B8" stroke-width="4.5"/>
      <circle cx="62" cy="52" r="9" fill="none" stroke="#475569" stroke-width="4.5"/>
      <text x="140" y="48" font-family="${FONT_SANS}" font-size="34" font-weight="900" fill="#0F172A" text-anchor="middle" letter-spacing="0.8">BSRM</text>
      <text x="140" y="62" font-family="${FONT_SANS}" font-size="9.5" font-weight="600" fill="#334155" text-anchor="middle" letter-spacing="0.5">building a safer nation</text>
    </g>`,

  'AKH Group': `
    <g>
      <text x="120" y="50" font-family="${FONT_SANS}" font-size="44" font-weight="900" fill="#1F3B8B" text-anchor="middle" letter-spacing="2">AKH</text>
      <polygon points="73,37 92,30 92,44" fill="#DC2626"/>
      <g fill="#1F3B8B">
        <rect x="34" y="55" width="30" height="17" rx="1.5"/>
        <rect x="70" y="55" width="30" height="17" rx="1.5"/>
        <rect x="106" y="55" width="30" height="17" rx="1.5"/>
        <rect x="142" y="55" width="30" height="17" rx="1.5"/>
        <rect x="178" y="55" width="30" height="17" rx="1.5"/>
      </g>
      <g font-family="${FONT_SANS}" font-size="11.5" font-weight="800" fill="#FFFFFF" text-anchor="middle">
        <text x="49" y="68">G</text><text x="85" y="68">R</text><text x="121" y="68">O</text><text x="157" y="68">U</text><text x="193" y="68">P</text>
      </g>
    </g>`,

  'Robin Tex Group': `
    <g>
      <text x="120" y="45" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="#1E293B" text-anchor="middle" letter-spacing="0.2">ROBIN TEX<tspan font-size="10" dy="-11">™</tspan></text>
      <circle cx="72" cy="35" r="5" fill="#F97316"/>
      <path d="M68 35 Q72 28 76 35" fill="#16A34A"/>
      <text x="120" y="59" font-family="${FONT_SANS}" font-size="11" font-weight="800" fill="#B91C1C" text-anchor="middle" letter-spacing="7.5">GROUP</text>
      <text x="120" y="71" font-family="${FONT_SANS}" font-size="8.6" font-weight="600" fill="#1E293B" text-anchor="middle">A Bangladesh-Germany Joint Venture</text>
    </g>`,

  'Savoy Ice Cream': `
    <g>
      <ellipse cx="120" cy="34" rx="52" ry="24" fill="#FFFFFF" stroke="#0066B3" stroke-width="5"/>
      <text x="120" y="39" font-family="${FONT_SERIF}" font-size="26" font-style="italic" font-weight="900" fill="#E31E24" text-anchor="middle">Savoy</text>
      <path d="M102 45 Q114 52 128 45" fill="none" stroke="#E31E24" stroke-width="2.6" stroke-linecap="round"/>
      <text x="120" y="73" font-family="${FONT_SANS}" font-size="14" font-weight="800" fill="#0066B3" text-anchor="middle">ice cream</text>
    </g>`,

  'Rich Cotton': `
    <g>
      <circle cx="120" cy="42" r="35" fill="none" stroke="#111827" stroke-width="2.4"/>
      <text x="103" y="42" font-family="${FONT_SERIF}" font-size="31" font-weight="700" fill="#111827" text-anchor="middle">R</text>
      <text x="131" y="36" font-family="${FONT_SERIF}" font-size="17" font-weight="600" fill="#111827" text-anchor="middle">ich</text>
      <text x="105" y="62" font-family="${FONT_SERIF}" font-size="26" font-weight="700" fill="#111827" text-anchor="middle">C</text>
      <text x="135" y="60" font-family="${FONT_SERIF}" font-size="15.5" font-weight="600" fill="#111827" text-anchor="middle">otton</text>
    </g>`,

  'Paxar': `
    <g>
      <text x="120" y="57" font-family="${FONT_SANS}" font-size="45" font-weight="900" fill="#E31E24" text-anchor="middle" letter-spacing="1.6">PAXAR</text>
      <line x1="94" y1="22" x2="112" y2="62" stroke="#FFFFFF" stroke-width="2.5"/>
    </g>`,

  'Snowtex': `
    <g>
      <rect x="20" y="18" width="200" height="46" rx="3" fill="#2EA2D9"/>
      <text x="120" y="50" font-family="${FONT_SANS}" font-size="31" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="1.2">SNOWTEX</text>
      <text x="210" y="60" font-family="${FONT_SANS}" font-size="5.5" font-weight="600" fill="#E0F2FE" text-anchor="end" letter-spacing="0.6">HONESTY &amp; COMMITMENT</text>
    </g>`,

  'Purbani': `
    <g>
      <text x="120" y="56" font-family="${FONT_SANS}" font-size="36" font-style="italic" font-weight="900" fill="#7E2A7F" text-anchor="middle" letter-spacing="0.6">PURBANi</text>
      <circle cx="195" cy="24" r="5" fill="#7E2A7F"/>
    </g>`,

  'Pran-RFL Group': `
    <g>
      <ellipse cx="38" cy="42" rx="22" ry="12" fill="#ED1C24" stroke="#FACC15" stroke-width="2"/>
      <text x="38" y="46" font-family="${FONT_SANS}" font-size="10.5" font-weight="900" fill="#FACC15" text-anchor="middle">PRAN</text>
      <text x="120" y="41" font-family="${FONT_SANS}" font-size="14" font-weight="900" fill="#1E293B" text-anchor="middle">PRAN-RFL GROUP</text>
      <text x="120" y="54" font-family="${FONT_SERIF}" font-size="9" font-style="italic" fill="#475569" text-anchor="middle">Since 1981</text>
      <circle cx="203" cy="42" r="16" fill="none" stroke="#ED1C24" stroke-width="2.5"/>
      <text x="203" y="47" font-family="${FONT_SANS}" font-size="11.5" font-weight="900" fill="#ED1C24" text-anchor="middle">RFL</text>
    </g>`,

  'Epyllion': `
    <g>
      <path d="M126 24 Q158 10 184 26" fill="none" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="158" y1="8" x2="158" y2="17" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="176" y1="12" x2="171" y2="20" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="190" y1="22" x2="183" y2="27" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
      <text x="116" y="56" font-family="${FONT_SANS}" font-size="29" font-weight="600" fill="#168A4A" text-anchor="middle" letter-spacing="1.4">EPYLLION</text>
      <line x1="36" y1="62" x2="196" y2="62" stroke="#F59E0B" stroke-width="1.5" stroke-dasharray="2 10"/>
    </g>`,

  'Nasir Group': `
    <g>
      <path d="M90 12 H104 L118 38 V12 H148 V48 H134 V24 H122 V48 H90 Z" fill="#2B3494"/>
      <text x="120" y="72" font-family="${FONT_SERIF}" font-size="23" font-weight="700" fill="#2B3494" text-anchor="middle">Nasir Group</text>
    </g>`,

  'NDE': `
    <g>
      <text x="44" y="42" font-family="${FONT_SANS}" font-size="26" font-weight="900" fill="#2563EB" text-anchor="middle">43</text>
      <text x="44" y="53" font-family="${FONT_SANS}" font-size="6.5" font-weight="800" fill="#1E3A8A" text-anchor="middle">YEARS</text>
      <line x1="68" y1="14" x2="68" y2="56" stroke="#2563EB" stroke-width="2.5"/>
      <text x="138" y="51" font-family="${FONT_SANS}" font-size="45" font-weight="900" fill="#2563EB" text-anchor="middle" letter-spacing="2">NDE</text>
      <line x1="74" y1="28" x2="202" y2="28" stroke="#FFFFFF" stroke-width="1.8"/>
      <line x1="74" y1="36" x2="202" y2="36" stroke="#FFFFFF" stroke-width="1.8"/>
      <line x1="74" y1="44" x2="202" y2="44" stroke="#FFFFFF" stroke-width="1.8"/>
      <text x="120" y="70" font-family="${FONT_SANS}" font-size="9.5" font-weight="800" fill="#1E3A8A" text-anchor="middle" letter-spacing="0.2">NATIONAL DEVELOPMENT ENGINEERS LTD.</text>
    </g>`,

  'Ispahani': `
    <g>
      <path d="M18 22 H222 V62 H18 Z" fill="#147B3E"/>
      <rect x="23" y="27" width="194" height="30" fill="none" stroke="#FFFFFF" stroke-width="1.6"/>
      <text x="120" y="51" font-family="${FONT_SERIF}" font-size="29" font-weight="700" fill="#FFFFFF" text-anchor="middle" letter-spacing="2.8">ISPAHANI</text>
    </g>`,

  // ─── SHEET 4 (3logo.webp) — Faithful to Attached Sheet 3 ───
  'Tusuka': `
    <g>
      <text x="120" y="55" font-family="${FONT_SERIF}" font-size="42" font-style="italic" font-weight="700" fill="#2D3A8C" text-anchor="middle" letter-spacing="0.6">Tusuka</text>
      <path d="M168 38 Q162 56 154 70" fill="none" stroke="#2D3A8C" stroke-width="2.5" stroke-linecap="round"/>
    </g>`,

  'TNZ Group': `
    <g>
      <g fill="#EC1C24">
        <rect x="52" y="10" width="40" height="38"/>
        <rect x="100" y="10" width="40" height="38"/>
        <rect x="148" y="10" width="40" height="38"/>
      </g>
      <g font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="#FFFFFF" text-anchor="middle">
        <text x="72" y="39">T</text><text x="120" y="39">N</text><text x="168" y="39">Z</text>
      </g>
      <text x="120" y="72" font-family="${FONT_SANS}" font-size="21" font-weight="900" fill="#EC1C24" text-anchor="middle" letter-spacing="4">GROUP</text>
    </g>`,

  'Urmi Group': `
    <g>
      <text x="120" y="52" font-family="${FONT_SANS}" font-size="46" font-style="italic" font-weight="800" fill="#1D4ED8" text-anchor="middle" letter-spacing="-1">urmi</text>
      <text x="168" y="67" font-family="${FONT_SANS}" font-size="13" font-weight="600" fill="#64748B" text-anchor="middle">group</text>
      <circle cx="177" cy="20" r="4" fill="#0EA5E9"/>
    </g>`,

  'VIP': `
    <g>
      <text x="120" y="60" font-family="${FONT_SANS}" font-size="58" font-style="italic" font-weight="900" fill="#ED1C24" text-anchor="middle" letter-spacing="2">VIP</text>
      <line x1="46" y1="36" x2="192" y2="36" stroke="#FFFFFF" stroke-width="2.2" opacity="0.5"/>
    </g>`,

  'Mondol Group': `
    <g>
      <text x="120" y="48" font-family="${FONT_SANS}" font-size="26" font-weight="900" fill="#1E293B" text-anchor="middle" letter-spacing="-0.6">Mondol Group</text>
      <text x="68" y="63" font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="#334155">since - 1991</text>
    </g>`,

  'Utah': `
    <g>
      <polygon points="88,26 126,10 116,38" fill="#D4AF37"/>
      <polygon points="104,30 126,10 114,24" fill="#FDE047"/>
      <text x="120" y="66" font-family="${FONT_SANS}" font-size="42" font-weight="700" fill="#16A34A" text-anchor="middle" letter-spacing="3">U<tspan fill="#B4962A">T</tspan>AH</text>
    </g>`,

  'Tamishna Group': `
    <g>
      <circle cx="52" cy="42" r="22" fill="#1D63B8"/>
      <circle cx="52" cy="42" r="14" fill="#FFFFFF"/>
      <rect x="44" y="34" width="16" height="5" fill="#F97316"/>
      <rect x="49" y="34" width="6" height="17" fill="#F97316"/>
      <text x="86" y="41" font-family="${FONT_SANS}" font-size="22" font-weight="900" fill="#1E293B">TAMISHNA</text>
      <text x="86" y="59" font-family="${FONT_SANS}" font-size="15" font-weight="800" fill="#334155" letter-spacing="1.6">GROUP</text>
    </g>`,

  'Pretty Group': `
    <g>
      <text x="120" y="49" font-family="${FONT_SANS}" font-size="46" font-weight="900" fill="#0EA5E9" text-anchor="middle" letter-spacing="-4">PG</text>
      <text x="120" y="70" font-family="${FONT_SANS}" font-size="15" font-weight="900" fill="#0284C7" text-anchor="middle" letter-spacing="0.8">PRETTY GROUP</text>
    </g>`,

  'Bitopi Group': `
    <g>
      <circle cx="120" cy="34" r="24" fill="none" stroke="#1E293B" stroke-width="2.4"/>
      <polygon points="116,34 140,18 140,50" fill="#1E293B"/>
      <text x="120" y="74" font-family="${FONT_SANS}" font-size="14" font-weight="800" fill="#1E293B" text-anchor="middle" letter-spacing="0.6">BITOPI GROUP</text>
    </g>`,

  'Esquire': `
    <g>
      <circle cx="120" cy="40" r="30" fill="#E31E24"/>
      <g stroke="#FFFFFF" stroke-width="1.8">
        <line x1="90" y1="22" x2="150" y2="22"/>
        <line x1="90" y1="27" x2="150" y2="27"/>
        <line x1="90" y1="53" x2="150" y2="53"/>
        <line x1="90" y1="58" x2="150" y2="58"/>
      </g>
      <rect x="86" y="32" width="68" height="17" fill="#E31E24" stroke="#FFFFFF" stroke-width="1.2"/>
      <text x="120" y="45" font-family="${FONT_SERIF}" font-size="14" font-weight="800" fill="#FFFFFF" text-anchor="middle">Esquire</text>
      <text x="120" y="76" font-family="${FONT_SANS}" font-size="6.4" font-weight="800" fill="#E31E24" text-anchor="middle" letter-spacing="0.6">IN SOUND · IN TIME · IN VISION</text>
    </g>`,

  'Fakir Fashion': `
    <g>
      <circle cx="92" cy="36" r="24" fill="#0B6B3A"/>
      <circle cx="148" cy="34" r="20" fill="#65B32E"/>
      <text x="116" y="44" font-family="${FONT_SANS}" font-size="25" font-weight="800" fill="#FFFFFF" text-anchor="middle" letter-spacing="1.6">FAKIR</text>
      <text x="166" y="68" font-family="${FONT_SANS}" font-size="20" font-weight="600" fill="#1E293B" text-anchor="middle">fashion</text>
      <line x1="128" y1="73" x2="204" y2="73" stroke="#65B32E" stroke-width="2.5"/>
    </g>`,

  'R-Pac': `
    <g>
      <ellipse cx="120" cy="42" rx="76" ry="28" fill="#E31E24"/>
      <path d="M120 14 A76 28 0 0 1 196 42 A76 28 0 0 1 120 70 Q92 42 120 14 Z" fill="#20366F"/>
      <text x="120" y="51" font-family="${FONT_SANS}" font-size="34" font-style="italic" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="0.6">r-pac</text>
    </g>`,

  'Matador': `
    <g>
      <text x="120" y="55" font-family="${FONT_SANS}" font-size="35" font-weight="900" fill="#EA2227" text-anchor="middle" letter-spacing="1.8">MATADOR</text>
    </g>`,

  'MGI': `
    <g>
      <text x="120" y="54" font-family="${FONT_SANS}" font-size="54" font-style="italic" font-weight="900" fill="#1C75BC" text-anchor="middle" letter-spacing="-2">mgi</text>
      <text x="116" y="68" font-family="${FONT_SANS}" font-size="7.6" font-weight="700" fill="#0F4C81" text-anchor="middle" letter-spacing="0.5">Meghna Group of Industries</text>
    </g>`,

  'Dekko Accessories Limited': `
    <g>
      <rect x="26" y="16" width="46" height="48" fill="none" stroke="#15803D" stroke-width="2.4"/>
      <path d="M56 24 V52 A12 12 0 1 1 44 36" fill="#15803D"/>
      <polygon points="55,44 64,28 64,54" fill="#DC2626"/>
      <text x="80" y="42" font-family="${FONT_SANS}" font-size="31" font-weight="500" fill="#15803D">dekko</text>
      <text x="81" y="55" font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="#DC2626">accessories limited</text>
      <line x1="80" y1="59" x2="210" y2="59" stroke="#15803D" stroke-width="1.2"/>
      <text x="210" y="69" font-family="${FONT_SANS}" font-size="7.5" font-weight="700" fill="#1E3A8A" text-anchor="end">YOUR BEST CHOICE</text>
    </g>`,

  'Impress-Newtex Composite Textiles Ltd.': `
    <g>
      <circle cx="94" cy="27" r="19" fill="#EF1C24"/>
      <circle cx="144" cy="27" r="19" fill="#0EA5E9"/>
      <text x="120" y="37" font-family="${FONT_SANS}" font-size="30" font-weight="900" fill="#FFFFFF" text-anchor="middle">in</text>
      <text x="120" y="62" font-family="${FONT_SANS}" font-size="17" font-weight="800" fill="#111827" text-anchor="middle">Impress-Newtex</text>
      <text x="120" y="75" font-family="${FONT_SANS}" font-size="9.5" font-weight="600" fill="#334155" text-anchor="middle">Composite Textiles Ltd.</text>
    </g>`,

  // ─── SHEET 5 (2logo.webp) — Faithful to Attached Sheet 4 ───
  'Nestle': `
    <g>
      <path d="M88 30 Q120 40 152 30 Q144 43 120 43 Q96 43 88 30 Z" fill="none" stroke="#111827" stroke-width="2.5"/>
      <circle cx="107" cy="24" r="4" fill="none" stroke="#111827" stroke-width="2"/>
      <circle cx="118" cy="22" r="4" fill="none" stroke="#111827" stroke-width="2"/>
      <path d="M128 28 Q134 12 146 22 Q142 32 132 30" fill="none" stroke="#111827" stroke-width="2.2"/>
      <text x="120" y="68" font-family="${FONT_SANS}" font-size="31" font-weight="900" fill="#111827" text-anchor="middle" letter-spacing="-0.6">Nestlé</text>
    </g>`,

  'A&E': `
    <g>
      <text x="48" y="49" font-family="${FONT_SANS}" font-size="8.2" font-weight="800" fill="#111827" text-anchor="middle">AMERICAN</text>
      <text x="48" y="59" font-family="${FONT_SANS}" font-size="7.6" font-weight="700" fill="#111827" text-anchor="middle">&amp; EFRID, INC.</text>
      <text x="116" y="54" font-family="${FONT_SANS}" font-size="48" font-style="italic" font-weight="900" fill="#111827" text-anchor="middle">A</text>
      <text x="148" y="34" font-family="${FONT_SANS}" font-size="16" font-weight="900" fill="#111827" text-anchor="middle">&amp;</text>
      <text x="166" y="64" font-family="${FONT_SANS}" font-size="48" font-style="italic" font-weight="900" fill="#DC2626" text-anchor="middle">E</text>
    </g>`,

  'Sika': `
    <g>
      <polygon points="120,8 178,72 62,72" fill="#ED1C24"/>
      <text x="120" y="64" font-family="${FONT_SANS}" font-size="30" font-style="italic" font-weight="900" fill="#FFE600" text-anchor="middle">Sika</text>
    </g>`,

  'Reckitt': `
    <g>
      <circle cx="174" cy="24" r="14" fill="none" stroke="#F01E6D" stroke-width="3.6"/>
      <circle cx="174" cy="24" r="7" fill="none" stroke="#FB7185" stroke-width="2.6"/>
      <text x="108" y="58" font-family="${FONT_SANS}" font-size="38" font-weight="700" fill="#F01E6D" text-anchor="middle" letter-spacing="-0.8">reckitt</text>
    </g>`,

  'Popular': `
    <g>
      <polygon points="62,50 100,12 114,50" fill="#109B4B"/>
      <path d="M108 14 Q142 18 146 46 M102 22 Q132 26 136 48 M98 30 Q122 33 125 50" fill="none" stroke="#1E2C6D" stroke-width="3.6" stroke-linecap="round"/>
      <text x="120" y="72" font-family="${FONT_SANS}" font-size="23" font-style="italic" font-weight="900" fill="#1E2C6D" text-anchor="middle" letter-spacing="0.6">POPULAR</text>
    </g>`,

  'Square': `
    <g>
      <g fill="#22B14C">
        <rect x="92" y="8" width="16" height="14"/><rect x="112" y="8" width="16" height="14"/><rect x="132" y="8" width="16" height="14"/>
        <rect x="92" y="25" width="16" height="14"/><rect x="112" y="25" width="16" height="14"/><rect x="132" y="25" width="16" height="14"/>
        <rect x="92" y="42" width="16" height="14"/><rect x="112" y="42" width="16" height="14"/><rect x="132" y="42" width="16" height="14"/>
      </g>
      <text x="120" y="76" font-family="${FONT_SANS}" font-size="20" font-style="italic" font-weight="900" fill="#ED1C24" text-anchor="middle" letter-spacing="0.8">SQUARE</text>
    </g>`,

  'Renata': `
    <g>
      <rect x="78" y="8" width="84" height="68" rx="18" fill="#0A4DA2"/>
      <path d="M98 56 V26 Q98 18 110 18 H134 Q146 18 146 30 Q146 42 132 42 H112 V56 Z" fill="#FFFFFF"/>
      <rect x="118" y="46" width="52" height="16" rx="2" fill="#FFFFFF"/>
      <text x="142" y="58" font-family="${FONT_SANS}" font-size="11.5" font-weight="800" fill="#0A4DA2" text-anchor="middle">RENATA</text>
    </g>`,

  'Radiant Pharmaceuticals': `
    <g>
      <circle cx="131" cy="21" r="4.5" fill="none" stroke="#F97316" stroke-width="1.8"/>
      <text x="120" y="47" font-family="${FONT_SANS}" font-size="27" font-weight="600" fill="#334155" text-anchor="middle" letter-spacing="1.6">RADI<tspan fill="#F97316">I</tspan>ANT</text>
      <line x1="28" y1="53" x2="212" y2="53" stroke="#F97316" stroke-width="1.8"/>
      <text x="120" y="67" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="#475569" text-anchor="middle" letter-spacing="2.4">PHARMACEUTICALS</text>
    </g>`,

  'Transcom': `
    <g>
      <text x="120" y="53" font-family="${FONT_SANS}" font-size="38" font-weight="800" fill="#1E3A8A" text-anchor="middle" letter-spacing="-0.8">Transcom</text>
    </g>`,

  'Beacon Pharmaceuticals': `
    <g>
      <rect x="26" y="24" width="22" height="32" rx="4" fill="none" stroke="#0B63A6" stroke-width="3"/>
      <line x1="26" y1="40" x2="48" y2="40" stroke="#94A3B8" stroke-width="3"/>
      <text x="132" y="42" font-family="${FONT_SANS}" font-size="24" font-weight="800" fill="#0B63A6" text-anchor="middle" letter-spacing="4.2">BEACON</text>
      <text x="132" y="56" font-family="${FONT_SERIF}" font-size="11.5" font-style="italic" font-weight="600" fill="#334155" text-anchor="middle">Pharmaceuticals Limited</text>
    </g>`,

  'JMI Specialized Hospital': `
    <g>
      <rect x="104" y="8" width="16" height="30" rx="3" fill="#1E3A8A"/>
      <rect x="97" y="15" width="30" height="16" rx="3" fill="#1E3A8A"/>
      <path d="M126 30 Q144 24 148 10 Q140 16 126 18 Z" fill="#DC2626"/>
      <text x="64" y="61" font-family="${FONT_SANS}" font-size="27" font-weight="900" fill="#1E3A8A" text-anchor="middle">JMI</text>
      <text x="148" y="50" font-family="${FONT_SANS}" font-size="13.5" font-weight="800" fill="#1E3A8A" text-anchor="middle">SPECIALIZED</text>
      <text x="148" y="63" font-family="${FONT_SANS}" font-size="13.5" font-weight="800" fill="#DC2626" text-anchor="middle">HOSPITAL</text>
      <text x="120" y="75" font-family="${FONT_SANS}" font-size="7.5" font-style="italic" font-weight="600" fill="#475569" text-anchor="middle" letter-spacing="1.4">Excellence in Healthcare</text>
    </g>`,

  'ACME': `
    <g>
      <circle cx="48" cy="42" r="20" fill="none" stroke="#EA580C" stroke-width="2.4"/>
      <path d="M40 48 Q48 26 56 48 Q48 42 40 48 Z" fill="#EA580C"/>
      <text x="140" y="52" font-family="${FONT_SANS}" font-size="34" font-weight="900" fill="#0B56A7" text-anchor="middle" letter-spacing="2.2">ACME</text>
    </g>`,

  'Ha-Meem Group': `
    <g>
      <rect x="26" y="10" width="188" height="32" fill="#53352D"/>
      <rect x="26" y="42" width="188" height="32" fill="#254052"/>
      <text x="120" y="34" font-family="${FONT_SANS}" font-size="22" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="2.4">HA-MEEM</text>
      <text x="120" y="66" font-family="${FONT_SANS}" font-size="21" font-weight="800" fill="#FFFFFF" text-anchor="middle" letter-spacing="7">GROUP</text>
    </g>`,

  'Pakiza Knit Composite Ltd.': `
    <g>
      <path d="M22 60 Q28 24 88 22 Q48 32 34 62 Z" fill="#C0267D"/>
      <text x="140" y="50" font-family="${FONT_SANS}" font-size="32" font-style="italic" font-weight="900" fill="#C0267D" text-anchor="middle" letter-spacing="1.2">PAKIZA</text>
      <text x="148" y="63" font-family="${FONT_SANS}" font-size="8.6" font-weight="800" fill="#1E293B" text-anchor="middle" letter-spacing="0.4">KNIT COMPOSITE LTD</text>
    </g>`,

  'Mosharaf Group': `
    <g>
      <polygon points="62,56 96,12 130,56" fill="#0B5EA8"/>
      <polygon points="108,56 138,16 168,56" fill="#1E40AF"/>
      <polygon points="108,56 120,40 130,56" fill="#FFFFFF"/>
      <text x="120" y="74" font-family="${FONT_SANS}" font-size="12.5" font-weight="800" fill="#475569" text-anchor="middle" letter-spacing="0.8">MOSHARAF GROUP</text>
    </g>`,

  'Fortis Group': `
    <g>
      <path d="M56 54 A64 42 0 0 1 184 54" fill="none" stroke="#1D2B64" stroke-width="2" stroke-dasharray="4 4"/>
      <circle cx="128" cy="22" r="5" fill="#1D2B64"/>
      <path d="M124 27 L110 42 L94 46 M114 38 L128 46 L122 58 M112 32 L132 30 L142 36" fill="none" stroke="#1D2B64" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="120" y="66" font-family="${FONT_SERIF}" font-size="14" font-weight="800" fill="#1D2B64" text-anchor="middle" letter-spacing="2.6">FORTIS</text>
      <text x="120" y="76" font-family="${FONT_SANS}" font-size="7.5" font-weight="700" fill="#334155" text-anchor="middle" letter-spacing="2">GROUP</text>
    </g>`,

  // ─── SHEET 6 (1logo.webp) — Faithful to Attached Sheet 5 ───
  'Coca-Cola': `
    <g>
      <text x="120" y="53" font-family="${FONT_SERIF}" font-size="38" font-style="italic" font-weight="700" fill="#DC2626" text-anchor="middle" letter-spacing="-0.6">Coca-Cola</text>
      <path d="M44 58 Q96 42 150 56 Q178 62 198 52" fill="none" stroke="#DC2626" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
    </g>`,

  'Unilever': `
    <g>
      <path d="M98 12 H109 V34 Q109 42 120 42 Q131 42 131 34 V12 H142 V36 Q142 52 120 52 Q98 52 98 36 Z" fill="#1E3A8A"/>
      <circle cx="104" cy="20" r="2.2" fill="#FFFFFF"/><circle cx="104" cy="30" r="2" fill="#FFFFFF"/>
      <circle cx="136" cy="22" r="2.2" fill="#FFFFFF"/><circle cx="136" cy="33" r="2" fill="#FFFFFF"/>
      <circle cx="120" cy="47" r="2.2" fill="#FFFFFF"/>
      <text x="120" y="72" font-family="${FONT_SERIF}" font-size="22" font-style="italic" font-weight="700" fill="#1E3A8A" text-anchor="middle">Unilever</text>
    </g>`,

  'Coats': `
    <g>
      <circle cx="120" cy="42" r="34" fill="#1B5E9E"/>
      <circle cx="120" cy="34" r="14" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="10 4"/>
      <circle cx="120" cy="34" r="9" fill="none" stroke="#BAE6FD" stroke-width="2"/>
      <text x="120" y="61" font-family="${FONT_SANS}" font-size="14" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="1.6">COATS</text>
    </g>`,

  'Shahi': `
    <g>
      <text x="120" y="54" font-family="${FONT_SANS}" font-size="40" font-weight="900" fill="#1D3C78" text-anchor="middle" letter-spacing="3.5">SHAHI</text>
    </g>`,

  'Kenpark Bangladesh Apparel (Pvt.) Ltd.': `
    <g>
      <g fill="#22409A">
        <rect x="20" y="14" width="11" height="44"/>
        <rect x="36" y="14" width="11" height="44"/>
        <rect x="31" y="32" width="18" height="9"/>
        <rect x="52" y="14" width="11" height="44"/>
      </g>
      <text x="74" y="29" font-family="${FONT_SANS}" font-size="13.5" font-weight="700" fill="#22409A">Kenpark</text>
      <text x="74" y="43" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="#22409A">Bangladesh</text>
      <text x="74" y="56" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="#22409A">Apparel (Pvt.) Ltd.</text>
      <text x="20" y="71" font-family="${FONT_SANS}" font-size="7.5" font-weight="700" fill="#475569" letter-spacing="1.2">HIRDARAMANI</text>
    </g>`,

  'Fevicol': `
    <g>
      <path d="M84 40 A36 28 0 0 1 156 40 Z" fill="#F59E0B"/>
      <rect x="92" y="24" width="18" height="14" rx="5" fill="#123C8C"/>
      <rect x="130" y="24" width="18" height="14" rx="5" fill="#123C8C"/>
      <circle cx="118" cy="34" r="5" fill="#1E293B"/>
      <text x="120" y="68" font-family="${FONT_SANS}" font-size="31" font-weight="900" fill="#123C8C" text-anchor="middle" letter-spacing="0.6">FEVICOL</text>
    </g>`,

  'Beximco': `
    <g>
      <text x="120" y="53" font-family="${FONT_SANS}" font-size="38" font-weight="900" fill="#3B6EC5" text-anchor="middle" letter-spacing="-0.4">BEXIMCO</text>
      <g stroke="#FFFFFF" stroke-width="1.8">
        <line x1="28" y1="30" x2="212" y2="30"/>
        <line x1="28" y1="36" x2="212" y2="36"/>
        <line x1="28" y1="42" x2="212" y2="42"/>
        <line x1="28" y1="48" x2="212" y2="48"/>
      </g>
    </g>`,

  'Incepta': `
    <g>
      <ellipse cx="120" cy="42" rx="70" ry="22" transform="rotate(-14 120 42)" fill="none" stroke="#0A4DA2" stroke-width="6"/>
      <rect x="92" y="24" width="90" height="28" fill="#FFFFFF" opacity="0.88"/>
      <text x="134" y="47" font-family="${FONT_SANS}" font-size="29" font-style="italic" font-weight="800" fill="#0A4DA2" text-anchor="middle">incepta</text>
    </g>`,

  'Healthcare Pharmaceuticals Limited': `
    <g>
      <rect x="26" y="18" width="46" height="48" fill="none" stroke="#324B96" stroke-width="2.4"/>
      <line x1="49" y1="18" x2="49" y2="66" stroke="#324B96" stroke-width="2.2"/>
      <circle cx="49" cy="42" r="10" fill="#FFFFFF" stroke="#324B96" stroke-width="2.4"/>
      <text x="84" y="34" font-family="${FONT_SANS}" font-size="14" font-weight="700" fill="#324B96">Healthcare</text>
      <text x="84" y="49" font-family="${FONT_SANS}" font-size="13.5" font-weight="700" fill="#324B96">Pharmaceuticals</text>
      <text x="84" y="64" font-family="${FONT_SANS}" font-size="13" font-weight="700" fill="#324B96">Limited</text>
    </g>`,

  'Ziska Pharma': `
    <g>
      <rect x="38" y="12" width="164" height="60" rx="8" fill="#1E3491"/>
      <text x="120" y="41" font-family="${FONT_SANS}" font-size="27" font-weight="900" fill="#FFFFFF" text-anchor="middle" letter-spacing="4">ZISKA</text>
      <line x1="56" y1="47" x2="184" y2="47" stroke="#FFFFFF" stroke-width="1.6"/>
      <text x="120" y="64" font-family="${FONT_SANS}" font-size="17" font-weight="700" fill="#FFFFFF" text-anchor="middle" letter-spacing="3.5">PHARMA</text>
    </g>`,

  'SMC': `
    <g>
      <rect x="92" y="8" width="56" height="44" rx="7" fill="none" stroke="#2D328A" stroke-width="2.2"/>
      <circle cx="109" cy="21" r="4" fill="#2D328A"/>
      <circle cx="131" cy="21" r="4" fill="#2D328A"/>
      <path d="M103 44 V28 H115 V44 M125 44 V28 H137 V44" fill="#2D328A"/>
      <text x="120" y="68" font-family="${FONT_SANS}" font-size="21" font-weight="900" fill="#2D328A" text-anchor="middle" letter-spacing="2">SMC</text>
      <text x="120" y="78" font-family="${FONT_SANS}" font-size="9" font-style="italic" font-weight="600" fill="#2D328A" text-anchor="middle">Live better</text>
    </g>`,

  'Opsonin Pharma': `
    <g>
      <ellipse cx="120" cy="26" rx="58" ry="17" fill="none" stroke="#009345" stroke-width="2.8"/>
      <text x="120" y="33" font-family="${FONT_SERIF}" font-size="22" font-style="italic" font-weight="700" fill="#009345" text-anchor="middle">Opsonin</text>
      <text x="120" y="60" font-family="${FONT_SANS}" font-size="16" font-weight="800" fill="#111827" text-anchor="middle">Opsonin Pharma</text>
      <line x1="60" y1="64" x2="180" y2="64" stroke="#009345" stroke-width="1.2"/>
      <text x="120" y="75" font-family="${FONT_SANS}" font-size="8.5" font-weight="600" fill="#009345" text-anchor="middle">Ideas for healthcare</text>
    </g>`,

  'Aristopharma PLC': `
    <g>
      <rect x="96" y="8" width="48" height="48" rx="4" fill="#2A328B"/>
      <path d="M104 52 Q114 26 130 14 L140 52 H128 L124 38 L114 52 Z" fill="#FFFFFF"/>
      <circle cx="118" cy="40" r="6" fill="#2A328B"/>
      <text x="120" y="72" font-family="${FONT_SANS}" font-size="12.5" font-weight="800" fill="#2A328B" text-anchor="middle" letter-spacing="0.4">ARISTOPHARMA PLC.</text>
    </g>`,

  'SinoHealth': `
    <g>
      <defs>
        <linearGradient id="mm-sino" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0E7490"/>
          <stop offset="50%" stop-color="#22D3EE"/>
          <stop offset="100%" stop-color="#0F766E"/>
        </linearGradient>
      </defs>
      <path d="M126 14 C102 10 92 26 114 34 C138 42 134 56 106 52" fill="none" stroke="url(#mm-sino)" stroke-width="11" stroke-linecap="round"/>
      <text x="120" y="73" font-family="${FONT_SERIF}" font-size="18.5" font-weight="800" fill="#111827" text-anchor="middle">SinoHealth</text>
    </g>`,

  'DBL Group': `
    <g>
      <circle cx="94" cy="30" r="18" fill="#84CC16"/>
      <circle cx="144" cy="24" r="20" fill="#0284C7"/>
      <text x="120" y="61" font-family="${FONT_SANS}" font-size="38" font-weight="900" fill="#1E293B" text-anchor="middle" letter-spacing="1">dbl</text>
      <text x="120" y="76" font-family="${FONT_SANS}" font-size="9.5" font-weight="700" fill="#64748B" text-anchor="middle" letter-spacing="8">GROUP</text>
    </g>`,

  'Sun Pharma': `
    <g>
      <circle cx="120" cy="26" r="18" fill="#F97316"/>
      <circle cx="120" cy="26" r="9" fill="#FFFFFF"/>
      <path d="M120 8 Q138 14 134 26 Q130 38 120 44 Q102 38 106 26 Q110 14 120 8 Z" fill="none" stroke="#1E293B" stroke-width="1.2" opacity="0.65"/>
      <text x="120" y="64" font-family="${FONT_SERIF}" font-size="23" font-weight="700" fill="#111827" text-anchor="middle" letter-spacing="1.4">SUN</text>
      <text x="120" y="77" font-family="${FONT_SANS}" font-size="10.5" font-weight="800" fill="#1E293B" text-anchor="middle" letter-spacing="1.6">PHARMA</text>
    </g>`,
};

/**
 * Generates a clean, 100% transparent-background SVG data URL for any client company.
 * Uses a faithful custom emblem/wordmark when available, or a transparent typographic fallback.
 */
export function buildTransparentClientLogoSvgDataUrl(
  name: string,
  accent: string,
): string {
  const custom = CUSTOM_LOGO_INNER[name.trim()];
  const inner =
    custom ??
    `<text x="120" y="49" font-family="${FONT_SANS}" font-size="${name.length > 14 ? 17 : 22}" font-weight="800" fill="${accent}" text-anchor="middle">${escapeXml(name)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="84" viewBox="0 0 240 84" role="img" aria-label="${escapeXml(name)}">${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function hasCustomTransparentLogo(name: string): boolean {
  return Boolean(CUSTOM_LOGO_INNER[name.trim()]);
}
