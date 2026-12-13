export type Anchor = 'heel'|'center'|'toe'|'custom';

// The image origin is its centre. Offsets are in the displayed plane's local mm.
export function gradeImage(width:number, offset:number, heel:number, toe:number,
  target:number, anchor:Anchor, heelAmount=0) {
  const span=Math.abs(toe-heel);
  const current=width*span;
  if (!(width>0 && target>0 && current>0 && Math.min(heel,toe)>=0 && Math.max(heel,toe)<=1)) return null;
  const delta=target-current;
  const back=anchor==='heel'?0:anchor==='toe'?delta:anchor==='center'?delta/2:Math.sign(delta)*heelAmount;
  if (anchor==='custom' && (!(heelAmount>=0) || heelAmount>Math.abs(delta)+1e-8)) return null;
  const nextWidth=target/span;
  const shift=(width-nextWidth)*(heel-0.5)-Math.sign(toe-heel)*back;
  const nextOffset=offset+shift;
  if (!(nextWidth>=0.01 && nextWidth<=10000 && Math.abs(nextOffset)<=10000)) return null;
  return {width:nextWidth,offset:nextOffset,shift,back,front:delta-back,ratio:nextWidth/width};
}
