import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMergeValuesMap,
  countMergeTagResolution,
  DYNAMIC_MERGE_TAGS,
  FEATURED_MERGE_TAGS,
  insertMergeTagAtCursor,
  resolveMergeTags,
  splitMergeTagSegments,
} from './mergeTags';

test('featured merge tags include client_name, project_no, and rack_capacity', () => {
  const keys = FEATURED_MERGE_TAGS.map((t) => t.key);
  assert.ok(keys.includes('client_name'));
  assert.ok(keys.includes('project_no'));
  assert.ok(keys.includes('rack_capacity'));
  assert.ok(DYNAMIC_MERGE_TAGS.length >= 10);
});

test('resolveMergeTags substitutes values, trims/sanitizes, handles aliases, and leaves unresolved tokens intact', () => {
  const raw = {
    client_name: '  Apex Footwear Ltd.  ',
    project_no: '<PRJ-2027-099>',
    rack_capacity: '3,000 kg/level',
    quote_amount: '   ',
  };
  const map = buildMergeValuesMap(raw);
  assert.equal(map.project_no, 'PRJ-2027-099');
  assert.equal('quote_amount' in map, false);

  const output = resolveMergeTags(
    'Dear {{client_name}} ({{client_company}}), Project {{project_no}} — {{rack_capacity}}, total {{quote_amount}}.',
    raw,
  );
  assert.equal(
    output,
    'Dear Apex Footwear Ltd. (Apex Footwear Ltd.), Project PRJ-2027-099 — 3,000 kg/level, total {{quote_amount}}.',
  );
});

test('splitMergeTagSegments and countMergeTagResolution track resolved vs unresolved placeholders', () => {
  const text = 'Hi {{client_name}}, project {{project_no}}, capacity {{rack_capacity}}.';
  const segs = splitMergeTagSegments(text, {
    client_name: 'Karim',
    rack_capacity: '2,500 kg/level',
  });
  assert.deepEqual(
    segs.map((s) => ({ kind: s.kind, text: s.text })),
    [
      { kind: 'text', text: 'Hi ' },
      { kind: 'resolved', text: 'Karim' },
      { kind: 'text', text: ', project ' },
      { kind: 'unresolved', text: '{{project_no}}' },
      { kind: 'text', text: ', capacity ' },
      { kind: 'resolved', text: '2,500 kg/level' },
      { kind: 'text', text: '.' },
    ],
  );
  const counts = countMergeTagResolution(text, {
    client_name: 'Karim',
    rack_capacity: '2,500 kg/level',
  });
  assert.deepEqual(counts, { total: 3, resolved: 2, unresolved: 1 });
});

test('insertMergeTagAtCursor inserts cleanly with smart spacing', () => {
  assert.deepEqual(
    insertMergeTagAtCursor('Hello', '{{client_name}}', 5, 5),
    { nextText: 'Hello {{client_name}}', nextCursor: 21 },
  );
  assert.deepEqual(
    insertMergeTagAtCursor('Project, ready', '{{project_no}}', 7, 7),
    { nextText: 'Project {{project_no}}, ready', nextCursor: 22 },
  );
  assert.deepEqual(
    insertMergeTagAtCursor('Load: XXX kg', '{{rack_capacity}}', 6, 9),
    { nextText: 'Load: {{rack_capacity}} kg', nextCursor: 23 },
  );
});
