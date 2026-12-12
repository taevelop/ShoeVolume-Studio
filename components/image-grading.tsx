import { useState } from 'react';
import type { PlaneState, Vec3 } from '../lib/project';
import { imageSize } from '../lib/image-calibration';
import { gradeImage, type Anchor } from '../lib/image-grading';
import { bitmapSpan } from './image-calibration';

const mm=(v:number)=>v.toFixed(2)+' mm';
const signed=(v:number)=>(v>0?'+':'')+mm(v);
export function ImageGrading({plane,dimensions,axis,apply}:{
  plane:PlaneState; dimensions:Vec3; axis:string; apply:(width:number,offset:number)=>void;
}){
  const [grading,setGrading]=useState(false);
  const [aspect,setAspect]=useState(0);
  const [percent,setPercent]=useState('100');
  const [length,setLength]=useState('');
  const [amount,setAmount]=useState('');
  const [anchor,setAnchor]=useState<Anchor>('center');
  const [reverse,setReverse]=useState(false);
  const [bounds,setBounds]=useState([0,1]);
  const [status,setStatus]=useState('');
  const [pixels,setPixels]=useState(1);
  const endView=axis==='YZ';
  const [l,w,h]=dimensions;
  const width=aspect?imageSize(aspect,endView?w:l,axis==='XY'?w:h,plane.imageWidthMm)[0]:0;
  const [left,right]=grading?bounds:[0,1];
  const current=width*(right-left);
  const target=grading?Number(length):width*Number(percent)/100;
  const change=Math.abs(target-current);
  const custom=grading && anchor==='custom';
  const plan=gradeImage(width,plane.imageOffsetMm??0,reverse?right:left,reverse?left:right,
    target,grading?anchor:'center',custom && !amount?NaN:Number(amount));
  const ok=plan && plan.width/aspect<=10000 && plan.width/aspect>=0.01 && Math.abs(target-current)>1e-8;
  const labels=endView?['왼쪽','오른쪽']:['뒤꿈치','앞코'];
  const names=reverse?[labels[1],labels[0]]:labels;
  const anchors:Record<Anchor,string>={heel:labels[0]+' 고정',center:'중심 고정',toe:labels[1]+' 고정',custom:'사용자 지정'};
  function move(i:number,x:number){
    const gap=1/pixels;
    setBounds(old=>i===0?[Math.max(0,Math.min(old[1]-gap,x)),old[1]]:[old[0],Math.min(1,Math.max(old[0]+gap,x))]);
    setStatus('직접 조정한 기준선');
  }
  const scale=ok?plan.ratio:1;
  const shift=ok?plan.shift/width:0;
  const zoom=Math.min(1,1/(scale+2*Math.abs(shift)));
  return <form className="grade" onSubmit={e=>{e.preventDefault();if(ok)apply(plan.width,plan.offset)}}>
    <div className="cal-row">
      <div className="cal-switch">
        <button type="button" aria-pressed={!grading} onClick={()=>setGrading(false)}>그림 전체 비율</button>
        <button type="button" aria-pressed={grading} onClick={()=>setGrading(true)}>{endView?'폭':'길이'} 그레이딩</button>
      </div>
      {grading && !endView && <button type="button" className="button button-outline" onClick={()=>setReverse(!reverse)}>앞코 방향 {reverse?'←':'→'} 변경</button>}
    </div>
    <p>{grading?status+' · 두 선을 신발의 양 끝에 맞추세요. 점선은 두 선의 중심입니다.':'그림 중심을 고정하고 가로와 세로를 같은 비율로 조절합니다. 현재 크기가 100%입니다.'}</p>
    <div className="grade-stage">
      <div className="grade-image" style={{transform:'scale('+zoom+')'}}>
        <img alt="원본 크기" src={plane.image!.dataUrl} draggable={false} style={{transform:plane.flip?'scaleX(-1)':undefined}}
          onLoad={e=>{
            const img=e.currentTarget;
            setAspect(img.naturalWidth/img.naturalHeight); setPixels(img.naturalWidth);
            const span=bitmapSpan(img,plane.flip,false);
            if(span){setBounds([span[0][0],span[1][0]]);setStatus('자동으로 찾은 기준선');}
            else setStatus('윤곽을 찾지 못해 그림 양 끝에 선을 놓았습니다');
          }}/>
        <img className="grade-after" alt="조절 후 미리보기" src={plane.image!.dataUrl} draggable={false}
          style={{transform:'translateX('+shift*100+'%) scale('+(plane.flip?-scale:scale)+','+scale+')'}}/>
        {ok && <div className="grade-origin"/>}
        {ok && grading && bounds.map((x,i)=><i key={i} className="grade-result" style={{left:(0.5+shift+(x-0.5)*scale)*100+'%'}}/>)}
        {grading && <><i className="grade-mid" style={{left:((left+right)*50)+'%'}}/>
          {bounds.map((x,i)=><button type="button" key={i} className="grade-guide" style={{left:100*x+'%'}}
            aria-label={names[i]+' 기준선'} title="드래그 또는 방향키로 조절"
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.focus()}}
            onPointerMove={e=>{
              if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
              const rect=e.currentTarget.parentElement!.getBoundingClientRect();
              move(i,(e.clientX-rect.left)/rect.width);
            }}
            onKeyDown={e=>{
              if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
                e.preventDefault();move(i,x+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:1)/pixels);
              }
            }}><span>{names[i]}</span></button>)}
        </>}
      </div>
    </div>
    <div className="grade-summary">{ok && <span className="grade-key">{grading?'파란 선은 변경 전 · 초록 선은 변경 후':'점선은 변경 전 그림 크기'}</span>}현재 {grading?(endView?'폭':'길이'):'그림 가로'} {mm(current)} {ok && <strong> → {mm(target)} · {(100*scale).toFixed(2)}%</strong>}</div>
    {grading ? <>
      <div className="cal-switch">{(Object.keys(anchors) as Anchor[]).map(key=><button type="button" key={key} aria-pressed={anchor===key} onClick={()=>setAnchor(key)}>{anchors[key]}</button>)}</div>
      <div className="cal-row">
        <label>목표 {endView?'폭':'길이'} (mm)<input required type="number" min="0.01" step="any" placeholder={current.toFixed(2)} value={length} onChange={e=>setLength(e.target.value)}/></label>
        {custom && <label>{labels[0]} {target<current?'줄임':'늘림'} (mm)<input required type="number" min="0" step="any" placeholder="분배할 값" value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
      </div>
      <p aria-live="polite">{ok?labels[0]+' '+signed(plan.back)+'  /  '+labels[1]+' '+signed(plan.front):
        custom && target>0?labels[0]+'에 분배할 양을 0~'+mm(change)+' 범위로 입력하세요.':'목표 치수를 입력하면 양쪽 증감량을 표시합니다.'}</p>
    </> : <div className="cal-row">
      <label>확대·축소 (%)<input required type="number" min="0.01" step="any" value={percent} onChange={e=>setPercent(e.target.value)}/></label>
      <div className="cal-switch">{[90,100,105,110,125,150].map(n=><button type="button" key={n} aria-pressed={Number(percent)===n} onClick={()=>setPercent(String(n))}>{n}%</button>)}</div>
    </div>}
    <div className="cal-row"><span>{ok?'그림 전체 '+mm(plan.width)+' × '+mm(plan.width/aspect):
      (grading?length:percent) && Math.abs(target-current)>1e-8 && !custom?'적용 가능한 치수를 입력하세요.':'선택한 이미지 한 면에만 적용됩니다.'}</span>
      <button type="submit" disabled={!ok} className="button button-primary">이 면에 적용</button></div>
  </form>;
}
