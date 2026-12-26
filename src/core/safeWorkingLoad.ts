/**
 * Preliminary Safe Working Load (SWL) engineering calculator for pallet rack
 * upright frames and box beams (reference envelope aligned with EN 15512 trends).
 * Always clearly presented as preliminary sizing — final stamp requires
 * structural engineering verification & slab audit.
 */

export type SteelGradeId = 'S235' | 'S275' | 'S355';

export type SwlStatus = 'PASS' | 'WARNING' | 'OVERLOAD';

export interface UprightProfileSpec {
  id: string;
  label: string;
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  /** Indicative reference frame capacity (kg) at 1,500mm unbraced beam pitch, S235, SF 1.65 */
  baseFrameCapacityKg: number;
  unitWeightKgPerM: number;
}

export interface BeamProfileSpec {
  id: string;
  label: string;
  heightMm: number;
  widthMm: number;
  thicknessMm: number;
  /** Second moment of area Ixx (cm^4) for a pair of box beams */
  ixxPairCm4: number;
  /** Elastic section modulus Wxx (cm^3) for a pair of box beams */
  wxxPairCm3: number;
  unitWeightPairKgPerM: number;
}

export interface SwlCalculatorInput {
  uprightProfileId: string;
  beamPitchMm: number;
  uprightHeightMm: number;
  activeLevels: number;
  beamProfileId: string;
  beamSpanMm: number;
  loadPerLevelKg: number;
  steelGrade: SteelGradeId;
  safetyFactor: number;
}

export interface SwlCalculatorResult {
  uprightProfile: UprightProfileSpec;
  beamProfile: BeamProfileSpec;
  steelGrade: SteelGradeId;
  yieldStrengthMpa: number;
  safetyFactor: number;
  // Upright metrics
  uprightSwlKg: number;
  uprightRequiredLoadKg: number;
  uprightUtilizationPct: number;
  uprightSlendernessFactor: number;
  uprightStatus: SwlStatus;
  // Beam metrics
  beamStrengthSwlKg: number;
  beamDeflectionSwlKg: number;
  beamSwlKg: number;
  beamRequiredLoadKg: number;
  beamDeflectionMm: number;
  beamDeflectionLimitMm: number;
  beamUtilizationPct: number;
  beamStatus: SwlStatus;
  // Combined status & recommendations
  overallStatus: SwlStatus;
  recommendedUprightId: string | null;
  recommendedBeamId: string | null;
  notes: string[];
}

export const STEEL_GRADES: Record<SteelGradeId, { label: string; fyMpa: number; note: string }> = {
  S235: { label: 'S235 / Q235B (235 MPa)', fyMpa: 235, note: 'Standard commercial CRCA coil' },
  S275: { label: 'S275 / SS400 (275 MPa)', fyMpa: 275, note: 'Medium-high yield structural grade' },
  S355: { label: 'S355 / Q355B (355 MPa)', fyMpa: 355, note: 'Heavy-duty high-bay structural coil' },
};

export const UPRIGHT_PROFILES: UprightProfileSpec[] = [
  {
    id: 'upr-80x60-1.8',
    label: '80×60×1.8 mm',
    widthMm: 80,
    depthMm: 60,
    thicknessMm: 1.8,
    baseFrameCapacityKg: 8200,
    unitWeightKgPerM: 3.15,
  },
  {
    id: 'upr-80x60-2.0',
    label: '80×60×2.0 mm',
    widthMm: 80,
    depthMm: 60,
    thicknessMm: 2.0,
    baseFrameCapacityKg: 9800,
    unitWeightKgPerM: 3.48,
  },
  {
    id: 'upr-90x70-2.0',
    label: '90×70×2.0 mm',
    widthMm: 90,
    depthMm: 70,
    thicknessMm: 2.0,
    baseFrameCapacityKg: 12400,
    unitWeightKgPerM: 3.92,
  },
  {
    id: 'upr-90x70-2.5',
    label: '90×70×2.5 mm',
    widthMm: 90,
    depthMm: 70,
    thicknessMm: 2.5,
    baseFrameCapacityKg: 15800,
    unitWeightKgPerM: 4.82,
  },
  {
    id: 'upr-100x75-2.5',
    label: '100×75×2.5 mm',
    widthMm: 100,
    depthMm: 75,
    thicknessMm: 2.5,
    baseFrameCapacityKg: 18600,
    unitWeightKgPerM: 5.38,
  },
  {
    id: 'upr-120x90-2.5',
    label: '120×90×2.5 mm',
    widthMm: 120,
    depthMm: 90,
    thicknessMm: 2.5,
    baseFrameCapacityKg: 23200,
    unitWeightKgPerM: 6.45,
  },
];

