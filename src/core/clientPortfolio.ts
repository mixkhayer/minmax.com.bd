import { ClientShowcaseRecord } from './types';
import { buildTransparentClientLogoSvgDataUrl } from './clientLogos';

export interface OfficialClientSeedEntry {
  index: number;
  sheetNumber: 1 | 2 | 3 | 4 | 5 | 6;
  sheetFile: '6-logo.webp' | '5-logo.webp' | '4logo.webp' | '3logo.webp' | '2logo.webp' | '1logo.webp';
  name: string;
  industry: string;
  projectType: string;
  country: string;
  year: number;
  featured: boolean;
  accent: string;
  bg: string;
}

export const LOGO_SHEET_METADATA: Array<{
  sheetNumber: 1 | 2 | 3 | 4 | 5 | 6;
  sheetFile: OfficialClientSeedEntry['sheetFile'];
  label: string;
  count: number;
}> = [
  { sheetNumber: 1, sheetFile: '6-logo.webp', label: 'Sheet 1 · 6-logo.webp', count: 16 },
  { sheetNumber: 2, sheetFile: '5-logo.webp', label: 'Sheet 2 · 5-logo.webp', count: 16 },
  { sheetNumber: 3, sheetFile: '4logo.webp', label: 'Sheet 3 · 4logo.webp', count: 16 },
  { sheetNumber: 4, sheetFile: '3logo.webp', label: 'Sheet 4 · 3logo.webp', count: 16 },
  { sheetNumber: 5, sheetFile: '2logo.webp', label: 'Sheet 5 · 2logo.webp', count: 16 },
  { sheetNumber: 6, sheetFile: '1logo.webp', label: 'Sheet 6 · 1logo.webp', count: 16 },
];

type RawClientTuple = [
  name: string,
  industry: string,
  projectType: string,
  accent: string,
  bg: string,
  featured?: boolean,
  year?: number,
];

const SHEET_1: RawClientTuple[] = [
  ['3i Logistics', 'Logistics & 3PL', 'Selective Pallet Rack', '#0F4C81', '#EFF6FF', true, 2023],
  ['Quality Feeds Limited', 'Agro & Feeds', 'Heavy-Duty Pallet Rack', '#166534', '#F0FDF4', false, 2022],
  ['Textown Group', 'RMG & Textiles', 'Mezzanine & Garments Rack', '#1D4ED8', '#EFF6FF', false, 2021],
  ['Divine Group', 'RMG & Textiles', 'Longspan & Carton Flow', '#7C2D12', '#FFF7ED', false, 2022],
  ['Auko-Tex Group', 'RMG & Textiles', 'Multi-Tier Mezzanine Rack', '#0F766E', '#F0FDFA', false, 2023],
  ['IFAD', 'Conglomerate & FMCG', 'Selective & Drive-In Rack', '#B91C1C', '#FEF2F2', true, 2020],
  ['Surma Garments Ltd.', 'RMG & Textiles', 'Garments Storage Shelving', '#334155', '#F8FAFC', false, 2022],
  ['BestinBrands', 'RMG & Textiles', 'Carton & Accessories Rack', '#4338CA', '#EEF2FF', false, 2023],
  ['Triple Apparels Limited', 'RMG & Textiles', 'Mezzanine & Work Tables', '#0369A1', '#F0F9FF', false, 2022],
  ['Global Label', 'Packaging & Labels', 'Medium-Duty Longspan Rack', '#6D28D9', '#F5F3FF', false, 2023],
  ['K.A Design Wear Limited', 'RMG & Textiles', 'Boltless Archive & Carton Rack', '#BE123C', '#FFF1F2', false, 2021],
  ['Pacific Jeans', 'RMG & Textiles', 'High-Bay Selective Pallet Rack', '#1E3A8A', '#EFF6FF', true, 2019],
  ['ITL', 'Packaging & Labels', 'Pick-Pack Shelving System', '#0E7490', '#ECFEFF', false, 2023],
  ['Agami Accessories Limited', 'Packaging & Labels', 'Bin & Accessories Shelving', '#047857', '#ECFDF5', false, 2022],
  ['IHM', 'Packaging & Labels', 'Slotted Angle & Carton Rack', '#475569', '#F8FAFC', false, 2023],
  ['FCI', 'RMG & Textiles', 'Multi-Tier Garments Rack', '#9A3412', '#FFF7ED', false, 2022],
];

