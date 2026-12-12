export type Point2 = [number, number];

// Points are fractions of the displayed bitmap, excluding surrounding margins.
export function calibration(points: Point2[], aspect: number, distance: number) {
  if (points.length !== 2 || !Number.isFinite(aspect) || aspect <= 0) return null;
  const [[x,y],[u,v]] = points;
  const fraction = Math.hypot(x-u, (y-v)/aspect);
  if (!(fraction > 0)) return null;
  const width = distance/fraction;
  const height = width/aspect;
  return {fraction, width, height, valid: width >= 0.01 && width <= 10000 && height >= 0.01 && height <= 10000};
}

export function imageSize(aspect: number, frameWidth: number, frameHeight: number, widthMm?: number) {
  const width = widthMm ?? Math.min(frameWidth, frameHeight * aspect);
  return [width, width/aspect] as const;
}
