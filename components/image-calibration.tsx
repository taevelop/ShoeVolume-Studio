import { useRef, useState } from 'react';
import { calibration, detectSpan, imageSize, nudge, type MeasureMode, type Point2 } from '../lib/image-calibration';
import type { PlaneState, Vec3 } from '../lib/project';

const modes = {horizontal:'수평', vertical:'수직', free:'자유'} as const;
const arrows: Record<string,Point2> = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
const pct = (n:number) => n*100+'%';

export function ImageCalibration({ plane, dimensions, axis, apply }: {
  plane: PlaneState; dimensions: Vec3; axis: string; apply: (width: number) => void;
}) {
  const [points, setPoints] = useState<Point2[]>([]);
  const [active,setActive] = useState(0);
  const [mode,setMode] = useState<MeasureMode>('horizontal');
  const [size,setSize] = useState<Point2>([0,0]);
  const [hover,setHover] = useState<Point2|null>(null);
  const [message,setMessage] = useState('');
  const [length, setLength] = useState('');
  const img = useRef<HTMLImageElement>(null), stage = useRef<HTMLDivElement>(null);
  const [iw,ih]=size, aspect=ih?iw/ih:0;
  const [l,w,h] = dimensions;
  const result = calibration(points, aspect, Number(length),mode);
  const current = aspect && imageSize(aspect, axis === 'YZ' ? w : l, axis === 'XY' ? w : h, plane.imageWidthMm)[0];
  const [a,b] = points;
  const lens=hover ?? points[active];
  const horizontal=mode==='horizontal', vertical=mode==='vertical';
  const source=plane.image!.dataUrl;
  function select(i:number) {
    setActive(i); setHover(null); stage.current?.focus({preventScroll:true});
  }
  function place(point:Point2, i=points.length<2 ? points.length : active) {
    const next=points.slice(); next[i]=point;
    setPoints(next); setMessage(''); select(i);
  }
  function auto() {
    if(!img.current || !iw) return;
    const found=bitmapSpan(img.current,plane.flip,vertical);
    if(!found){
      setMessage('윤곽이 불분명합니다. 단색 배경의 이미지로 바꾸거나 직접 두 점을 찍어 주세요.');
      return;
    }
    setPoints(found); select(0);
    setMessage('윤곽에서 찾은 두 점을 확인하세요. 그림자나 치수선이 포함될 수 있습니다.');
  }
  function locate(e:React.MouseEvent<HTMLDivElement>): Point2 {
    const rect=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
  }
  return <form className="calibrate" onSubmit={e => {
    e.preventDefault();
    if (result?.valid && Number(length)>=0.01) apply(result.width);
  }}>
    <div className="cal-row">
      <div className="cal-switch" role="group" aria-label="거리 측정 방향">
        {(Object.keys(modes) as MeasureMode[]).map(key=><button key={key} type="button" aria-pressed={mode===key}
          onClick={()=>{if(mode!==key){setMode(key);setMessage('');setLength('');}}}>{modes[key]}</button>)}
      </div>
      <button type="button" className="button button-outline" disabled={!aspect || mode==='free'} onClick={auto}>윤곽 자동 보정</button>
    </div>
    <p aria-live="polite">{message || (!b ? (mode==='free' ? '두 점 사이의 직선거리를 측정합니다.' : modes[mode]+' 방향의 양 끝점을 자동으로 찾거나 직접 찍으세요.') : modes[mode]+' 거리를 확인하고 실제 치수를 입력하세요.')}</p>
    <div className="cal-stage">
      <div className="cal-bitmap" ref={stage} tabIndex={0} role="group" aria-label="이미지 기준점 선택 및 방향키 조정"
        onClick={e=>place(locate(e))} onMouseMove={e=>setHover(locate(e))} onMouseLeave={()=>setHover(null)}
        onKeyDown={e=>{
          const delta=arrows[e.key];
          if(!delta || !iw) return;
          e.preventDefault(); e.stopPropagation();
          const step=e.shiftKey?10:1;
          place(nudge(points[active] ?? [0.5,0.5],delta[0]*step,delta[1]*step,iw,ih),active);
        }}>
        <img ref={img} src={source} alt="실측할 참조 이미지" draggable={false}
          style={{transform:plane.flip ? 'scaleX(-1)' : undefined}}
          onLoad={e => setSize([e.currentTarget.naturalWidth,e.currentTarget.naturalHeight])} />
        <svg width="100%" height="100%" aria-hidden="true">
          {points.map(([x,y],i)=><line key={i} x1={horizontal?pct(x):0} x2={horizontal?pct(x):'100%'} y1={vertical?pct(y):0} y2={vertical?pct(y):'100%'} stroke={mode==='free'?'none':'#1558e8'} strokeDasharray="5 3"/>)}
          {b && [5,2].map(weight => <line key={weight} x1={pct(a[0])} y1={pct(a[1])} x2={pct(vertical?a[0]:b[0])} y2={pct(horizontal?a[1]:b[1])} stroke={weight===5?'white':'#1558e8'} strokeWidth={weight}/>)}
          {points.map(([x,y],i) => <circle key={i} cx={pct(x)} cy={pct(y)} r="5" fill={active===i?'#1558e8':'#163356'} stroke="white" strokeWidth="2"/>)}
          {hover && <g stroke="#1358e0" strokeWidth="1"><line x1={pct(hover[0])} x2={pct(hover[0])} y2="100%"/><line y1={pct(hover[1])} y2={pct(hover[1])} x2="100%"/></g>}
        </svg>
        {lens && <div className="cal-lens" style={{left:lens[0]>.5?'0':'auto',right:lens[0]>.5?'auto':'0'}} aria-hidden="true">
          <img src={source} alt="" draggable={false} style={{width:iw*5,height:ih*5,
            left:'calc(50% - '+lens[0]*iw*5+'px)',top:'calc(50% - '+lens[1]*ih*5+'px)',
            transform:plane.flip?'scaleX(-1)':undefined}}/>
        </div>}
      </div>
    </div>
    <div className="cal-row">
      <div className="cal-switch">{['A','B'].map((name,i)=><button key={name} type="button" disabled={!points[i]} aria-pressed={!!points[i] && active===i} onClick={()=>select(i)}>{name}점</button>)}</div>
      <button type="button" className="button button-outline" disabled={!a} onClick={() => {setPoints([]);setActive(0);setMessage('');}}>다시 찍기</button>
      <span aria-live="polite">{result ? '현재 거리 ' + (current*result.fraction).toFixed(2) + ' mm' : b ? '측정 방향의 거리가 0입니다.' : points.length + ' / 2점'}</span>
    </div>
    <small>5배 확대 · A/B점 선택 후 방향키 1px · Shift + 방향키 10px</small>
    <div className="cal-row">
      <label>실제 {modes[mode]} 거리 (mm) <input required type="number" step="any" min="0.01" inputMode="decimal" placeholder="거리 입력" value={length} onChange={e => setLength(e.target.value)} /></label>
      <button className="button button-primary" disabled={!result?.valid || Number(length)<0.01}>이 면에 적용</button>
    </div>
    <p aria-live="polite">{result && length ? result.valid && Number(length)>=0.01 ?
      '보정 후 이미지 전체 크기  '+result.width.toFixed(2)+' × '+result.height.toFixed(2)+' mm' : '거리와 선택한 점을 확인하세요. 이미지 가로·세로는 각각 0.01~10,000mm까지 가능합니다.' :
      '이미지 중심을 유지하고 가로와 세로를 같은 비율로 조정합니다.'}</p>
  </form>;
}

export function bitmapSpan(img:HTMLImageElement,flip:boolean,vertical:boolean) {
    const iw=img.naturalWidth, ih=img.naturalHeight;
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,2048/Math.max(iw,ih));
    const width=canvas.width=Math.max(1,Math.round(iw*scale));
    const height=canvas.height=Math.max(1,Math.round(ih*scale));
    const ctx=canvas.getContext('2d');
    if(!ctx) return null;
    if(flip){ctx.translate(width,0); ctx.scale(-1,1);}
    ctx.drawImage(img,0,0,width,height);
    return detectSpan(ctx.getImageData(0,0,width,height).data,width,height,vertical);
}
