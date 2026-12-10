import { QcInspectionStage, QcResultStatus, QualityInspectionRecord } from './types';

export interface QualityKpiSummary {
  totalInspections: number;
  firstPassYieldPct: number;
  openNcrCount: number;
  capaClosedCount: number;
  coatingAvgMicrons: number | null;
  coatingSpecPassPct: number;
}

export interface QcStageBreakdownRow {
  stage: string;
  pass: number;
  conditional: number;
  failOrNcr: number;
}

export const QC_MIN_COATING_MICRONS = 65;
export const QC_MAX_COATING_MICRONS = 85;

export function evaluateCoatingDftSpec(microns: number | null | undefined): {
  withinSpec: boolean;
  label: string;
} {
  if (microns === null || microns === undefined || !Number.isFinite(microns)) {
    return { withinSpec: true, label: 'Not Measured' };
  }
  if (microns < QC_MIN_COATING_MICRONS) {
    return { withinSpec: false, label: `Under-Coated (${microns} µm < ${QC_MIN_COATING_MICRONS} µm)` };
  }
  if (microns > QC_MAX_COATING_MICRONS) {
    return { withinSpec: false, label: `Over-Coated (${microns} µm > ${QC_MAX_COATING_MICRONS} µm)` };
  }
  return { withinSpec: true, label: `In Spec (${microns} µm)` };
}

export function evaluateBeamDeflectionLimit(deflectionMm: number | null | undefined, spanMm = 2700): {
  withinSpec: boolean;
  maxAllowedMm: number;
} {
  const maxAllowedMm = Number((spanMm / 200).toFixed(2));
  if (deflectionMm === null || deflectionMm === undefined || !Number.isFinite(deflectionMm)) {
    return { withinSpec: true, maxAllowedMm };
  }
  return {
    withinSpec: deflectionMm <= maxAllowedMm,
    maxAllowedMm,
  };
}

export function computeQualitySummary(records: QualityInspectionRecord[]): QualityKpiSummary {
  if (records.length === 0) {
    return {
      totalInspections: 0,
      firstPassYieldPct: 100,
      openNcrCount: 0,
      capaClosedCount: 0,
      coatingAvgMicrons: null,
      coatingSpecPassPct: 100,
    };
  }
  const passCount = records.filter((r) => r.result === 'pass').length;
  const openNcrCount = records.filter((r) => r.result === 'fail' || r.result === 'ncr_open').length;
  const capaClosedCount = records.filter((r) => r.result === 'capa_closed').length;

  const dftRows = records.filter(
    (r) => typeof r.coatingMicronAvg === 'number' && Number.isFinite(r.coatingMicronAvg)
  );
  const coatingAvgMicrons = dftRows.length
    ? Number(
        (
          dftRows.reduce((s, r) => s + Number(r.coatingMicronAvg || 0), 0) / dftRows.length
        ).toFixed(1)
      )
    : null;
  const coatingPassCount = dftRows.filter(
    (r) =>
      Number(r.coatingMicronAvg) >= QC_MIN_COATING_MICRONS &&
      Number(r.coatingMicronAvg) <= QC_MAX_COATING_MICRONS
  ).length;

  return {
    totalInspections: records.length,
    firstPassYieldPct: Number(((passCount / records.length) * 100).toFixed(1)),
    openNcrCount,
    capaClosedCount,
    coatingAvgMicrons,
    coatingSpecPassPct: dftRows.length
      ? Number(((coatingPassCount / dftRows.length) * 100).toFixed(1))
      : 100,
  };
}

export function buildQcStageBreakdown(records: QualityInspectionRecord[]): QcStageBreakdownRow[] {
  const stages: QcInspectionStage[] = [
    'Incoming Steel',
    'Roll Forming & Punch',
    'Welding & Fabrication',
    'Powder Coating DFT',
    'Load & Deflection Test',
    'Final Release',
  ];
  return stages.map((stage) => {
    const scoped = records.filter((r) => r.stage === stage);
    return {
      stage: stage.replace(' & ', '/'),
      pass: scoped.filter((r) => r.result === 'pass' || r.result === 'capa_closed').length,
      conditional: scoped.filter((r) => r.result === 'conditional').length,
      failOrNcr: scoped.filter((r) => r.result === 'fail' || r.result === 'ncr_open').length,
    };
  });
}

export function suggestAutoQcVerdict(input: {
  coatingMicronAvg: number | null;
  deflectionMm: number | null;
  ncrSummary?: string;
}): QcResultStatus {
  const dft = evaluateCoatingDftSpec(input.coatingMicronAvg);
  const defl = evaluateBeamDeflectionLimit(input.deflectionMm);
  if (!dft.withinSpec || !defl.withinSpec) {
    return 'ncr_open';
  }
  if (input.ncrSummary && input.ncrSummary.trim().length > 0) {
    return 'conditional';
  }
  return 'pass';
}