export const BEAM_PROFILES: BeamProfileSpec[] = [
  {
    id: 'bm-80x50-1.5',
    label: '80×50×1.5 mm Box',
    heightMm: 80,
    widthMm: 50,
    thicknessMm: 1.5,
    ixxPairCm4: 82,
    wxxPairCm3: 20.5,
    unitWeightPairKgPerM: 5.65,
  },
  {
    id: 'bm-100x50-1.8',
    label: '100×50×1.8 mm Box',
    heightMm: 100,
    widthMm: 50,
    thicknessMm: 1.8,
    ixxPairCm4: 168,
    wxxPairCm3: 33.6,
    unitWeightPairKgPerM: 7.82,
  },
  {
    id: 'bm-120x50-1.8',
    label: '120×50×1.8 mm Box',
    heightMm: 120,
    widthMm: 50,
    thicknessMm: 1.8,
    ixxPairCm4: 280,
    wxxPairCm3: 46.7,
    unitWeightPairKgPerM: 8.95,
  },
  {
    id: 'bm-120x50-2.0',
    label: '120×50×2.0 mm Box',
    heightMm: 120,
    widthMm: 50,
    thicknessMm: 2.0,
    ixxPairCm4: 312,
    wxxPairCm3: 52.0,
    unitWeightPairKgPerM: 9.88,
  },
  {
    id: 'bm-140x50-2.0',
    label: '140×50×2.0 mm Box',
    heightMm: 140,
    widthMm: 50,
    thicknessMm: 2.0,
    ixxPairCm4: 448,
    wxxPairCm3: 64.0,
    unitWeightPairKgPerM: 11.14,
  },
  {
    id: 'bm-160x50-2.0',
    label: '160×50×2.0 mm Box',
    heightMm: 160,
    widthMm: 50,
    thicknessMm: 2.0,
    ixxPairCm4: 616,
    wxxPairCm3: 77.0,
    unitWeightPairKgPerM: 12.40,
  },
];

export interface SwlPreset {
  id: string;
  label: string;
  description: string;
  input: SwlCalculatorInput;
}

export const SWL_PRESETS: SwlPreset[] = [
  {
    id: 'standard-rmg',
    label: 'Standard RMG (2,000 kg/lvl)',
    description: '2,700 mm span · 4 levels · 90×70×2.0 upright',
    input: {
      uprightProfileId: 'upr-90x70-2.0',
      beamPitchMm: 1500,
      uprightHeightMm: 6000,
      activeLevels: 4,
      beamProfileId: 'bm-120x50-2.0',
      beamSpanMm: 2700,
      loadPerLevelKg: 2000,
      steelGrade: 'S235',
      safetyFactor: 1.65,
    },
  },
  {
    id: 'heavy-pallet',
    label: 'Heavy Industrial (3,000 kg/lvl)',
    description: '2,700 mm span · 5 levels · 100×75×2.5 upright',
    input: {
      uprightProfileId: 'upr-100x75-2.5',
      beamPitchMm: 1650,
      uprightHeightMm: 8200,
      activeLevels: 5,
      beamProfileId: 'bm-140x50-2.0',
      beamSpanMm: 2700,
      loadPerLevelKg: 3000,
      steelGrade: 'S275',
      safetyFactor: 1.65,
    },
  },
  {
    id: 'longspan-archive',
    label: 'Longspan Carton (900 kg/lvl)',
    description: '2,200 mm span · 4 levels · 80×60×1.8 upright',
    input: {
      uprightProfileId: 'upr-80x60-1.8',
      beamPitchMm: 1200,
      uprightHeightMm: 4500,
      activeLevels: 4,
      beamProfileId: 'bm-80x50-1.5',
      beamSpanMm: 2200,
      loadPerLevelKg: 900,
      steelGrade: 'S235',
      safetyFactor: 1.65,
    },
  },
];

