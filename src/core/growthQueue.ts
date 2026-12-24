/**
 * Ethical Idle-Time AI Coaching & Growth Queue — Pure Domain Logic
 *
 * Anti-Surveillance Governance:
 * - Strictly opt-in during office hours (09:00–17:00, Asia/Dhaka).
 * - Allowed signal ONLY: zero open assigned tasks (`openAssignedTasksCount === 0`).
 * - ZERO mouse tracking, keystrokes, idle screen time, or browser tab telemetry.
 * - Points are awarded EXCLUSIVELY for verified completed tasks, completed SOP/skill
 *   micro-trainings, and human-approved content drafts.
 * - AI-generated content drafts MUST NEVER auto-publish externally and always route
 *   to the MARKETING / MD approval gate.
 */

export type GrowthDraftKind = 'linkedin_post' | 'blog_article' | 'research_note';

export type GrowthDraftStatus =
  | 'pending_review'
  | 'approved'
  | 'returned'
  | 'rejected';

export type GrowthMilestoneKind =
  | 'completed_task'
  | 'sop_training'
  | 'approved_draft';

export interface GrowthMicroTraining {
  id: string;
  code: string;
  titleEn: string;
  titleBn: string;
  departmentTag: string;
  durationMin: number;
  points: number;
  summary: string;
  keyTakeaways: string[];
}

export interface GrowthDraftRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  departmentId: string;
  kind: GrowthDraftKind;
  title: string;
  content: string;
  promptTopic: string;
  status: GrowthDraftStatus;
  routedToGate: 'MARKETING_MD';
  reviewerId?: string;
  reviewerName?: string;
  reviewNote?: string;
  pointsAwarded: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
}

export interface GrowthMilestoneRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: GrowthMilestoneKind;
  title: string;
  referenceId: string;
  points: number;
  verifiedBy: string;
  completedAt: string;
}

export interface GrowthOptInSetting {
  employeeId: string;
  enabled: boolean;
  updatedAt: string;
}

export interface GrowthTransparencySnapshot {
  officeHoursActive: boolean;
  dhakaTimeLabel: string;
  officeHoursWindow: '09:00–17:00 Asia/Dhaka';
  optInEnabled: boolean;
  openAssignedTasksCount: number;
  allowedSignalsUsed: string[];
  blockedSurveillanceSignals: string[];
  state: 'ready_growth' | 'focused_on_tasks' | 'outside_office_hours' | 'opted_out';
  explanation: string;
}

export const GROWTH_POINT_WEIGHTS: Record<GrowthMilestoneKind, number> = {
  completed_task: 15,
  sop_training: 20,
  approved_draft: 35,
};

export const GROWTH_MICRO_TRAININGS: GrowthMicroTraining[] = [
  {
    id: 'sop-en15512-load',
    code: 'SOP-ENG-101',
    titleEn: 'EN 15512 Deflection & Safe Beam Load Checklists',
    titleBn: 'EN 15512 বিম ডিফ্লেকশন ও সেফ লোড চেকলিস্ট',
    departmentTag: 'Engineering & QC',
    durationMin: 6,
    points: 20,
    summary: 'Quick refresher on verifying L/200 deflection limits and locking-pin checks prior to dispatch.',
    keyTakeaways: [
      'Always confirm UDL rating matches beam length and steel gauge.',
      'Check upright base-plate anchor torque specs before handover sign-off.',
      'Log coating DFT readings (65–85 µm) inside the batch QR traveler.',
    ],
  },
  {
    id: 'sop-iso-14001-ohs',
    code: 'SOP-HSE-204',
    titleEn: 'ISO 14001 & 45001 Shop-Floor Environmental & Safety Drill',
    titleBn: 'ISO 14001 ও 45001 পরিবেশ ও নিরাপত্তা প্রশিক্ষণ',
    departmentTag: 'Plant & Safety',
    durationMin: 5,
    points: 20,
    summary: 'Core handling practices for 7-tank chemical pre-treatment safety and scrap steel recycling.',
    keyTakeaways: [
      'PPE verification is mandatory before entering pickling and powder-coat zones.',
      'Neutralized rinse water logs stay updated weekly for environmental compliance.',
      'Segregate reusable steel off-cuts from scrap bins cleanly.',
    ],
  },
  {
    id: 'sop-zero-trust-mail',
    code: 'SOP-SEC-301',
    titleEn: 'Zero-Trust Communication & Phishing Recognition',
    titleBn: 'জিরো-ট্রাস্ট ইমেইল নিরাপত্তা ও ফিশিং সচেতনতা',
    departmentTag: 'All Departments',
    durationMin: 5,
    points: 20,
    summary: 'How to protect client quotations, never share raw passwords, and flag suspicious sender headers.',
    keyTakeaways: [
      'Never type your corporate email password into any browser form or chat message.',
      'Use OAuth 2.0 or revocable bridge tokens exclusively.',
      'Verify vendor bank-change requests over a separate confirmed phone call.',
    ],
  },
  {
    id: 'sop-client-handover',
    code: 'SOP-OPS-402',
    titleEn: 'B2B Client Handover & 24h SLA Escalation Etiquette',
    titleBn: 'ক্লায়েন্ট হ্যান্ডওভার ও ২৪ ঘণ্টার SLA নীতিমালা',
    departmentTag: 'Sales & Consumer Care',
    durationMin: 6,
    points: 20,
    summary: 'Standard steps for documenting site surveys, spare-part requests, and warranty tickets cleanly.',
    keyTakeaways: [
      'Attach SKU & batch QR references on every replacement beam ticket.',
      'Acknowledge all client complaints within 24 hours with a tracking reference.',
      'Close installation handovers with signed load-capacity plaque photos.',
    ],
  },
];

