import test from 'node:test';
import assert from 'node:assert/strict';
import { planSize } from '../lib/physical-size.ts';

test('uniform sizing retains the original dimensions and respects existing scale', () => {
  const original = [119.88,44.88,49.10];
  const result = planSize(original, 1, 255);
  assert.deepEqual(original, [119.88,44.88,49.10]);
  assert.ok(Math.abs(result.next[0] - 255) < 1e-8);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(result.next[i] / original[i] - result.ratio) < 1e-8);
  const restored = planSize(result.next, result.nextScale, 119.88);
  assert.ok(Math.abs(restored.nextScale - 1) < 1e-8);
});
test('unusable length and out-of-range scale are rejected', () => {
  for (const length of [0,-1,Infinity,NaN,1e9,1e-7]) assert.equal(planSize([240,91,110],1,length),null);
  assert.equal(planSize([0,91,110],1,240),null);
});
