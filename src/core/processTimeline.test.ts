import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROCESS_TIMELINE_STEPS,
  PROCESS_TIMELINE_TOTAL_AUDIO_S,
  computeAudioStoryProgress,
  computeStepCameraTransform,
  computeStepRailProgress,
  resolveProcessStepIndexAtTime,
} from './processTimeline';

test('PROCESS_TIMELINE_STEPS covers 0.0s to 18.5s contiguously across 7 steps', () => {
  assert.equal(PROCESS_TIMELINE_STEPS.length, 7);
  assert.equal(PROCESS_TIMELINE_STEPS[0].startTimeS, 0);
  assert.equal(PROCESS_TIMELINE_STEPS[6].endTimeS, PROCESS_TIMELINE_TOTAL_AUDIO_S);

  for (let i = 0; i < PROCESS_TIMELINE_STEPS.length; i += 1) {
    const st = PROCESS_TIMELINE_STEPS[i];
    assert.equal(st.index, i);
    assert.equal(st.step, String(i + 1).padStart(2, '0'));
    assert.ok(st.endTimeS > st.startTimeS, `Step ${st.step} must have positive duration`);
    if (i > 0) {
      assert.equal(
        st.startTimeS,
        PROCESS_TIMELINE_STEPS[i - 1].endTimeS,
        `Step ${st.step} must align contiguously with previous step`
      );
    }
    assert.ok(st.sceneImageSrc.startsWith('/assets/process-scenes/'), `Step ${st.step} must have dedicated scene asset`);
  }
  const uniqueScenes = new Set(PROCESS_TIMELINE_STEPS.map((st) => st.sceneImageSrc));
  assert.equal(uniqueScenes.size, 7, 'All 7 stages must have distinct dedicated scene images');
});

test('resolveProcessStepIndexAtTime maps exact voiceover timecodes to steps 01–07', () => {
  assert.equal(resolveProcessStepIndexAtTime(-1), 0);
  assert.equal(resolveProcessStepIndexAtTime(0), 0);
  assert.equal(resolveProcessStepIndexAtTime(2.49), 0);
  assert.equal(resolveProcessStepIndexAtTime(2.5), 1);
  assert.equal(resolveProcessStepIndexAtTime(5.49), 1);
  assert.equal(resolveProcessStepIndexAtTime(5.5), 2);
  assert.equal(resolveProcessStepIndexAtTime(8.49), 2);
  assert.equal(resolveProcessStepIndexAtTime(8.5), 3);
  assert.equal(resolveProcessStepIndexAtTime(11.49), 3);
  assert.equal(resolveProcessStepIndexAtTime(11.5), 4);
  assert.equal(resolveProcessStepIndexAtTime(13.99), 4);
  assert.equal(resolveProcessStepIndexAtTime(14.0), 5);
  assert.equal(resolveProcessStepIndexAtTime(15.99), 5);
  assert.equal(resolveProcessStepIndexAtTime(16.0), 6);
  assert.equal(resolveProcessStepIndexAtTime(18.5), 6);
  assert.equal(resolveProcessStepIndexAtTime(25), 6);
});

test('computeStepCameraTransform clamps translate within overscan bounds to prevent blank edges', () => {
  for (const step of PROCESS_TIMELINE_STEPS) {
    const tf = computeStepCameraTransform(step);
    const match = tf.match(/translate3d\((-?[\d.]+)%, (-?[\d.]+)%, 0\) scale\(([\d.]+)\)/);
    assert.ok(match, `Unexpected transform format: ${tf}`);
    const tx = Math.abs(Number(match[1]));
    const ty = Math.abs(Number(match[2]));
    const s = Number(match[3]);
    const maxSafe = ((s - 1) / (2 * s)) * 100 + 0.01;
    assert.ok(tx <= maxSafe, `Step ${step.step} X shift ${tx}% exceeds safe overscan ${maxSafe}%`);
    assert.ok(ty <= maxSafe, `Step ${step.step} Y shift ${ty}% exceeds safe overscan ${maxSafe}%`);
  }
});

test('computeAudioStoryProgress and computeStepRailProgress normalize cleanly within [0, 1]', () => {
  assert.equal(computeAudioStoryProgress(-5), 0);
  assert.equal(computeAudioStoryProgress(0), 0);
  assert.ok(Math.abs(computeAudioStoryProgress(9.25) - 0.5) < 0.001);
  assert.equal(computeAudioStoryProgress(40), 1);
  assert.ok(Math.abs(computeStepRailProgress(0) - 1 / 7) < 0.001);
  assert.equal(computeStepRailProgress(6), 1);
  assert.equal(computeStepRailProgress(99), 1);
});
