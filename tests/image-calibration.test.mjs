import test from 'node:test';
import assert from 'node:assert/strict';
import { calibration, imageSize } from '../lib/image-calibration.ts';

test('horizontal, vertical and diagonal distances retain the bitmap aspect', () => {
  for (const [points,mm] of [[[[0,0],[0.5,0]],100],[[[0,0],[0,1]],100],[[[0,0],[0.3,0.8]],100],[[[1,0],[0.7,0.8]],100]]) {
    const result = calibration(points,2,mm);
    assert.ok(result.valid);
    assert.ok(Math.abs(result.width-200)<1e-8);
    assert.ok(Math.abs(result.height-100)<1e-8);
  }
});
test('rejects coincident points and invalid physical distances', () => {
  assert.equal(calibration([[1,1],[1,1]],2,120),null);
  for (const n of [0,-1,NaN,Infinity,20000]) assert.equal(calibration([[0,0],[1,0]],2,n).valid,false);
});
test('calibration survives frame changes and clearing restores automatic fit', () => {
  assert.deepEqual(imageSize(2,240,80),[160,80]);
  assert.deepEqual(imageSize(2,240,80,300),[300,150]);
  assert.deepEqual(imageSize(2,100,60,300),[300,150]);
  assert.deepEqual(imageSize(2,100,60,undefined),[100,50]);
});
