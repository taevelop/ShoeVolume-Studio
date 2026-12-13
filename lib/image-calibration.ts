export type Point2 = [number, number];

// Points are fractions of the displayed bitmap, excluding surrounding margins.
export type MeasureMode = 'horizontal' | 'vertical' | 'free';
export function calibration(points: Point2[], aspect: number, distance: number, mode: MeasureMode = 'free') {
  if (points.length !== 2 || !Number.isFinite(aspect) || aspect <= 0) return null;
  const [[x,y],[u,v]] = points;
  const fraction = Math.hypot(mode === 'vertical' ? 0 : x-u, mode === 'horizontal' ? 0 : (y-v)/aspect);
  if (!(fraction > 0)) return null;
  const width = distance/fraction;
  const height = width/aspect;
  return {fraction, width, height, valid: width >= 0.01 && width <= 10000 && height >= 0.01 && height <= 10000};
}

export function imageSize(aspect: number, frameWidth: number, frameHeight: number, widthMm?: number) {
  const width = widthMm ?? Math.min(frameWidth, frameHeight * aspect);
  return [width, width/aspect] as const;
}

export function nudge(p: Point2, dx: number, dy: number, w: number, h: number): Point2 {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return [clamp(p[0]+dx/w), clamp(p[1]+dy/h)];
}

// Find the largest connected silhouette against a consistent border.
// Work in bitmap coordinates; use the outer pixel edges for span measurements.
export function detectSpan(data: Uint8ClampedArray, w: number, h: number, vertical: boolean): Point2[] | null {
  if (w < 4 || h < 4 || data.length !== w*h*4) return null;
  const border: number[] = [];
  for (let x=0;x<w;x++) border.push(x,x+w*(h-1));
  for (let y=1;y<h-1;y++) border.push(y*w,y*w+w-1);
  const bg = [0,1,2,3].map(c => border.map(i=>data[i*4+c]).sort((a,b)=>a-b)[Math.floor(border.length/2)]);
  const contrast = (i:number) => {
    const k=i*4, alpha=data[k+3];
    if (bg[3]<32) return alpha;
    return Math.max(Math.abs(bg[3]-alpha), Math.abs(data[k]-bg[0]), Math.abs(data[k+1]-bg[1]), Math.abs(data[k+2]-bg[2]));
  };
  const noise = border.map(contrast).sort((a,b)=>a-b)[Math.floor(border.length*0.8)];
  if (noise>42) return null;
  const threshold = bg[3]<32 ? 100 : Math.max(23,noise+14);
  const mask = new Uint8Array(w*h), queue = new Int32Array(w*h);
  for(let i=0;i<mask.length;i++) if(contrast(i)>threshold) mask[i]=1;
  let best=0, second=0, answer: Point2[] | null=null;
  for(let i=0;i<mask.length;i++){
    if(!mask[i]) continue;
    let tail=1, min=Infinity, max=-1, low=0, high=0;
    queue[0]=i; mask[i]=0;
    for(let head=0;head<tail;head++){
      const index=queue[head], x=index%w, y=Math.floor(index/w);
      const along=vertical?y:x, across=vertical?x:y;
      if(along<min){ min=along; low=across; }
      if(along>max){ max=along; high=across; }
      for(let row=Math.max(y-1,0);row<=Math.min(h-1,y+1);row++){
        for(let j=row*w+Math.max(0,x-1);j<=row*w+Math.min(w-1,x+1);j++){
          if(mask[j]){ mask[j]=0; queue[tail++]=j; }
        }
      }
    }
    if(tail<=best){ second=Math.max(second,tail); continue; }
    second=best; best=tail;
    const span=vertical?h:w;
    answer = min===0 || max===span-1 || max-min<0.08*span ? null :
      vertical ? [[(low+0.5)/w,min/h],[(high+0.5)/w,(max+1)/h]] :
      [[min/w,(low+0.5)/h],[(max+1)/w,(high+0.5)/h]];
  }
  return best<Math.max(12,w*h*0.0003) || second>best*0.65 ? null : answer;
}
