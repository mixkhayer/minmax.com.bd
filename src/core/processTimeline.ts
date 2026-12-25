export type ProcessTimelineTriggerSource = 'audio' | 'timer' | 'manual';

export type ProcessTimelinePlaybackMode = 'idle' | 'audio' | 'timer';

export interface ProcessTimelineStep {
  step: string;
  index: number;
  titleEn: string;
  titleBn: string;
  deliverableEn: string;
  deliverableBn: string;
  startTimeS: number;
  endTimeS: number;
  /** Safe GPU-composited camera framing (keeps overscan within scale bounds). */
  camera: {
    scale: number;
    translateX: number; // percent
    translateY: number; // percent
    originX: number; // percent focal marker
    originY: number; // percent focal marker
  };
  /** Dedicated high-resolution visual scene for this stage (7 distinct scenes). */
  sceneImageSrc: string;
  /** Optional public route for quick drill-down CTA */
  targetRoute: string;
}

export interface ProcessTimelineStoryCompletePayload {
  mode: 'audio' | 'timer';
  totalDurationMs: number;
  completedAt: string;
}

export const PROCESS_TIMELINE_IMAGE_SRC = '/assets/process-scenes/scene-01-consultation.jpg';
export const PROCESS_TIMELINE_FACTORY_IMAGE_SRC = '/assets/aistudio/image_4143071f.png';
export const PROCESS_TIMELINE_VIDEO_SRC = '/assets/video/minmax-process.mp4';
export const PROCESS_TIMELINE_AUDIO_SRC = '/assets/audio/minmax-process.mp3';
export const PROCESS_TIMELINE_TOTAL_AUDIO_S = 18.5;
export const SILENT_STEP_DURATION_MS = 3500;

export const PROCESS_TIMELINE_STEPS: readonly ProcessTimelineStep[] = [
  {
    step: '01',
    index: 0,
    titleEn: 'Order & Consultation',
    titleBn: 'অর্ডার ও পরামর্শ',
    deliverableEn: 'MinMax representative order intake & consultation',
    deliverableBn: 'প্রতিনিধির মাধ্যমে অর্ডার গ্রহণ ও পরামর্শ',
    startTimeS: 0.0,
    endTimeS: 2.5,
    camera: { scale: 1.06, translateX: 0, translateY: 0, originX: 50, originY: 48 },
    sceneImageSrc: '/assets/process-scenes/scene-01-consultation.jpg',
    targetRoute: '/contact',
  },
  {
    step: '02',
    index: 1,
    titleEn: 'Site Survey',
    titleBn: 'সাইট সার্ভে',
    deliverableEn: 'MinMax & client warehouse floor site survey',
    deliverableBn: 'মিনম্যাক্স ও ক্লায়েন্ট সাইট লেজার সার্ভে',
    startTimeS: 2.5,
    endTimeS: 5.5,
    camera: { scale: 1.18, translateX: -3.8, translateY: 2.6, originX: 34, originY: 66 },
    sceneImageSrc: '/assets/process-scenes/scene-02-site-survey.jpg',
    targetRoute: '/consultation',
  },
  {
    step: '03',
    index: 2,
    titleEn: 'Layout & Approval',
    titleBn: 'লেআউট ও অনুমোদন',
    deliverableEn: 'Design team CAD rack engineering & client approval',
    deliverableBn: 'ডিজাইন টিমের র‍্যাক লেআউট, ইঞ্জিনিয়ারিং ও ক্লায়েন্ট অনুমোদন',
    startTimeS: 5.5,
    endTimeS: 8.5,
    camera: { scale: 1.16, translateX: 1.4, translateY: -2.2, originX: 43, originY: 50 },
    sceneImageSrc: '/assets/process-scenes/scene-03-layout-engineering.jpg',
    targetRoute: '/configurator',
  },
  {
    step: '04',
    index: 3,
    titleEn: 'Factory Manufacturing',
    titleBn: 'কারখানায় উৎপাদন',
    deliverableEn: 'Precision rack fabrication at Gazipur factory',
    deliverableBn: 'গাজীপুর নিজস্ব কারখানায় র‍্যাক উৎপাদন ও পাউডার কোটিং',
    startTimeS: 8.5,
    endTimeS: 11.5,
    camera: { scale: 1.22, translateX: 5.2, translateY: 0.6, originX: 20, originY: 58 },
    sceneImageSrc: '/assets/process-scenes/scene-04-manufacturing.jpg',
    targetRoute: '/factory',
  },
  {
    step: '05',
    index: 4,
    titleEn: 'Installation',
    titleBn: 'ইনস্টলেশন',
    deliverableEn: 'MinMax crew erection, anchoring & plumb leveling',
    deliverableBn: 'মিনম্যাক্স টিমের র‍্যাক স্থাপন, অ্যাঙ্করিং ও লেভেলিং',
    startTimeS: 11.5,
    endTimeS: 14.0,
    camera: { scale: 1.18, translateX: -2.8, translateY: 2.2, originX: 60, originY: 62 },
    sceneImageSrc: '/assets/process-scenes/scene-05-installation.jpg',
    targetRoute: '/process',
  },
  {
    step: '06',
    index: 5,
    titleEn: 'Handover',
    titleBn: 'হস্তান্তর ও সনদ',
    deliverableEn: 'QC inspection, load signage & formal handover',
    deliverableBn: 'কিউসি পরীক্ষা, লোড-লিমিট সাইনেজ ও চূড়ান্ত হস্তান্তর',
    startTimeS: 14.0,
    endTimeS: 16.0,
    camera: { scale: 1.16, translateX: -4.6, translateY: -1.0, originX: 78, originY: 60 },
    sceneImageSrc: '/assets/process-scenes/scene-06-handover.jpg',
    targetRoute: '/quality',
  },
  {
    step: '07',
    index: 6,
    titleEn: 'After-Sales Support',
    titleBn: 'বিক্রয়োত্তর সেবা',
    deliverableEn: 'Ongoing safety audits & dedicated after-sales support',
    deliverableBn: 'নিয়মিত সেফটি অডিট ও বিক্রয়োত্তর সহায়তা',
    startTimeS: 16.0,
    endTimeS: 18.5,
    camera: { scale: 1.08, translateX: 0, translateY: -1.6, originX: 52, originY: 34 },
    sceneImageSrc: '/assets/process-scenes/scene-07-after-sales.jpg',
    targetRoute: '/complaints',
  },
];

