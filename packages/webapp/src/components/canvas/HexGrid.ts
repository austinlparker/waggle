/** Hex grid math using axial coordinates */

export const HEX_SIZE = 70;
const SQRT3 = Math.sqrt(3);

/** Convert axial hex coordinates to pixel position */
export function hexToPixel(q: number, r: number, size: number = HEX_SIZE): { x: number; y: number } {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * (3 / 2) * r,
  };
}

/** Generate vertices for a flat-top hexagon centered at origin */
export function hexVertices(size: number = HEX_SIZE): number[] {
  const verts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6; // flat-top orientation
    verts.push(Math.cos(angle) * size * 0.9);
    verts.push(Math.sin(angle) * size * 0.9);
  }
  return verts;
}

/** Spiral layout: generate axial coords for N cells expanding outward from (0,0) */
export function spiralLayout(count: number): Array<{ q: number; r: number }> {
  if (count === 0) return [];
  const coords: Array<{ q: number; r: number }> = [{ q: 0, r: 0 }];
  if (count === 1) return coords;

  // Direction vectors for hex neighbors
  const directions = [
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 },
  ];

  let ring = 1;
  while (coords.length < count) {
    // Start at the "top-right" of the ring
    let q = ring;
    let r = 0;
    for (let side = 0; side < 6 && coords.length < count; side++) {
      const steps = side === 0 ? ring - 1 : ring;
      for (let step = 0; step < steps && coords.length < count; step++) {
        coords.push({ q, r });
        q += directions[(side + 2) % 6].q;
        r += directions[(side + 2) % 6].r;
      }
      if (side === 0 && coords.length < count) {
        coords.push({ q, r });
        q += directions[2].q;
        r += directions[2].r;
      }
    }
    ring++;
  }
  return coords.slice(0, count);
}
