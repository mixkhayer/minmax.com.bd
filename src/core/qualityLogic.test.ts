import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQcStageBreakdown,
  computeQualitySummary,
  evaluateBeamDeflectionLimit,
  evaluateCoatingDftSpec,
  suggestAutoQcVerdict,
} from './qualityLogic';
import { QualityInspectionRecord } from './types';

const now = '2026-12-08T00:00:00.000Z';

const SAMPLE_QC: QualityInspectionRecord[] = [
  {
    id: 'qc-1',
    inspectionNo: 'QC-2026-501',
    companyId: 'comp-rack',
    workOrderId: 'wo-1',
    workOrderNo: 'WO-2026-301',
    complaintId: null,
    componentSku: 'MM-SPR-UPR-6000',
    batchNo: 'BATCH-26-12A',
    stage: 'Powder Coating DFT',
    coatingMicronAvg: 74,
    deflectionMm: 9.2,
    loadTestedKg: 2000,
    result: 'pass',
    inspectorId: 'emp-qc',
    inspectorName: 'QC Lead',
    ncrSummary: '',
    capaAction: '',
    attachmentDataUrl: null,
    attachmentName: null,
    publishSummaryToWeb: true,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
  {
    id: 'qc-2',
    inspectionNo: 'QC-2026-502',
    companyId: 'comp-rack',
    workOrderId: 'wo-2',
    workOrderNo: 'WO-2026-302',
    complaintId: null,
    componentSku: 'MM-BOX-BEAM-2700',
    batchNo: 'BATCH-26-12B',
    stage: 'Powder Coating DFT',
    coatingMicronAvg: 52,
    deflectionMm: 16.4,
    loadTestedKg: 2200,
    result: 'ncr_open',
    inspectorId: 'emp-qc',
    inspectorName: 'QC Lead',
    ncrSummary: 'DFT below 65 um target',
    capaAction: 'Re-coat batch',
    attachmentDataUrl: null,
    attachmentName: null,
    publishSummaryToWeb: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
];

test('evaluateCoatingDftSpec and evaluateBeamDeflectionLimit enforce 65-85um and L/200 bounds', () => {
  assert.equal(evaluateCoatingDftSpec(74).withinSpec, true);
  assert.equal(evaluateCoatingDftSpec(52).withinSpec, false);
  assert.equal(evaluateCoatingDftSpec(92).withinSpec, false);

  assert.equal(evaluateBeamDeflectionLimit(11.5, 2700).withinSpec, true);
  assert.equal(evaluateBeamDeflectionLimit(15.0, 2700).withinSpec, false);
  assert.equal(suggestAutoQcVerdict({ coatingMicronAvg: 58, deflectionMm: 10 }), 'ncr_open');
  assert.equal(suggestAutoQcVerdict({ coatingMicronAvg: 75, deflectionMm: 10 }), 'pass');
});

test('computeQualitySummary and buildQcStageBreakdown summarize yield and open NCRs accurately', () => {
  const summary = computeQualitySummary(SAMPLE_QC);
  assert.equal(summary.totalInspections, 2);
  assert.equal(summary.firstPassYieldPct, 50);
  assert.equal(summary.openNcrCount, 1);
  assert.equal(summary.coatingAvgMicrons, 63);
  assert.equal(summary.coatingSpecPassPct, 50);

  const stages = buildQcStageBreakdown(SAMPLE_QC);
  const dftStage = stages.find((s) => s.stage === 'Powder Coating DFT');
  assert.equal(dftStage?.pass, 1);
  assert.equal(dftStage?.failOrNcr, 1);
});