export const ALLOWED_GROWTH_SIGNALS = [
  'Open assigned task count (zero open tasks = Ready / Growth State)',
  'Office hours window (09:00–17:00, Asia/Dhaka)',
  'Your explicit opt-in toggle preference',
];

export const BLOCKED_SURVEILLANCE_SIGNALS = [
  'Mouse movements or click frequency',
  'Keystrokes or typing cadence',
  'Idle screen time or webcam presence',
  'Browser tabs, window titles, or app screenshots',
];

export function getDhakaHourAndLabel(now: Date = new Date()): {
  hour: number;
  label: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const label = formatter.format(now);
  const hourPart = Number(label.split(':')[0]);
  return {
    hour: Number.isFinite(hourPart) ? hourPart : 12,
    label: `${label} BST`,
  };
}

export function isDhakaOfficeHours(now: Date = new Date()): boolean {
  const { hour } = getDhakaHourAndLabel(now);
  return hour >= 9 && hour < 17;
}

export function computeGrowthTransparencyState(input: {
  openAssignedTasksCount: number;
  optInEnabled: boolean;
  now?: Date;
}): GrowthTransparencySnapshot {
  const now = input.now ?? new Date();
  const { label } = getDhakaHourAndLabel(now);
  const officeHoursActive = isDhakaOfficeHours(now);
  const openCount = Math.max(0, Math.floor(Number(input.openAssignedTasksCount) || 0));

  let state: GrowthTransparencySnapshot['state'];
  let explanation: string;

  if (!input.optInEnabled) {
    state = 'opted_out';
    explanation =
      'Growth Queue coaching is paused because you have opted out. Turn it on anytime—no monitoring or penalties apply.';
  } else if (!officeHoursActive) {
    state = 'outside_office_hours';
    explanation =
      'Coaching prompts rest outside office hours (09:00–17:00 Asia/Dhaka). You may still review completed milestones anytime.';
  } else if (openCount > 0) {
    state = 'focused_on_tasks';
    explanation = `You have ${openCount} open assigned task${openCount === 1 ? '' : 's'}. Growth suggestions pause automatically while your active queue has work.`;
  } else {
    state = 'ready_growth';
    explanation =
      'Your assigned task queue is empty during office hours. Optional micro-trainings and draft topics are available for voluntary skill growth.';
  }

  return {
    officeHoursActive,
    dhakaTimeLabel: label,
    officeHoursWindow: '09:00–17:00 Asia/Dhaka',
    optInEnabled: Boolean(input.optInEnabled),
    openAssignedTasksCount: openCount,
    allowedSignalsUsed: ALLOWED_GROWTH_SIGNALS,
    blockedSurveillanceSignals: BLOCKED_SURVEILLANCE_SIGNALS,
    state,
    explanation,
  };
}