function classifyStatus(utilizationPct: number): SwlStatus {
  if (utilizationPct > 100) return 'OVERLOAD';
  if (utilizationPct >= 85) return 'WARNING';
  return 'PASS';
}

function combineStatus(a: SwlStatus, b: SwlStatus): SwlStatus {
  if (a === 'OVERLOAD' || b === 'OVERLOAD') return 'OVERLOAD';
  if (a === 'WARNING' || b === 'WARNING') return 'WARNING';
  return 'PASS';
}

function computeUprightSwl(
  profile: UprightProfileSpec,
  beamPitchMm: number,
  uprightHeightMm: number,
  yieldStrengthMpa: number,
  safetyFactor: number
): { swlKg: number; slendernessFactor: number } {
  // Normalized pitch curve relative to 1,500 mm standard first-beam elevation
  const pitchRatio = Math.max(0.75, beamPitchMm / 1500);
  const pitchFactor = 1 / Math.pow(pitchRatio, 0.72);
  // Subtle height slenderness reduction above 6m total frame height
  const heightExcessM = Math.max(0, uprightHeightMm / 1000 - 6);
  const heightFactor = Math.max(0.78, 1 - heightExcessM * 0.025);
  const slendernessFactor = Math.max(0.42, Math.min(1.18, pitchFactor * heightFactor));

  const materialFactor = Math.pow(yieldStrengthMpa / 235, 0.65);
  const sfFactor = 1.65 / safetyFactor;
  const swlKg = Math.round((profile.baseFrameCapacityKg * slendernessFactor * materialFactor * sfFactor) / 50) * 50;
  return { swlKg: Math.max(500, swlKg), slendernessFactor };
}

function computeBeamMetrics(
  beam: BeamProfileSpec,
  beamSpanMm: number,
  loadPerLevelKg: number,
  yieldStrengthMpa: number,
  safetyFactor: number
): {
  strengthSwlKg: number;
  deflectionSwlKg: number;
  swlKg: number;
  deflectionMm: number;
  deflectionLimitMm: number;
} {
  // Simply supported UDL beam pair model (with semi-rigid connector credit factor 1.08)
  const E_N_MM2 = 210_000;
  const G = 9.81;
  const spanMm = Math.max(1000, beamSpanMm);
  const ixxMm4 = beam.ixxPairCm4 * 10_000;
  const wxxMm3 = beam.wxxPairCm3 * 1_000;

  // Bending moment M = W*L/8 (connector semi-rigidity slightly lowers effective mid-span moment)
  const allowableStressMpa = yieldStrengthMpa / safetyFactor;
  const connectorCredit = 1.08;
  const wStrengthN = (8 * allowableStressMpa * wxxMm3 * connectorCredit) / spanMm;
  const strengthSwlKg = Math.max(200, Math.round(wStrengthN / G / 25) * 25);

  // EN 15512 serviceability deflection limit: delta <= L / 200
  const deflectionLimitMm = spanMm / 200;
  const wDeflectionN = (deflectionLimitMm * 384 * E_N_MM2 * ixxMm4) / (5 * Math.pow(spanMm, 3));
  const deflectionSwlKg = Math.max(200, Math.round(wDeflectionN / G / 25) * 25);

  const swlKg = Math.min(strengthSwlKg, deflectionSwlKg);

  // Actual mid-span deflection for requested UDL load (pair)
  const appliedLoadN = Math.max(0, loadPerLevelKg) * G;
  const deflectionMm = (5 * appliedLoadN * Math.pow(spanMm, 3)) / (384 * E_N_MM2 * ixxMm4);

  return {
    strengthSwlKg,
    deflectionSwlKg,
    swlKg,
    deflectionMm: Number(deflectionMm.toFixed(1)),
    deflectionLimitMm: Number(deflectionLimitMm.toFixed(1)),
  };
}

