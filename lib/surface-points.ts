import type { LastLayer, Vec3 } from './project';

export type Anchor = { source: Vec3; mesh: number; face: number; barycentric: Vec3 };
export type SurfacePoint = Anchor & { id:string; name:string };
export type Probe = {
  hover:(p:Vec3|null)=>void;
  save:(p:Anchor)=>void;
  matrix:(m:number[])=>void;
};
export function transformPoint(p:Vec3,m:number[]):Vec3 {
  return [0,1,2].map(i=>p[0]*m[i]+p[1]*m[i+4]+p[2]*m[i+8]+m[i+12]) as Vec3;
}
export function pointDocument(last: LastLayer,m:number[],fingerprint:string) {
  if(m.length!==16 || !m.every(Number.isFinite)) throw new Error('좌표 변환을 확인하세요.');
  return {
    schema:'shoeloft.surface-points',version:'0.1',
    model:{name:last.model?.name??'Demo Last',sha256:fingerprint,side:last.side??'unknown'},
    source:{unit:last.model?last.units:'mm',up:last.model?last.up:'z'},
    design:{unit:'mm',up:'z',handedness:'right',axes:['length','width','height'],origin:'studio-world'},
    source_to_design:{order:'column-major',vector:'column',values:m},
    points:(last.points??[]).map(p=>({...p,design_mm:transformPoint(p.source,m)}))
  };
}
export async function fingerprint(last:LastLayer){
  if(!last.model) return 'demo-last-v1';
  const data=last.model.dataUrl;
  const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),c=>c.charCodeAt(0));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