export function computeGrowthPointsSummary(milestones: GrowthMilestoneRecord[]): {
  totalPoints: number;
  completedTasksPoints: number;
  sopTrainingPoints: number;
  approvedDraftPoints: number;
  completedTasksCount: number;
  sopTrainingCount: number;
  approvedDraftCount: number;
} {
  let completedTasksPoints = 0;
  let sopTrainingPoints = 0;
  let approvedDraftPoints = 0;
  let completedTasksCount = 0;
  let sopTrainingCount = 0;
  let approvedDraftCount = 0;

  for (const m of milestones) {
    const pts = Math.max(0, Number(m.points) || 0);
    if (m.kind === 'completed_task') {
      completedTasksPoints += pts;
      completedTasksCount += 1;
    } else if (m.kind === 'sop_training') {
      sopTrainingPoints += pts;
      sopTrainingCount += 1;
    } else if (m.kind === 'approved_draft') {
      approvedDraftPoints += pts;
      approvedDraftCount += 1;
    }
  }

  return {
    totalPoints: completedTasksPoints + sopTrainingPoints + approvedDraftPoints,
    completedTasksPoints,
    sopTrainingPoints,
    approvedDraftPoints,
    completedTasksCount,
    sopTrainingCount,
    approvedDraftCount,
  };
}

export function canReviewGrowthDraft(viewer: { role?: string; departmentId?: string }): boolean {
  const role = String(viewer?.role || '').toUpperCase();
  const dept = String(viewer?.departmentId || '').toLowerCase();
  if (role === 'MD' || role === 'DIRECTOR') return true;
  if (role === 'DEPT_HEAD' && (dept.includes('mkt') || dept.includes('sales') || dept.includes('marketing'))) {
    return true;
  }
  return dept === 'dept-sales' || dept === 'dept-marketing';
}

export function generateSafeGrowthDraftTemplate(kind: GrowthDraftKind, topic: string): {
  title: string;
  content: string;
} {
  const cleanTopic = topic.trim() || 'High-density warehouse pallet racking safety';
  if (kind === 'linkedin_post') {
    return {
      title: `LinkedIn Draft: ${cleanTopic}`,
      content: [
        `${cleanTopic} starts on the engineering drawing board—long before the first steel coil enters the roll-forming line.`,
        '',
        'At MinMax Rack Industry Ltd., every beam deflection tolerance (L/200), powder-coating DFT check (65–85 µm), and anchor bolt inspection follows documented ISO 9001, ISO 14001, and ISO 45001 workflows.',
        '',
        'Key takeaway for warehouse operations teams:',
        '• Audit slab flatness and forklift turning clearance early.',
        '• Verify UDL load plaques on every bay after installation.',
        '• Schedule annual upright safety inspections to protect crews and inventory.',
        '',
        '[DRAFT ONLY — Requires Marketing / MD Approval Before External Publishing]',
      ].join('\n'),
    };
  }
  if (kind === 'blog_article') {
    return {
      title: `Technical Article Draft: ${cleanTopic}`,
      content: [
        `# ${cleanTopic}`,
        '',
        '## 1. Operational Context',
        'Growing logistics hubs across Bangladesh need higher pallet density without compromising aisle clearance or structural safety factors.',
        '',
        '## 2. Engineering Checklist',
        '- Confirm pallet footprint, max gross weight, and stacking height.',
        '- Validate steel coil grade (Q235B/Q355B) and 7-tank pre-treatment before coating.',
        '- Track batch production milestones with traceable QR travelers through dispatch.',
        '',
        '## 3. Recommended Next Step',
        'Invite an engineering site survey to compare selective pallet racking, drive-in layouts, and mezzanine options against target ROI.',
        '',
        '[DRAFT ONLY — Requires Marketing / MD Approval Before External Publishing]',
      ].join('\n'),
    };
  }
  return {
    title: `Research Note Draft: ${cleanTopic}`,
    content: [
      `Internal Research Brief — ${cleanTopic}`,
      '',
      'Objective: Summarize practical improvements applicable to Uttara HQ planning and Hotapara, Gazipur plant execution.',
      '',
      'Observations:',
      '1. Standardizing SKU prefixes and pallet QR labels reduces yard picking friction.',
      '2. Linking QC inspection tolerances directly to work orders cuts rework loops.',
      '3. Preventive maintenance schedules minimize unplanned rack downtime for clients.',
      '',
      'Status: Internal Draft — Pending Marketing / MD Human Review.',
    ].join('\n'),
  };
}