const SHEET_2: RawClientTuple[] = [
  ['Texeurop (BD) Ltd.', 'RMG & Textiles', 'Mezzanine & Inspection Rack', '#1E40AF', '#EFF6FF', false, 2022],
  ['Asian Apparel', 'RMG & Textiles', 'High-Density Carton Rack', '#0F766E', '#F0FDFA', false, 2021],
  ['Shah Cement', 'Industrial & Construction', 'Heavy-Duty Cantilever & Pallet', '#B91C1C', '#FEF2F2', true, 2020],
  ['Sakata Inx', 'Chemicals & Coatings', 'Drum & Pallet Storage Rack', '#0369A1', '#F0F9FF', false, 2023],
  ['FB Footwear Ltd.', 'Footwear & Leather', 'Multi-Tier Shoe Box Rack', '#7E22CE', '#FAF5FF', false, 2022],
  ['Meghna Executive Holdings', 'Conglomerate & FMCG', 'Automotive Parts & Pallet Rack', '#1E293B', '#F8FAFC', false, 2022],
  ['New Asia', 'RMG & Textiles', 'Longspan & Fabric Roll Rack', '#047857', '#ECFDF5', false, 2021],
  ['ACI Foods Limited', 'FMCG & Food', 'Drive-In & Selective Rack', '#C2410C', '#FFF7ED', true, 2020],
  ['Haoliwang', 'Packaging & Labels', 'Heavy-Duty Carton Rack', '#3730A3', '#EEF2FF', false, 2023],
  ['Runner', 'Automotive & Telecom', 'Spare Parts & Pallet Rack', '#DC2626', '#FEF2F2', true, 2021],
  ['Auto Crop Care Limited', 'Agro & Feeds', 'Chemical Pallet Storage Rack', '#15803D', '#F0FDF4', false, 2022],
  ['Amico', 'Pharmaceuticals & Healthcare', 'Cleanroom & Longspan Rack', '#0284C7', '#F0F9FF', false, 2022],
  ['Excel Telecom', 'Automotive & Telecom', 'High-Security Device Shelving', '#1D4ED8', '#EFF6FF', false, 2021],
  ['RSGT Bangladesh', 'Logistics & 3PL', 'Port Yard & Spare Parts Rack', '#0F4C81', '#EFF6FF', true, 2024],
  ['Blue Planet', 'RMG & Textiles', 'Mezzanine & Carton Flow', '#0E7490', '#ECFEFF', false, 2022],
  ['BTEX Global', 'RMG & Textiles', 'Fabric Roll & Trim Rack', '#4338CA', '#EEF2FF', false, 2023],
];

const SHEET_3: RawClientTuple[] = [
  ['M.M. Knitwear Ltd.', 'RMG & Textiles', 'Knitwear Carton & Bin Rack', '#1E3A8A', '#EFF6FF', false, 2022],
  ['Lida Textile & Dyeing Ltd.', 'RMG & Textiles', 'Dyeing Chemical & Yarn Rack', '#0F766E', '#F0FDFA', false, 2021],
  ['Apex', 'Footwear & Leather', 'High-Density Retail DC Rack', '#991B1B', '#FEF2F2', true, 2019],
  ['BSRM', 'Industrial & Construction', 'Heavy-Duty Industrial & Tool Rack', '#B91C1C', '#FEF2F2', true, 2019],
  ['AKH Group', 'RMG & Textiles', 'Multi-Tier RMG Mezzanine', '#0369A1', '#F0F9FF', false, 2021],
  ['Robin Tex Group', 'RMG & Textiles', 'Selective Pallet & Yarn Rack', '#4F46E5', '#EEF2FF', false, 2022],
  ['Savoy Ice Cream', 'FMCG & Food', 'Cold Chain Drive-In Rack', '#0284C7', '#F0F9FF', false, 2022],
  ['Rich Cotton', 'RMG & Textiles', 'Fabric Roll & Longspan Rack', '#15803D', '#F0FDF4', false, 2023],
  ['Paxar', 'Packaging & Labels', 'Precision Label Shelving', '#6D28D9', '#F5F3FF', false, 2022],
  ['Snowtex', 'RMG & Textiles', 'Outerwear Pallet & Carton Rack', '#0E7490', '#ECFEFF', true, 2020],
  ['Purbani', 'RMG & Textiles', 'Yarn & Finished Goods Rack', '#1E40AF', '#EFF6FF', false, 2021],
  ['Pran-RFL Group', 'Conglomerate & FMCG', 'High-Bay Selective & Double-Deep', '#DC2626', '#FEF2F2', true, 2018],
  ['Epyllion', 'RMG & Textiles', 'Central Accessories & DC Rack', '#0F766E', '#F0FDFA', true, 2020],
  ['Nasir Group', 'Industrial & Construction', 'Heavy-Duty Pallet Storage', '#334155', '#F8FAFC', false, 2021],
  ['NDE', 'Industrial & Construction', 'Engineering Parts & Steel Rack', '#92400E', '#FFFBEB', false, 2022],
  ['Ispahani', 'FMCG & Food', 'Tea & Consumer Goods Pallet Rack', '#166534', '#F0FDF4', true, 2019],
];

