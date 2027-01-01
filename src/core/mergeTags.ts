export interface DynamicMergeTagDef {
  key: string;
  label: string;
  labelBn: string;
  token: string;
  placeholder: string;
  featured: boolean;
  sampleValue: string;
}

export const DYNAMIC_MERGE_TAGS: DynamicMergeTagDef[] = [
  {
    key: 'client_name',
    label: 'Client Name',
    labelBn: 'ক্লায়েন্ট নাম',
    token: '{{client_name}}',
    placeholder: 'e.g. Pacific Jeans Ltd.',
    featured: true,
    sampleValue: 'Pacific Jeans Ltd.',
  },
  {
    key: 'project_no',
    label: 'Project No.',
    labelBn: 'প্রজেক্ট নং',
    token: '{{project_no}}',
    placeholder: 'e.g. PRJ-2027-014',
    featured: true,
    sampleValue: 'PRJ-2027-014',
  },
  {
    key: 'rack_capacity',
    label: 'Rack Capacity',
    labelBn: 'র‍্যাক ক্যাপাসিটি',
    token: '{{rack_capacity}}',
    placeholder: 'e.g. 2,500 kg/level · 1,200 Pallets',
    featured: true,
    sampleValue: '2,500 kg/level · 1,200 Pallets',
  },
  {
    key: 'quote_no',
    label: 'Quote No.',
    labelBn: 'কোটেশন নং',
    token: '{{quote_no}}',
    placeholder: 'e.g. RFQ-2027-0418',
    featured: false,
    sampleValue: 'RFQ-2027-0418',
  },
  {
    key: 'client_company',
    label: 'Company',
    labelBn: 'কোম্পানি',
    token: '{{client_company}}',
    placeholder: 'e.g. Pran-RFL Group',
    featured: false,
    sampleValue: 'Pran-RFL Group',
  },
  {
    key: 'quote_amount',
    label: 'Quote Amount',
    labelBn: 'কোটেশন মূল্য',
    token: '{{quote_amount}}',
    placeholder: 'e.g. BDT 14,50,000',
    featured: false,
    sampleValue: 'BDT 14,50,000',
  },
  {
    key: 'order_no',
    label: 'Order No.',
    labelBn: 'অর্ডার নং',
    token: '{{order_no}}',
    placeholder: 'e.g. SO-2027-1124',
    featured: false,
    sampleValue: 'SO-2027-1124',
  },
  {
    key: 'site_location',
    label: 'Site Location',
    labelBn: 'সাইট লোকেশন',
    token: '{{site_location}}',
    placeholder: 'e.g. Gazipur Industrial Zone',
    featured: false,
    sampleValue: 'Hotapara Industrial Zone, Gazipur',
  },
  {
    key: 'lead_time',
    label: 'Lead Time',
    labelBn: 'লিড টাইম',
    token: '{{lead_time}}',
    placeholder: 'e.g. 21 Working Days',
    featured: false,
    sampleValue: '21 Working Days',
  },
  {
    key: 'dispatch_date',
    label: 'Dispatch Date',
    labelBn: 'ডিসপ্যাচ তারিখ',
    token: '{{dispatch_date}}',
    placeholder: 'e.g. 2027-01-18',
    featured: false,
    sampleValue: '2027-01-18',
  },
  {
    key: 'sender_name',
    label: 'Sender Name',
    labelBn: 'প্রেরকের নাম',
    token: '{{sender_name}}',
    placeholder: 'e.g. MinMax Sales Team',
    featured: false,
    sampleValue: 'MinMax Sales Engineering',
  },
];

export const FEATURED_MERGE_TAGS = DYNAMIC_MERGE_TAGS.filter((t) => t.featured);

export function sanitizeMergeTagValue(raw: string, maxLen = 120): string {
  return String(raw || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function buildMergeValuesMap(raw: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw || {})) {
    const clean = sanitizeMergeTagValue(val || '');
    if (clean) {
      out[key] = clean;
    }
  }
  return out;
}

export function resolveMergeTags(
  text: string,
  values: Record<string, string | undefined>,
): string {
  const cleanMap = buildMergeValuesMap(values);
  return String(text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    const direct = cleanMap[key];
    if (direct) return direct;
    // Cross-alias common variants so client_name and client_company cooperate cleanly
    if (key === 'client_company' && cleanMap.client_name) return cleanMap.client_name;
    if (key === 'amount' && cleanMap.quote_amount) return cleanMap.quote_amount;
    if (key === 'project_id' && cleanMap.project_no) return cleanMap.project_no;
    return match;
  });
}

export interface MergeTagSegment {
  kind: 'text' | 'resolved' | 'unresolved';
  key?: string;
  text: string;
}

export function splitMergeTagSegments(
  text: string,
  values: Record<string, string | undefined>,
): MergeTagSegment[] {
  const input = String(text || '');
  const cleanMap = buildMergeValuesMap(values);
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  const segments: MergeTagSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: input.slice(lastIndex, match.index) });
    }
    const key = match[1];
    const resolvedVal =
      cleanMap[key] ||
      (key === 'client_company' ? cleanMap.client_name : undefined) ||
      (key === 'amount' ? cleanMap.quote_amount : undefined) ||
      (key === 'project_id' ? cleanMap.project_no : undefined);

    if (resolvedVal) {
      segments.push({ kind: 'resolved', key, text: resolvedVal });
    } else {
      segments.push({ kind: 'unresolved', key, text: `{{${key}}}` });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', text: input.slice(lastIndex) });
  }
  return segments;
}

export function countMergeTagResolution(
  text: string,
  values: Record<string, string | undefined>,
): { total: number; resolved: number; unresolved: number } {
  const segs = splitMergeTagSegments(text, values);
  let resolved = 0;
  let unresolved = 0;
  for (const s of segs) {
    if (s.kind === 'resolved') resolved += 1;
    else if (s.kind === 'unresolved') unresolved += 1;
  }
  return { total: resolved + unresolved, resolved, unresolved };
}

export function insertMergeTagAtCursor(
  currentText: string,
  token: string,
  selectionStart?: number | null,
  selectionEnd?: number | null,
): { nextText: string; nextCursor: number } {
  const text = String(currentText || '');
  const start =
    typeof selectionStart === 'number' && selectionStart >= 0 && selectionStart <= text.length
      ? selectionStart
      : text.length;
  const end =
    typeof selectionEnd === 'number' && selectionEnd >= start && selectionEnd <= text.length
      ? selectionEnd
      : start;

  const before = text.slice(0, start);
  const after = text.slice(end);
  const needsLeadingSpace = before.length > 0 && !/[\s([{"']$/.test(before);
  const needsTrailingSpace = after.length > 0 && !/^[\s.,;:!?)\]}"']/.test(after);
  const chunk = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
  const nextText = `${before}${chunk}${after}`;
  const nextCursor = before.length + chunk.length;
  return { nextText, nextCursor };
}