/**
 * Resolves the active step index (0..6) for a given audio playback timestamp in seconds.
 */
export function resolveProcessStepIndexAtTime(currentTimeS: number): number {
  if (!Number.isFinite(currentTimeS) || currentTimeS <= 0) return 0;
  for (let i = PROCESS_TIMELINE_STEPS.length - 1; i >= 0; i -= 1) {
    if (currentTimeS >= PROCESS_TIMELINE_STEPS[i].startTimeS) {
      return i;
    }
  }
  return 0;
}

/**
 * Returns the overall normalized story progress (0..1) from an audio timestamp.
 */
export function computeAudioStoryProgress(currentTimeS: number, durationS?: number): number {
  const total =
    Number.isFinite(durationS) && (durationS as number) > 0
      ? (durationS as number)
      : PROCESS_TIMELINE_TOTAL_AUDIO_S;
  if (!Number.isFinite(currentTimeS) || currentTimeS <= 0) return 0;
  return Math.max(0, Math.min(1, currentTimeS / total));
}

/**
 * Returns the GPU-composited transform string for a step, clamped strictly inside
 * its safe overscan margin so zero blank edges ever appear on any aspect ratio.
 */
export function computeStepCameraTransform(step: ProcessTimelineStep): string {
  const scale = Math.max(1, step.camera.scale);
  const maxShiftPct = ((scale - 1) / (2 * scale)) * 100;
  const clampedX = Math.max(-maxShiftPct, Math.min(maxShiftPct, step.camera.translateX));
  const clampedY = Math.max(-maxShiftPct, Math.min(maxShiftPct, step.camera.translateY));
  return `translate3d(${clampedX.toFixed(2)}%, ${clampedY.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
}

/**
 * Returns normalized 0..1 progress across a single 7-step rail.
 */
export function computeStepRailProgress(activeIndex: number): number {
  const clamped = Math.max(0, Math.min(PROCESS_TIMELINE_STEPS.length - 1, activeIndex));
  return (clamped + 1) / PROCESS_TIMELINE_STEPS.length;
}
