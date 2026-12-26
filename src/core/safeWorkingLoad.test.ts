import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEAM_PROFILES,
  SWL_PRESETS,
  calculateSafeWorkingLoad,
  computeBeamDeflectionCurve,
  computeBeamLoadEnvelope,
  computeBeamPointMetrics,
  computeBeamStressMetrics,
} from './safeWorkingLoad';

test('standard RMG preset returns PASS for both upright and beam pair', () => {
  const result = calculateSafeWorkingLoad(SWL_PRESETS[0].input);
  assert.equal(result.overallStatus, 'PASS');
  assert.equal(result.uprightStatus, 'PASS');
  assert.equal(result.beamStatus, 'PASS');
  assert.ok(result.uprightSwlKg > result.uprightRequiredLoadKg);
  assert.ok(result.beamSwlKg >= result.beamRequiredLoadKg);
  assert.ok(result.beamDeflectionMm <= result.beamDeflectionLimitMm);
});

test('excessive span and load trigger OVERLOAD and suggest stronger beam profile', () => {
  const result = calculateSafeWorkingLoad({
    uprightProfileId: 'upr-80x60-1.8',
    beamPitchMm: 2200,
    uprightHeightMm: 9000,
    activeLevels: 6,
    beamProfileId: 'bm-80x50-1.5',
    beamSpanMm: 2700,
    loadPerLevelKg: 2500,
    steelGrade: 'S235',
    safetyFactor: 1.65,
  });
  assert.equal(result.overallStatus, 'OVERLOAD');
  assert.equal(result.uprightStatus, 'OVERLOAD');
  assert.equal(result.beamStatus, 'OVERLOAD');
  assert.ok(result.recommendedBeamId !== null);
});

test('higher steel grade increases both beam and upright SWL', () => {
  const base = {
    uprightProfileId: 'upr-90x70-2.0',
    beamPitchMm: 1500,
    uprightHeightMm: 6000,
    activeLevels: 4,
    beamProfileId: 'bm-120x50-2.0',
    beamSpanMm: 2400,
    loadPerLevelKg: 2000,
    safetyFactor: 1.65,
  };
  const s235 = calculateSafeWorkingLoad({ ...base, steelGrade: 'S235' });
  const s355 = calculateSafeWorkingLoad({ ...base, steelGrade: 'S355' });
  assert.ok(s355.uprightSwlKg > s235.uprightSwlKg);
  assert.ok(s355.beamStrengthSwlKg > s235.beamStrengthSwlKg);
});

test('longer beam pitch reduces upright frame buckling capacity', () => {
  const tightPitch = calculateSafeWorkingLoad({
    ...SWL_PRESETS[0].input,
    beamPitchMm: 1200,
  });
  const tallPitch = calculateSafeWorkingLoad({
    ...SWL_PRESETS[0].input,
    beamPitchMm: 2400,
  });
  assert.ok(tallPitch.uprightSwlKg < tightPitch.uprightSwlKg);
  assert.ok(tallPitch.uprightSlendernessFactor < tightPitch.uprightSlendernessFactor);
});

test('Euler-Bernoulli deflection curve is symmetric and matches mid-span SWL result', () => {
  const beam = BEAM_PROFILES.find((b) => b.id === 'bm-120x50-2.0')!;
  const res = calculateSafeWorkingLoad({
    ...SWL_PRESETS[0].input,
    beamProfileId: beam.id,
    beamSpanMm: 2700,
    loadPerLevelKg: 2000,
    steelGrade: 'S235',
  });
  const curve = computeBeamDeflectionCurve(beam, 2700, 2000, 40);
  assert.equal(curve.length, 41);
  assert.equal(curve[0].deflectionMm, 0);
  assert.equal(curve[40].deflectionMm, 0);
  assert.equal(curve[10].deflectionMm, curve[30].deflectionMm);
  assert.ok(Math.abs(curve[20].deflectionMm - res.beamDeflectionMm) <= 0.15);

  const quarter = computeBeamPointMetrics(beam, 2700, 2000, 675);
  assert.ok(quarter.momentKnM > 0 && quarter.shearKn > 0);
});

test('load envelope decreases with span and computes bending stress metrics', () => {
  const beam = BEAM_PROFILES.find((b) => b.id === 'bm-120x50-2.0')!;
  const env = computeBeamLoadEnvelope(beam, 235, 1.65, 1200, 3600, 300);
  assert.ok(env.length >= 9);
  for (let i = 1; i < env.length; i++) {
    assert.ok(env[i].safeSwlKg <= env[i - 1].safeSwlKg);
  }
  const stress = computeBeamStressMetrics(beam, 2700, 2000, 235, 1.65);
  assert.ok(stress.maxMomentKnM > 0);
  assert.ok(stress.bendingStressMpa > 0);
  assert.ok(stress.crossoverSpanMm !== null && stress.crossoverSpanMm > 0);
});

