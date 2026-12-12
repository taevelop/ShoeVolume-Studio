import { useState } from 'react';
import { calibration, imageSize, type Point2 } from '../lib/image-calibration';
import type { PlaneState, Vec3 } from '../lib/project';

export function ImageCalibration({ plane, dimensions, axis, apply }: {
  plane: PlaneState; dimensions: Vec3; axis: string; apply: (width: number) => void;
}) {
  const [points, setPoints] = useState<Point2[]>([]);
  const [aspect, setAspect] = useState(0);
  const [length, setLength] = useState('');
  const [l,w,h] = dimensions;
  const result = calibration(points, aspect, Number(length));
  const current = aspect && imageSize(aspect, axis === 'YZ' ? w : l, axis === 'XY' ? w : h, plane.imageWidthMm)[0];
  const [a,b] = points;
  return <form className="calibrate" onSubmit={e => {
    e.preventDefault();
    if (result?.valid) apply(result.width);
  }}>
    <p aria-live="polite">{!a ? '① 이미지에서 기준이 될 첫 점을 찍으세요.' : !b ? '② 실제 거리를 아는 두 번째 점을 찍으세요.' : '③ 두 점 사이의 실제 직선거리를 입력하세요.'}</p>
    <div className="cal-stage">
      <div className="cal-bitmap" onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const point: Point2 = [(e.clientX-rect.left)/rect.width, (e.clientY-rect.top)/rect.height];
        setPoints(old => old.length === 1 ? [old[0],point] : [point]);
      }}>
        <img src={plane.image!.dataUrl} alt="실측할 참조 이미지" draggable={false}
          style={{transform:plane.flip ? 'scaleX(-1)' : undefined}}
          onLoad={e => setAspect(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)} />
        <svg width="100%" height="100%" aria-hidden="true">
          {b && [5,2].map(weight => <line key={weight} x1={a[0]*100+'%'} y1={a[1]*100+'%'} x2={b[0]*100+'%'} y2={b[1]*100+'%'} stroke={weight===5?'white':'#1558e8'} strokeWidth={weight}/>)}
          {points.map(([x,y],i) => <circle key={i} cx={x*100+'%'} cy={y*100+'%'} r="5" fill="#1558e8" stroke="white" strokeWidth="2"/>)}
        </svg>
      </div>
    </div>
    <div className="cal-row">
      <button type="button" className="button button-outline" disabled={!a} onClick={() => setPoints([])}>다시 찍기</button>
      <span aria-live="polite">{result ? '현재 거리 ' + (current*result.fraction).toFixed(2) + ' mm' : b ? '서로 다른 두 점을 찍으세요.' : points.length + ' / 2점'}</span>
    </div>
    <div className="cal-row">
      <label>실제 거리 (mm) <input required type="number" step="any" min="0.01" inputMode="decimal" placeholder="거리 입력" value={length} onChange={e => setLength(e.target.value)} /></label>
      <button className="button button-primary" disabled={!result?.valid || Number(length)<0.01}>이 면에 적용</button>
    </div>
    <p aria-live="polite">{result && length ? result.valid && Number(length)>=0.01 ?
      '보정 후 이미지 전체 크기  '+result.width.toFixed(2)+' × '+result.height.toFixed(2)+' mm' : '거리와 선택한 점을 확인하세요. 이미지 가로·세로는 각각 0.01~10,000mm까지 가능합니다.' :
      '이미지 중심을 유지하고 가로와 세로를 같은 비율로 조정합니다.'}</p>
  </form>;
}
