import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScrollControlState, formatWhatsAppTarget } from './scrollHelper';

test('computeScrollControlState hides button when page has negligible scroll range', () => {
  const res = computeScrollControlState(0, 900, 920);
  assert.equal(res.showControl, false);
});

test('computeScrollControlState shows down icon at top and up icon when scrolled down', () => {
  const atTop = computeScrollControlState(0, 900, 2600);
  assert.equal(atTop.showControl, true);
  assert.equal(atTop.direction, 'down');
  assert.equal(atTop.progressPercent, 0);

  const midDown = computeScrollControlState(500, 900, 2600);
  assert.equal(midDown.showControl, true);
  assert.equal(midDown.direction, 'up');
  assert.ok(midDown.progressPercent > 0);
});

test('formatWhatsAppTarget formats +01713001300 properly for WhatsApp chat and phone call', () => {
  const defaultRes = formatWhatsAppTarget('+01713001300');
  assert.equal(defaultRes.displayNumber, '+01713001300');
  assert.equal(defaultRes.waUrl, 'https://wa.me/8801713001300');
  assert.equal(defaultRes.telUrl, 'tel:+8801713001300');

  const digitsOnly = formatWhatsAppTarget('8801713001300');
  assert.equal(digitsOnly.displayNumber, '+01713001300');
  assert.equal(digitsOnly.waUrl, 'https://wa.me/8801713001300');
});