export function calculateSafeWorkingLoad(input: SwlCalculatorInput): SwlCalculatorResult {
  const uprightProfile =
    UPRIGHT_PROFILES.find((p) => p.id === input.uprightProfileId) || UPRIGHT_PROFILES[2];
  const beamProfile =
    BEAM_PROFILES.find((b) => b.id === input.beamProfileId) || BEAM_PROFILES[2];

  const steelSpec = STEEL_GRADES[input.steelGrade] || STEEL_GRADES.S235;
  const beamPitchMm = Math.max(800, Math.min(3500, Math.round(input.beamPitchMm)));
  const uprightHeightMm = Math.max(2000, Math.min(14000, Math.round(input.uprightHeightMm)));
  const activeLevels = Math.max(1, Math.min(8, Math.round(input.activeLevels)));
  const beamSpanMm = Math.max(1200, Math.min(3600, Math.round(input.beamSpanMm)));
  const loadPerLevelKg = Math.max(100, Math.min(6000, Math.round(input.loadPerLevelKg)));
  const safetyFactor = Math.max(1.25, Math.min(2.5, Number(input.safetyFactor) || 1.65));

  // Self-weight allowance per interior shared upright frame (2 half-spans of beams + frame dead load)
  const beamDeadWeightPerLevelKg = (beamProfile.unitWeightPairKgPerM * beamSpanMm) / 1000;
  const frameDeadWeightKg = uprightProfile.unitWeightKgPerM * 2 * (uprightHeightMm / 1000) * 1.32;
  const uprightRequiredLoadKg = Math.round(
    activeLevels * (loadPerLevelKg + beamDeadWeightPerLevelKg) + frameDeadWeightKg
  );

  const { swlKg: uprightSwlKg, slendernessFactor: uprightSlendernessFactor } = computeUprightSwl(
    uprightProfile,
    beamPitchMm,
    uprightHeightMm,
    steelSpec.fyMpa,
    safetyFactor
  );
  const uprightUtilizationPct = Number(((uprightRequiredLoadKg / uprightSwlKg) * 100).toFixed(1));
  const uprightStatus = classifyStatus(uprightUtilizationPct);

  const beamMetrics = computeBeamMetrics(
    beamProfile,
    beamSpanMm,
    loadPerLevelKg,
    steelSpec.fyMpa,
    safetyFactor
  );
  const beamRequiredLoadKg = loadPerLevelKg;
  const beamUtilizationPct = Number(((beamRequiredLoadKg / beamMetrics.swlKg) * 100).toFixed(1));
  const beamStatus = classifyStatus(beamUtilizationPct);

  const overallStatus = combineStatus(uprightStatus, beamStatus);

  // Recommend lowest safe upright / beam profile when utilization exceeds 95%
  let recommendedUprightId: string | null = null;
  if (uprightUtilizationPct > 95) {
    const candidate = UPRIGHT_PROFILES.find((p) => {
      const cap = computeUprightSwl(p, beamPitchMm, uprightHeightMm, steelSpec.fyMpa, safetyFactor);
      const req = Math.round(
        activeLevels * (loadPerLevelKg + beamDeadWeightPerLevelKg) +
          p.unitWeightKgPerM * 2 * (uprightHeightMm / 1000) * 1.32
      );
      return req / cap.swlKg <= 0.92;
    });
    if (candidate && candidate.id !== uprightProfile.id) recommendedUprightId = candidate.id;
  }

  let recommendedBeamId: string | null = null;
  if (beamUtilizationPct > 95) {
    const candidate = BEAM_PROFILES.find((b) => {
      const m = computeBeamMetrics(b, beamSpanMm, loadPerLevelKg, steelSpec.fyMpa, safetyFactor);
      return loadPerLevelKg / m.swlKg <= 0.92;
    });
    if (candidate && candidate.id !== beamProfile.id) recommendedBeamId = candidate.id;
  }

  const notes: string[] = [];
  if (beamMetrics.deflectionSwlKg < beamMetrics.strengthSwlKg) {
    notes.push(
      `Beam pair is deflection-governed (L/200 = ${beamMetrics.deflectionLimitMm} mm limit caps SWL at ${beamMetrics.deflectionSwlKg.toLocaleString('en-US')} kg).`
    );
  } else {
    notes.push(
      `Beam pair is bending-strength-governed (allowable stress ${(steelSpec.fyMpa / safetyFactor).toFixed(0)} MPa at SF ${safetyFactor.toFixed(2)}).`
    );
  }
  if (beamPitchMm > 1800) {
    notes.push(
      `Beam pitch ${beamPitchMm.toLocaleString('en-US')} mm reduces frame buckling capacity (slenderness factor ${uprightSlendernessFactor.toFixed(2)}×).`
    );
  }
  if (overallStatus === 'OVERLOAD') {
    notes.push('One or more members exceed preliminary SWL. Upgrade the highlighted profile before fabrication.');
  } else if (overallStatus === 'WARNING') {
    notes.push('Utilization is between 85% and 100% — verify with Gazipur Engineering for dynamic impact and floor anchor check.');
  } else {
    notes.push('Preliminary envelope passes. Final sign-off requires slab thickness, seismic zone, and bracing audit.');
  }

  return {
    uprightProfile,
    beamProfile,
    steelGrade: input.steelGrade,
    yieldStrengthMpa: steelSpec.fyMpa,
    safetyFactor,
    uprightSwlKg,
    uprightRequiredLoadKg,
    uprightUtilizationPct,
    uprightSlendernessFactor: Number(uprightSlendernessFactor.toFixed(2)),
    uprightStatus,
    beamStrengthSwlKg: beamMetrics.strengthSwlKg,
    beamDeflectionSwlKg: beamMetrics.deflectionSwlKg,
    beamSwlKg: beamMetrics.swlKg,
    beamRequiredLoadKg,
    beamDeflectionMm: beamMetrics.deflectionMm,
    beamDeflectionLimitMm: beamMetrics.deflectionLimitMm,
    beamUtilizationPct,
    beamStatus,
    overallStatus,
    recommendedUprightId,
    recommendedBeamId,
    notes,
  };
}

