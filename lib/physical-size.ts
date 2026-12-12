export function planSize(dimensions: readonly number[], scale: number, length: number) {
  if (dimensions.length !== 3 || !dimensions.every(n => Number.isFinite(n) && n >= 0)
    || !dimensions[0] || !Number.isFinite(length) || length <= 0) return null;
  const ratio = length / dimensions[0];
  const nextScale = scale * ratio;
  const next = dimensions.map(n => n * ratio);
  if (!Number.isFinite(nextScale) || nextScale < 0.001 || nextScale > 1000
    || !next.every(Number.isFinite)) return null;
  return { nextScale, next, ratio };
}
