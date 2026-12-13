import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeImage} from '../lib/image-grading.ts';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
for(const [anchor,back,front] of [['heel',0,10],['center',5,5],['toe',10,0],['custom',3,7]]) {
  test('250 to 260 mm, asymmetrical margins, both directions and shrink: '+anchor,()=>{
    for(const sign of [1,-1]) for(const direction of [1,-1]){
      const heel=direction===1?0.1:0.725, toe=direction===1?0.725:0.1;
      const p=gradeImage(400,13,heel,toe,250+sign*10,anchor,3);
      near(p.back,sign*back); near(p.front,sign*front);
      const moved=x=>p.offset+(x-0.5)*p.width-(13+(x-0.5)*400);
      near(moved(heel),-direction*sign*back);
      near(moved(toe),direction*sign*front);
    }
  });
}
test('110% with centre fixed, including a previous offset',()=>{
  const p=gradeImage(250,-17,0,1,275,'center');
  near(p.offset,-17);near(p.ratio,1.1);
});
test('invalid ranges rejected',()=>{
  for(const target of [0,-1,Infinity,NaN,10001])assert.equal(gradeImage(250,0,0,1,target,'center'),null);
  assert.equal(gradeImage(250,0,0,1,260,'custom',11),null);
  assert.equal(gradeImage(250,0,0,0,260,'heel'),null);
});