export interface BeamDeflectionPoint {
  xMm: number;
  ratio: number;
  deflectionMm: number;
  momentKnM: number;
  shearKn: number;
}

export interface BeamLoadEnvelopePoint {
  spanMm: number;
  strengthSwlKg: number;
  deflectionSwlKg: number;
  safeSwlKg: number;
}

export interface BeamStressMetrics {
  maxMomentKnM: number;
  maxShearKn: number;
  bendingStressMpa: number;
  allowableStressMpa: number;
  stressUtilizationPct: number;
  deflectionUtilizationPct: number;
  governingMode: 'DEFLECTION' | 'STRENGTH';
  crossoverSpanMm: number | null;
}

const E_STEEL_N_MM2 = 210_000;
const GRAVITY_MS2 = 9.81;
const CONNECTOR_CREDIT = 1.08;

/**
 * Exact Euler-Bernoulli simply-supported UDL metrics at distance xMm from left upright.
 */
export function computeBeamPointMetrics(
  beam: BeamProfileSpec,
  beamSpanMm: number,
  loadPerLevelKg: number,
  xMm: number
): BeamDeflectionPoint {
  const L = Math.max(1000, beamSpanMm);
  const x = Math.max(0, Math.min(L, xMm));
  const ixxMm4 = beam.ixxPairCm4 * 10_000;
  const totalLoadN = Math.max(0, loadPerLevelKg) * GRAVITY_MS2;
  const w = totalLoadN / L; // N/mm

  const deflectionMm = (w * x * (Math.pow(L, 3) - 2 * L * x * x + Math.pow(x, 3))) / (24 * E_STEEL_N_MM2 * ixxMm4);
  const momentNmm = (w * x * (L - x)) / 2;
  const shearN = w * (L / 2 - x);

  return {
    xMm: Math.round(x),
    ratio: x / L,
    deflectionMm: Number(deflectionMm.toFixed(2)),
    momentKnM: Number((momentNmm / 1_000_000).toFixed(2)),
    shearKn: Number((shearN / 1_000).toFixed(2)),
  };
}

