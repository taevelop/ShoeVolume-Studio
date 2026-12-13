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

import { detectSpan, nudge } from '../lib/image-calibration.ts';
test('projected spans ignore the perpendicular coordinate',()=>{
  const p=[[0,0],[0.3,0.8]];
  assert.equal(calibration(p,2,30,'horizontal').width,100);
  assert.equal(calibration(p,2,40,'vertical').width,100);
  assert.equal(calibration(p,2,50,'free').width,100);
  assert.equal(calibration([[0,0],[0,1]],2,20,'horizontal'),null);
});
test('nudge in bitmap pixels, clamped at image edges',()=>{
  assert.deepEqual(nudge([0.5,0.5],1,-10,100,50),[0.51,0.3]);
  assert.deepEqual(nudge([1,0],1,-1,100,50),[1,0]);
});
test('transparent and white backgrounds, isolated noise and vertical detection',()=>{
  for(const background of [0,255]){
    const data=new Uint8ClampedArray(100*50*4).fill(background);
    const dot=(x,y)=>data.set([20,30,70,255],4*(y*100+x));
    dot(1,1);
    for(let y=10;y<40;y++)for(let x=15;x<85;x++)dot(x,y);
    assert.deepEqual(detectSpan(data,100,50,false).map(p=>p[0]),[.15,.85]);
    assert.deepEqual(detectSpan(data,100,50,true).map(p=>p[1]),[.2,.8]);
  }
});
test('no suggestion for blank, ambiguous or clipped silhouettes',()=>{
  const data=new Uint8ClampedArray(100*50*4);
  assert.equal(detectSpan(data,100,50,false),null);
  for(let y=10;y<20;y++)for(let x=0;x<20;x++)data[4*(y*100+x)+3]=255;
  assert.equal(detectSpan(data,100,50,false),null);
  for(let y=10;y<20;y++)for(let x=50;x<72;x++)data[4*(y*100+x)+3]=255;
  assert.equal(detectSpan(data,100,50,false),null);
});