const SHEET_4: RawClientTuple[] = [
  ['Tusuka', 'RMG & Textiles', 'Denim & Carton Pallet Rack', '#1E3A8A', '#EFF6FF', false, 2021],
  ['TNZ Group', 'RMG & Textiles', 'RMG Accessories & Flow Rack', '#0F766E', '#F0FDFA', false, 2022],
  ['Urmi Group', 'RMG & Textiles', 'Multi-Tier Mezzanine System', '#1D4ED8', '#EFF6FF', false, 2021],
  ['VIP', 'Industrial & Construction', 'Consumer Storage & Pallet Rack', '#B91C1C', '#FEF2F2', false, 2022],
  ['Mondol Group', 'RMG & Textiles', 'Yarn & Garments Warehouse Rack', '#047857', '#ECFDF5', false, 2021],
  ['Utah', 'RMG & Textiles', 'Longspan & Accessories Rack', '#475569', '#F8FAFC', false, 2022],
  ['Tamishna Group', 'RMG & Textiles', 'Selective Pallet & Carton Rack', '#7C2D12', '#FFF7ED', false, 2022],
  ['Pretty Group', 'RMG & Textiles', 'Mezzanine & Garments Shelving', '#BE185D', '#FDF2F8', false, 2021],
  ['Bitopi Group', 'RMG & Textiles', 'High-Density Fabric & Trim Rack', '#3730A3', '#EEF2FF', false, 2020],
  ['Esquire', 'RMG & Textiles', 'Appliance & Textile Pallet Rack', '#0F4C81', '#EFF6FF', false, 2021],
  ['Fakir Fashion', 'RMG & Textiles', 'Knitwear DC & Carton Rack', '#0E7490', '#ECFEFF', false, 2021],
  ['R-Pac', 'Packaging & Labels', 'RFID & Trim Bin Shelving', '#6D28D9', '#F5F3FF', false, 2023],
  ['Matador', 'FMCG & Food', 'FMCG & Stationery Pallet Rack', '#DC2626', '#FEF2F2', false, 2021],
  ['MGI', 'Conglomerate & FMCG', 'High-Bay Distribution Center Rack', '#0369A1', '#F0F9FF', true, 2019],
  ['Dekko Accessories Limited', 'Packaging & Labels', 'Multi-Tier Accessories Rack', '#15803D', '#F0FDF4', false, 2022],
  ['Impress-Newtex Composite Textiles Ltd.', 'RMG & Textiles', 'Composite Textile Pallet Rack', '#1E40AF', '#EFF6FF', false, 2022],
];

