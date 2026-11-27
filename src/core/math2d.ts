export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export const Vec2Zero: Vec2 = { x: 0, y: 0 };
export const Vec2Up: Vec2 = { x: 0, y: 1 };
export const Vec2Down: Vec2 = { x: 0, y: -1 };
export const Vec2Left: Vec2 = { x: -1, y: 0 };
export const Vec2Right: Vec2 = { x: 1, y: 0 };

export function vec2(x: number, y: number): Vec2 {
  return { x, y };
}

export function vecAdd(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function vecSub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function vecNeg(a: Vec2): Vec2 {
  return { x: -a.x, y: -a.y };
}

export function vecScale(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s };
}

export function vecSqrMagnitude(a: Vec2): number {
  return a.x * a.x + a.y * a.y;
}

export function vecMagnitude(a: Vec2): number {
  return Math.sqrt(a.x * a.x + a.y * a.y);
}

export function vecNormalized(a: Vec2): Vec2 {
  const m = vecMagnitude(a);
  return m > 1e-6 ? { x: a.x / m, y: a.y / m } : Vec2Zero;
}

export function vecDot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function vecCross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

export function vecDistance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function vecReflect(dir: Vec2, normal: Vec2): Vec2 {
  const n = vecNormalized(normal);
  const d = 2 * vecDot(dir, n);
  return { x: dir.x - d * n.x, y: dir.y - d * n.y };
}

export function vecRotate(v: Vec2, radians: number): Vec2 {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export interface RaycastHit2D {
  t: number;
  hitPoint: Vec2;
  normal: Vec2;
}

export function raycastSegment(
  rayOrigin: Vec2,
  rayDir: Vec2,
  segA: Vec2,
  segB: Vec2,
): RaycastHit2D | null {
  const v1 = vecSub(rayOrigin, segA);
  const v2 = vecSub(segB, segA);
  const v3: Vec2 = { x: -rayDir.y, y: rayDir.x };

  const dot = vecDot(v2, v3);
  if (Math.abs(dot) < 1e-6) return null;

  const t1 = vecCross(v2, v1) / dot;
  const t2 = vecDot(v1, v3) / dot;

  if (t1 >= 1e-4 && t2 >= 0 && t2 <= 1) {
    const hitPoint = vecAdd(rayOrigin, vecScale(rayDir, t1));
    const segDir = vecNormalized(v2);
    let normal: Vec2 = { x: -segDir.y, y: segDir.x };
    if (vecDot(normal, rayDir) > 0) {
      normal = vecNeg(normal);
    }
    return { t: t1, hitPoint, normal };
  }

  return null;
}

export function raycastCircle(
  rayOrigin: Vec2,
  rayDir: Vec2,
  center: Vec2,
  radius: number,
): RaycastHit2D | null {
  const m = vecSub(rayOrigin, center);
  const b = vecDot(m, rayDir);
  const c = vecDot(m, m) - radius * radius;

  if (c > 0 && b > 0) return null;

  const discr = b * b - c;
  if (discr < 0) return null;

  const sqrtDiscr = Math.sqrt(discr);
  let t = -b - sqrtDiscr;
  if (t < 1e-4) t = -b + sqrtDiscr;
  if (t < 1e-4) return null;

  const hitPoint = vecAdd(rayOrigin, vecScale(rayDir, t));
  const normal = vecNormalized(vecSub(hitPoint, center));
  return { t, hitPoint, normal };
}

export function distancePointToSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): { distance: number; closest: Vec2 } {
  const ab = vecSub(b, a);
  const lenSq = vecSqrMagnitude(ab);
  if (lenSq < 1e-6) {
    return { distance: vecDistance(p, a), closest: a };
  }

  const rawU = vecDot(vecSub(p, a), ab) / lenSq;
  const u = Math.max(0, Math.min(1, rawU));
  const closest = vecAdd(a, vecScale(ab, u));
  return { distance: vecDistance(p, closest), closest };
}
