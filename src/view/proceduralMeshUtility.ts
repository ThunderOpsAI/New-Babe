import * as THREE from 'three';

export interface Vec2Tuple {
  x: number;
  y: number;
}

/**
 * Shared procedural mesh builder ported from BankShot's ProceduralMeshUtility.cs
 * with right-handed CCW winding for Three.js / WebGL.
 */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  private pushVertex(x: number, y: number, z: number, u: number, v: number): number {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.uvs.push(u, v);
    return idx;
  }

  addQuad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
  ): void {
    const start = this.pushVertex(a.x, a.y, a.z, 0, 0);
    this.pushVertex(b.x, b.y, b.z, 1, 0);
    this.pushVertex(c.x, c.y, c.z, 1, 1);
    this.pushVertex(d.x, d.y, d.z, 0, 1);

    this.indices.push(start, start + 1, start + 2);
    this.indices.push(start, start + 2, start + 3);
  }

  addTriangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const start = this.pushVertex(a.x, a.y, a.z, 0, 0);
    this.pushVertex(b.x, b.y, b.z, 1, 0);
    this.pushVertex(c.x, c.y, c.z, 0.5, 1);

    this.indices.push(start, start + 1, start + 2);
  }

  addBox(center: THREE.Vector3, size: THREE.Vector3): void {
    const hx = size.x * 0.5;
    const hy = size.y * 0.5;
    const hz = size.z * 0.5;

    const p000 = new THREE.Vector3(center.x - hx, center.y - hy, center.z - hz);
    const p100 = new THREE.Vector3(center.x + hx, center.y - hy, center.z - hz);
    const p110 = new THREE.Vector3(center.x + hx, center.y + hy, center.z - hz);
    const p010 = new THREE.Vector3(center.x - hx, center.y + hy, center.z - hz);
    const p001 = new THREE.Vector3(center.x - hx, center.y - hy, center.z + hz);
    const p101 = new THREE.Vector3(center.x + hx, center.y - hy, center.z + hz);
    const p111 = new THREE.Vector3(center.x + hx, center.y + hy, center.z + hz);
    const p011 = new THREE.Vector3(center.x - hx, center.y + hy, center.z + hz);

    // Front (-Z)
    this.addQuad(p000, p010, p110, p100);
    // Back (+Z)
    this.addQuad(p101, p111, p011, p001);
    // Top (+Y)
    this.addQuad(p010, p011, p111, p110);
    // Bottom (-Y)
    this.addQuad(p001, p000, p100, p101);
    // Left (-X)
    this.addQuad(p001, p011, p010, p000);
    // Right (+X)
    this.addQuad(p100, p110, p111, p101);
  }

  addCylinder(
    center: THREE.Vector3,
    radius: number,
    height: number,
    segments = 12,
  ): void {
    const segs = Math.max(3, segments);
    const halfH = height * 0.5;
    const step = (Math.PI * 2) / segs;

    const bottom: THREE.Vector3[] = [];
    const top: THREE.Vector3[] = [];

    for (let i = 0; i < segs; i++) {
      const a = i * step;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      bottom.push(new THREE.Vector3(center.x + x, center.y - halfH, center.z + z));
      top.push(new THREE.Vector3(center.x + x, center.y + halfH, center.z + z));
    }

    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      this.addQuad(bottom[i], top[i], top[next], bottom[next]);
    }

    for (let i = 1; i < segs - 1; i++) {
      this.addTriangle(top[0], top[i + 1], top[i]);
      this.addTriangle(bottom[0], bottom[i], bottom[i + 1]);
    }
  }

  addPrism(
    polygonXZ: readonly Vec2Tuple[],
    bottomY: number,
    topY: number,
    scaleTop = 1,
    offset = new THREE.Vector3(),
  ): void {
    const count = polygonXZ.length;
    if (count < 3) return;

    // Normalize polygon order to positive signed area in (x, z) so normals always point outward.
    let signedArea2 = 0;
    for (let i = 0; i < count; i++) {
      const p0 = polygonXZ[i];
      const p1 = polygonXZ[(i + 1) % count];
      signedArea2 += p0.x * p1.y - p1.x * p0.y;
    }

    const ordered =
      signedArea2 >= 0 ? polygonXZ : [...polygonXZ].reverse();

    const bottom: THREE.Vector3[] = [];
    const top: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      bottom.push(
        new THREE.Vector3(
          offset.x + ordered[i].x,
          offset.y + bottomY,
          offset.z + ordered[i].y,
        ),
      );
      top.push(
        new THREE.Vector3(
          offset.x + ordered[i].x * scaleTop,
          offset.y + topY,
          offset.z + ordered[i].y * scaleTop,
        ),
      );
    }

    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      this.addQuad(bottom[i], top[i], top[next], bottom[next]);
    }

    for (let i = 1; i < count - 1; i++) {
      this.addTriangle(top[0], top[i + 1], top[i]);
      this.addTriangle(bottom[0], bottom[i], bottom[i + 1]);
    }
  }

  toBufferGeometry(name: string): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.name = name;
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.positions, 3),
    );
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

export function createRegularPolygon(
  sides: number,
  radius: number,
  angleOffsetRad = 0,
): Vec2Tuple[] {
  const pts: Vec2Tuple[] = [];
  const step = (Math.PI * 2) / sides;
  for (let i = 0; i < sides; i++) {
    const a = angleOffsetRad + i * step;
    pts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
  }
  return pts;
}