const SHEET_5: RawClientTuple[] = [
  ['Nestle', 'FMCG & Food', 'Heavy-Duty FIFO & Pallet Rack', '#0369A1', '#F0F9FF', true, 2019],
  ['A&E', 'Packaging & Labels', 'Thread & Industrial Coil Rack', '#991B1B', '#FEF2F2', false, 2022],
  ['Sika', 'Chemicals & Coatings', 'Chemical Drum & Selective Rack', '#B45309', '#FFFBEB', false, 2021],
  ['Reckitt', 'FMCG & Food', 'High-Bay FMCG Selective Rack', '#BE123C', '#FFF1F2', true, 2019],
  ['Popular', 'Pharmaceuticals & Healthcare', 'Pharma Pallet & Cold Store Rack', '#0F766E', '#F0FDFA', false, 2020],
  ['Square', 'Pharmaceuticals & Healthcare', 'AS/RS-Ready & Heavy Pallet Rack', '#1E3A8A', '#EFF6FF', true, 2018],
  ['Renata', 'Pharmaceuticals & Healthcare', 'FIFO & Cleanroom Storage Rack', '#0E7490', '#ECFEFF', true, 2020],
  ['Radiant Pharmaceuticals', 'Pharmaceuticals & Healthcare', 'Selective & Longspan Rack', '#1D4ED8', '#EFF6FF', false, 2021],
  ['Transcom', 'Conglomerate & FMCG', 'Central Distribution Center Rack', '#166534', '#F0FDF4', true, 2019],
  ['Beacon Pharmaceuticals', 'Pharmaceuticals & Healthcare', 'Pharma Warehouse Pallet Rack', '#047857', '#ECFDF5', false, 2021],
  ['JMI Specialized Hospital', 'Pharmaceuticals & Healthcare', 'Medical Archive & Supply Rack', '#0284C7', '#F0F9FF', false, 2023],
  ['ACME', 'Pharmaceuticals & Healthcare', 'Heavy-Duty Pharma Pallet Rack', '#B91C1C', '#FEF2F2', false, 2020],
  ['Ha-Meem Group', 'RMG & Textiles', 'Large-Scale RMG Mezzanine & DC', '#334155', '#F8FAFC', true, 2019],
  ['Pakiza Knit Composite Ltd.', 'RMG & Textiles', 'Composite Knitwear Pallet Rack', '#6D28D9', '#F5F3FF', false, 2021],
  ['Mosharaf Group', 'RMG & Textiles', 'Spinning & Yarn Pallet Rack', '#9A3412', '#FFF7ED', false, 2022],
  ['Fortis Group', 'RMG & Textiles', 'RMG Carton & Garments Rack', '#1E293B', '#F8FAFC', false, 2022],
];

const SHEET_6: RawClientTuple[] = [
  ['Coca-Cola', 'FMCG & Food', 'Beverage Drive-In & Pallet Rack', '#DC2626', '#FEF2F2', true, 2019],
  ['Unilever', 'FMCG & Food', 'High-Density Selective & VNA', '#1D4ED8', '#EFF6FF', true, 2018],
  ['Coats', 'Packaging & Labels', 'Industrial Thread Pallet Rack', '#0F4C81', '#EFF6FF', true, 2020],
  ['Shahi', 'RMG & Textiles', 'High-Tier Garments & DC Rack', '#7E22CE', '#FAF5FF', false, 2022],
  ['Kenpark Bangladesh Apparel (Pvt.) Ltd.', 'RMG & Textiles', 'Apparel Export DC Rack', '#0F766E', '#F0FDFA', false, 2021],
  ['Fevicol', 'Chemicals & Coatings', 'Adhesive & Drum Pallet Rack', '#0369A1', '#F0F9FF', false, 2022],
  ['Beximco', 'Conglomerate & FMCG', 'Pharma & Textile Heavy Rack', '#1E3A8A', '#EFF6FF', true, 2018],
  ['Incepta', 'Pharmaceuticals & Healthcare', 'Automated-Ready Pallet & Shelving', '#047857', '#ECFDF5', true, 2019],
  ['Healthcare Pharmaceuticals Limited', 'Pharmaceuticals & Healthcare', 'Pharma Selective Pallet Rack', '#0E7490', '#ECFEFF', false, 2021],
  ['Ziska Pharma', 'Pharmaceuticals & Healthcare', 'Cold Room & Longspan Rack', '#1D4ED8', '#EFF6FF', false, 2022],
  ['SMC', 'Pharmaceuticals & Healthcare', 'Distribution Selective Rack', '#15803D', '#F0FDF4', false, 2020],
  ['Opsonin Pharma', 'Pharmaceuticals & Healthcare', 'Heavy-Duty Pharma Storage Rack', '#991B1B', '#FEF2F2', false, 2020],
  ['Aristopharma PLC', 'Pharmaceuticals & Healthcare', 'High-Bay Pharma Warehouse Rack', '#4338CA', '#EEF2FF', false, 2021],
  ['SinoHealth', 'Pharmaceuticals & Healthcare', 'Healthcare Supply Shelving', '#0284C7', '#F0F9FF', false, 2023],
  ['DBL Group', 'RMG & Textiles', 'Composite Apparel & DC Rack', '#B45309', '#FFFBEB', true, 2019],
  ['Sun Pharma', 'Pharmaceuticals & Healthcare', 'Pharmaceutical Pallet Rack', '#C2410C', '#FFF7ED', true, 2020],
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitLabelLines(name: string): string[] {
  const clean = name.trim();
  if (clean.length <= 16) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= 18) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= 2) return lines;
  return [lines[0], lines.slice(1).join(' ').slice(0, 20) + (lines.slice(1).join(' ').length > 20 ? '…' : '')];
}