export interface SignedGrowthMonthlyReport {
  reportId: string;
  month: string;
  monthLabel: string;
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  departmentName: string;
  generatedAtIso: string;
  algorithm: 'HMAC-SHA256';
  signatureHex: string;
  signatureShort: string;
  canonicalDigest: string;
  summary: {
    totalPoints: number;
    completedTasksPoints: number;
    sopTrainingPoints: number;
    approvedDraftPoints: number;
    completedTasksCount: number;
    sopTrainingCount: number;
    approvedDraftCount: number;
  };
  milestones: GrowthMilestoneRecord[];
}

export function normalizeReportMonth(raw?: string, fallbackDate: Date = new Date()): string {
  const clean = String(raw || '').trim();
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(clean)) return clean;
  const y = fallbackDate.getUTCFullYear();
  const m = String(fallbackDate.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatReportMonthLabel(monthYmd: string): string {
  const norm = normalizeReportMonth(monthYmd);
  const [y, m] = norm.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function filterMilestonesByMonth(
  milestones: GrowthMilestoneRecord[],
  monthYmd: string
): GrowthMilestoneRecord[] {
  const target = normalizeReportMonth(monthYmd);
  return milestones
    .filter((m) => String(m.completedAt || '').slice(0, 7) === target)
    .sort((a, b) => (a.completedAt || '').localeCompare(b.completedAt || ''));
}

export function getAvailableMilestoneMonths(
  milestones: GrowthMilestoneRecord[],
  now: Date = new Date()
): string[] {
  const set = new Set<string>([normalizeReportMonth(undefined, now)]);
  for (const m of milestones) {
    const key = String(m.completedAt || '').slice(0, 7);
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) set.add(key);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function buildCanonicalGrowthReportString(input: {
  reportId: string;
  month: string;
  employeeId: string;
  totalPoints: number;
  milestones: GrowthMilestoneRecord[];
  generatedAtIso: string;
}): string {
  const milestoneParts = input.milestones
    .map((m) => `${m.id}|${m.kind}|${m.referenceId}|${m.points}|${m.completedAt}`)
    .join(';');
  return [
    'MINMAX_GROWTH_REPORT_V1',
    input.reportId,
    input.month,
    input.employeeId,
    String(input.totalPoints),
    input.generatedAtIso,
    milestoneParts,
  ].join('::');
}

function csvEscapeCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildGrowthMilestonesCsv(report: SignedGrowthMonthlyReport): string {
  const lines: string[] = [
    [
      'Report ID',
      'Month',
      'Employee',
      'Role',
      'Department',
      'Total Verified Points',
      'Signature Algorithm',
      'Signature (HMAC-SHA256)',
      'Generated At (UTC)',
    ]
      .map(csvEscapeCell)
      .join(','),
    [
      report.reportId,
      report.month,
      report.employeeName,
      report.employeeRole,
      report.departmentName,
      report.summary.totalPoints,
      report.algorithm,
      report.signatureHex,
      report.generatedAtIso,
    ]
      .map(csvEscapeCell)
      .join(','),
    '',
    ['Milestone ID', 'Date', 'Category', 'Title', 'Reference', 'Verified By', 'Points']
      .map(csvEscapeCell)
      .join(','),
  ];

  for (const m of report.milestones) {
    lines.push(
      [
        m.id,
        (m.completedAt || '').slice(0, 10),
        m.kind,
        m.title,
        m.referenceId,
        m.verifiedBy,
        m.points,
      ]
        .map(csvEscapeCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push(
    [
      'SUMMARY',
      report.month,
      `Tasks: ${report.summary.completedTasksCount} (${report.summary.completedTasksPoints} pts)`,
      `SOP Trainings: ${report.summary.sopTrainingCount} (${report.summary.sopTrainingPoints} pts)`,
      `Approved Drafts: ${report.summary.approvedDraftCount} (${report.summary.approvedDraftPoints} pts)`,
      'Verified Total',
      report.summary.totalPoints,
    ]
      .map(csvEscapeCell)
      .join(',')
  );

  lines.push(
    [
      'INTEGRITY NOTE',
      'No raw idle logs, mouse movements, keystrokes, or browser tab telemetry are collected or included.',
    ]
      .map(csvEscapeCell)
      .join(',')
  );

  return lines.join('\r\n');
}