export function computeBeamDeflectionCurve(
  beam: BeamProfileSpec,
  beamSpanMm: number,
  loadPerLevelKg: number,
  samples = 36
): BeamDeflectionPoint[] {
  const count = Math.max(8, Math.round(samples));
  const L = Math.max(1000, beamSpanMm);
  const pts: BeamDeflectionPoint[] = [];
  for (let i = 0; i <= count; i++) {
    pts.push(computeBeamPointMetrics(beam, L, loadPerLevelKg, (L * i) / count));
  }
  return pts;
}

export function computeBeamLoadEnvelope(
  beam: BeamProfileSpec,
  yieldStrengthMpa: number,
  safetyFactor: number,
  minSpanMm = 1200,
  maxSpanMm = 3600,
  stepMm = 100
): BeamLoadEnvelopePoint[] {
  const pts: BeamLoadEnvelopePoint[] = [];
  const start = Math.max(800, minSpanMm);
  const end = Math.max(start + stepMm, maxSpanMm);
  const sf = Math.max(1.25, Math.min(2.5, safetyFactor || 1.65));

  for (let span = start; span <= end; span += stepMm) {
    const m = computeBeamMetrics(beam, span, 0, yieldStrengthMpa, sf);
    pts.push({
      spanMm: span,
      strengthSwlKg: m.strengthSwlKg,
      deflectionSwlKg: m.deflectionSwlKg,
      safeSwlKg: m.swlKg,
    });
  }
  return pts;
}

export function computeBeamStressMetrics(
  beam: BeamProfileSpec,
  beamSpanMm: number,
  loadPerLevelKg: number,
  yieldStrengthMpa: number,
  safetyFactor: number
): BeamStressMetrics {
  const L = Math.max(1000, beamSpanMm);
  const sf = Math.max(1.25, Math.min(2.5, safetyFactor || 1.65));
  const ixxMm4 = beam.ixxPairCm4 * 10_000;
  const wxxMm3 = beam.wxxPairCm3 * 1_000;
  const totalLoadN = Math.max(0, loadPerLevelKg) * GRAVITY_MS2;

  const maxMomentNmm = (totalLoadN * L) / 8;
  const maxShearKn = totalLoadN / 2 / 1_000;
  // Reflect connector semi-rigidity consistently with computeBeamMetrics
  const bendingStressMpa = maxMomentNmm / (wxxMm3 * CONNECTOR_CREDIT);
  const allowableStressMpa = yieldStrengthMpa / sf;

  const deflectionLimitMm = L / 200;
  const midDeflectionMm = (5 * totalLoadN * Math.pow(L, 3)) / (384 * E_STEEL_N_MM2 * ixxMm4);

  const stressUtilizationPct = allowableStressMpa > 0 ? (bendingStressMpa / allowableStressMpa) * 100 : 0;
  const deflectionUtilizationPct = deflectionLimitMm > 0 ? (midDeflectionMm / deflectionLimitMm) * 100 : 0;

  // Analytical crossover span where W_strength(L) === W_deflection(L):
  // (8 * sigma_allow * W * c) / L = (384 * E * I) / (5 * 200 * L^2)
  // => L_cross = (384 * E * I) / (1000 * 8 * sigma_allow * W * c)
  const denom = 1000 * 8 * allowableStressMpa * wxxMm3 * CONNECTOR_CREDIT;
  const crossoverRaw = denom > 0 ? (384 * E_STEEL_N_MM2 * ixxMm4) / denom : null;
  const crossoverSpanMm =
    crossoverRaw && Number.isFinite(crossoverRaw) ? Math.round(crossoverRaw) : null;

  return {
    maxMomentKnM: Number((maxMomentNmm / 1_000_000).toFixed(2)),
    maxShearKn: Number(maxShearKn.toFixed(2)),
    bendingStressMpa: Number(bendingStressMpa.toFixed(1)),
    allowableStressMpa: Number(allowableStressMpa.toFixed(1)),
    stressUtilizationPct: Number(stressUtilizationPct.toFixed(1)),
    deflectionUtilizationPct: Number(deflectionUtilizationPct.toFixed(1)),
    governingMode: deflectionUtilizationPct >= stressUtilizationPct ? 'DEFLECTION' : 'STRENGTH',
    crossoverSpanMm,
  };
}