export function buildClientWordmarkSvgDataUrl(name: string, accent: string, _bg?: string): string {
  return buildTransparentClientLogoSvgDataUrl(name, accent);
}

const SHEET_GROUPS: Array<{
  sheetNumber: 1 | 2 | 3 | 4 | 5 | 6;
  sheetFile: OfficialClientSeedEntry['sheetFile'];
  rows: RawClientTuple[];
}> = [
  { sheetNumber: 1, sheetFile: '6-logo.webp', rows: SHEET_1 },
  { sheetNumber: 2, sheetFile: '5-logo.webp', rows: SHEET_2 },
  { sheetNumber: 3, sheetFile: '4logo.webp', rows: SHEET_3 },
  { sheetNumber: 4, sheetFile: '3logo.webp', rows: SHEET_4 },
  { sheetNumber: 5, sheetFile: '2logo.webp', rows: SHEET_5 },
  { sheetNumber: 6, sheetFile: '1logo.webp', rows: SHEET_6 },
];

export const OFFICIAL_CLIENT_PORTFOLIO: OfficialClientSeedEntry[] = SHEET_GROUPS.flatMap((group, gIdx) =>
  group.rows.map((row, rIdx) => ({
    index: gIdx * 16 + rIdx + 1,
    sheetNumber: group.sheetNumber,
    sheetFile: group.sheetFile,
    name: row[0],
    industry: row[1],
    projectType: row[2],
    country: 'Bangladesh',
    year: row[6] ?? 2022,
    featured: Boolean(row[5]),
    accent: row[3],
    bg: row[4],
  })),
);

export function buildOfficialClientShowcaseRecords(
  companyId: string,
  nowIso: string = new Date().toISOString(),
): ClientShowcaseRecord[] {
  return OFFICIAL_CLIENT_PORTFOLIO.map((entry) => {
    const padded = String(entry.index).padStart(3, '0');
    const sheetLabel = `Sheet ${entry.sheetNumber} · ${entry.sheetFile}`;
    return {
      id: `cli-mm-${padded}`,
      companyId,
      customerCode: `MM-CLI-${padded}`,
      internalAccountName: `${entry.name} (${sheetLabel})`,
      displayName: entry.name,
      showOnWebsite: true,
      status: 'published',
      isSampleDemo: false,
      logoDataUrl: buildTransparentClientLogoSvgDataUrl(entry.name, entry.accent),
      logoFormat: 'svg',
      logoWidth: 240,
      logoHeight: 84,
      logoSha256: `mm-v3-transparent-s${entry.sheetNumber}-${padded}`,
      logoContrastWarning: null,
      logoSheet: sheetLabel,
      logoSheetNumber: entry.sheetNumber,
      websiteUrl: '',
      country: entry.country,
      industry: entry.industry,
      projectType: entry.projectType,
      firstProjectYear: entry.year,
      featured: entry.featured,
      displayOrder: entry.index,
      confidentialNda: false,
      linkedCaseStudyId: null,
      testimonial: null,
      permission: {
        granted: true,
        method: 'signed_form',
        grantedBy: 'MinMax Corporate Archive',
        grantedDate: '2026-01-10',
        attachmentRef: `${sheetLabel}`,
        expiryDate: '2029-12-31',
      },
      clickCount: 0,
      takedownReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    };
  });
}
