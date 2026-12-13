import { useRef } from 'react';
import type { LastLayer } from '../lib/project';
import { fingerprint, pointDocument, transformPoint } from '../lib/surface-points';
import { validatePoints } from '../lib/project-validation';

export function PointPanel({last,matrix,update,notify,close}:{last:LastLayer;matrix:number[];update:(p:Partial<LastLayer>)=>void;notify:(s:string,type?:'error')=>void;close:()=>void}){
  const input=useRef<HTMLInputElement>(null);
  const latest=useRef(last); latest.current=last;
  const points=last.points??[];
  function exportCsv(){
    const rows=points.map(p=>[p.id,...transformPoint(p.source,matrix)].join(','));
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([['id,x_mm,y_mm,z_mm',...rows].join('\r\n')],{type:'text/csv'}));
    link.download='shoeloft-design-mm.csv'; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }
  async function exchange(file?:File){
    try{
      const hash=await fingerprint(last);
      if(file){
        if(file.size>2_000_000)throw Error('좌표 파일이 너무 큽니다.');
        const doc=JSON.parse(await file.text());
        if(doc.schema!=='shoeloft.surface-points'||doc.version!=='0.1'||doc.model?.sha256!==hash)throw Error('같은 라스트 파일의 v0.1 좌표를 선택하세요.');
        if(doc.source?.unit!==(last.model?last.units:'mm')||doc.source?.up!==(last.model?last.up:'z'))throw Error('원본 단위와 위쪽 축을 먼저 맞춰 주세요.');
        if(last.side && last.side!=='unknown' && doc.model.side!=='unknown' && doc.model.side!==last.side)throw Error('좌우발이 다릅니다.');
        const imported=validatePoints(doc.points);
        if(!imported.length || latest.current!==last)throw Error('좌표 파일과 현재 모델을 다시 확인하세요.');
        if(points.length&&!confirm('현재 기준점 목록을 불러온 좌표로 교체할까요?'))return;
        update({points:imported,side:['left','right'].includes(doc.model.side)?doc.model.side:last.side});
        notify('현재 라스트의 정렬에 맞춰 좌표를 불러왔습니다.');
      }else{
        const doc=pointDocument(last,matrix,hash);
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
        link.download='shoeloft-points.json'; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),3000);
      }
    }catch(e){notify(e instanceof Error?e.message:'좌표 처리 실패','error')}
  }
  return <section className="inspector-section point-panel">
    <h2>라스트 좌표 · {points.length}개<button className="text-button" onClick={close}>종료</button></h2>
    <p>표면을 클릭해 기준점을 저장하세요. 좌표는 현재 설계 위치 기준입니다.</p>
    <select aria-label="라스트 좌우발" value={last.side??'unknown'} onChange={e=>update({side:e.target.value as LastLayer['side']})}>
      <option value="unknown">좌우 미지정</option><option value="right">오른발</option><option value="left">왼발</option>
    </select>
    <div className="point-files">
      <button className="button button-outline" disabled={matrix.length!==16} onClick={()=>input.current?.click()}>가져오기</button>
      <input hidden ref={input} type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)void exchange(f);e.target.value=''}}/>
      <button className="button button-primary" disabled={!points.length||matrix.length!==16} onClick={()=>void exchange()}>JSON 저장</button>
    </div>
    <button className="button button-outline" disabled={!points.length||matrix.length!==16} onClick={exportCsv}>CSV 저장 · XYZ (mm)</button>
    <div className="point-list">{matrix.length===16 && [...points].reverse().map(p=><div key={p.id}>
      <div className="point-name"><b>{p.id}</b><input key={p.name} aria-label={p.id+' 이름'} defaultValue={p.name} maxLength={48}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
        onBlur={e=>{const name=e.target.value.trim()||p.name;e.target.value=name;if(name!==p.name)update({points:points.map(q=>q.id===p.id?{...q,name}:q)})}}/>
      <button aria-label={p.id+' 삭제'} onClick={()=>update({points:points.filter(q=>q.id!==p.id)})}>×</button></div>
      <div className="point-xyz">{transformPoint(p.source,matrix).map((n,i)=><span key={i}>{'XYZ'[i]} {n.toFixed(2)}</span>)}</div>
    </div>)}</div>
  </section>
}
