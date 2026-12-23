// Procedural sculpted WebGL2 mesh library with smooth vertex normals
// so inverted-hull ink outlines stay seamless and anime-crisp.

export interface MeshBuffer {
  vao: WebGLVertexArrayObject;
  count: number;
  vbo: WebGLBuffer;
}

export interface MeshSet {
  box: MeshBuffer;
  taperBox: MeshBuffer;
  cylinder: MeshBuffer;
  cone: MeshBuffer;
  sphere: MeshBuffer;
  katanaBlade: MeshBuffer;
  greatBlade: MeshBuffer;
  horn: MeshBuffer;
  wing: MeshBuffer;
  toriiTop: MeshBuffer;
  groundQuad: MeshBuffer;
  skyQuad: MeshBuffer;
  shadowQuad: MeshBuffer;
  slashArc: MeshBuffer;
  vfxQuad: MeshBuffer;
  flameCone: MeshBuffer;
  crescentBlade: MeshBuffer;
  rock: MeshBuffer;
}

interface RawVerts {
  data: number[]; // interleaved: px, py, pz, nx, ny, nz, u, v
}

function pushTri(
  out: RawVerts,
  ax: number, ay: number, az: number, au: number, av: number,
  bx: number, by: number, bz: number, bu: number, bv: number,
  cx: number, cy: number, cz: number, cu: number, cv: number,
  anx?: number, any?: number, anz?: number,
  bnx?: number, bny?: number, bnz?: number,
  cnx?: number, cny?: number, cnz?: number,
) {
  let fnx = 0, fny = 1, fnz = 0;
  if (anx === undefined) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    fnx = uy * vz - uz * vy;
    fny = uz * vx - ux * vz;
    fnz = ux * vy - uy * vx;
    const l = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= l; fny /= l; fnz /= l;
  }
  out.data.push(
    ax, ay, az, anx ?? fnx, any ?? fny, anz ?? fnz, au, av,
    bx, by, bz, bnx ?? fnx, bny ?? fny, bnz ?? fnz, bu, bv,
    cx, cy, cz, cnx ?? fnx, cny ?? fny, cnz ?? fnz, cu, cv,
  );
}

// Compute smooth normals by averaging positions shared by identical coords (rounded)
// so inverted-hull extrusion never splits open at box/armor edges.
function smoothNormals(data: number[]): Float32Array {
  const arr = new Float32Array(data);
  const acc = new Map<string, [number, number, number]>();
  for (let i = 0; i < arr.length; i += 8) {
    const key = `${Math.round(arr[i] * 200)},${Math.round(arr[i + 1] * 200)},${Math.round(arr[i + 2] * 200)}`;
    const cur = acc.get(key);
    if (cur) {
      cur[0] += arr[i + 3];
      cur[1] += arr[i + 4];
      cur[2] += arr[i + 5];
    } else {
      acc.set(key, [arr[i + 3], arr[i + 4], arr[i + 5]]);
    }
  }
  for (let i = 0; i < arr.length; i += 8) {
    const key = `${Math.round(arr[i] * 200)},${Math.round(arr[i + 1] * 200)},${Math.round(arr[i + 2] * 200)}`;
    const cur = acc.get(key)!;
    const l = Math.hypot(cur[0], cur[1], cur[2]) || 1;
    arr[i + 3] = cur[0] / l;
    arr[i + 4] = cur[1] / l;
    arr[i + 5] = cur[2] / l;
  }
  return arr;
}

function uploadMesh(gl: WebGL2RenderingContext, raw: RawVerts, smooth = true): MeshBuffer {
  const arr = smooth ? smoothNormals(raw.data) : new Float32Array(raw.data);
  const vao = gl.createVertexArray()!;
  const vbo = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
  gl.bindVertexArray(null);
  return { vao, count: arr.length / 8, vbo };
}

function makeSimple2D(gl: WebGL2RenderingContext, coords: number[]): MeshBuffer {
  const arr = new Float32Array(coords);
  const vao = gl.createVertexArray()!;
  const vbo = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindVertexArray(null);
  return { vao, count: arr.length / 2, vbo };
}

function makeVfxMesh(gl: WebGL2RenderingContext, data: number[]): MeshBuffer {
  const arr = new Float32Array(data);
  const vao = gl.createVertexArray()!;
  const vbo = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  gl.bindVertexArray(null);
  return { vao, count: arr.length / 5, vbo };
}

function buildBox(topScaleX = 1, topScaleZ = 1, bevel = 0.08): RawVerts {
  const out: RawVerts = { data: [] };
  const bx = 0.5, bz = 0.5;
  const tx = 0.5 * topScaleX, tz = 0.5 * topScaleZ;
  const y0 = -0.5, y1 = 0.5;

  const p = [
    [-bx, y0, bz], [bx, y0, bz], [tx, y1, tz], [-tx, y1, tz], // front 0..3
    [bx, y0, -bz], [-bx, y0, -bz], [-tx, y1, -tz], [tx, y1, -tz], // back 4..7
  ];
  // Slight facet shift for crisp sculpted silhouette
  if (bevel > 0) {
    p[2][0] *= 1 - bevel * 0.15;
    p[3][0] *= 1 - bevel * 0.15;
  }
  const quad = (a: number, b: number, c: number, d: number) => {
    const A = p[a], B = p[b], C = p[c], D = p[d];
    pushTri(out, A[0], A[1], A[2], 0, 0, B[0], B[1], B[2], 1, 0, C[0], C[1], C[2], 1, 1);
    pushTri(out, A[0], A[1], A[2], 0, 0, C[0], C[1], C[2], 1, 1, D[0], D[1], D[2], 0, 1);
  };
  quad(0, 1, 2, 3); // front
  quad(4, 5, 6, 7); // back
  quad(5, 0, 3, 6); // left
  quad(1, 4, 7, 2); // right
  quad(3, 2, 7, 6); // top
  quad(5, 4, 1, 0); // bottom
  return out;
}

function buildCylinder(segs = 10, topR = 0.5, botR = 0.5): RawVerts {
  const out: RawVerts = { data: [] };
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const u0 = i / segs, u1 = (i + 1) / segs;

    pushTri(out, c0 * botR, -0.5, s0 * botR, u0, 0, c1 * topR, 0.5, s1 * topR, u1, 1, c1 * botR, -0.5, s1 * botR, u1, 0);
    pushTri(out, c0 * botR, -0.5, s0 * botR, u0, 0, c0 * topR, 0.5, s0 * topR, u0, 1, c1 * topR, 0.5, s1 * topR, u1, 1);
    // Caps
    pushTri(out, 0, 0.5, 0, 0.5, 0.5, c1 * topR, 0.5, s1 * topR, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5, c0 * topR, 0.5, s0 * topR, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5);
    pushTri(out, 0, -0.5, 0, 0.5, 0.5, c0 * botR, -0.5, s0 * botR, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, c1 * botR, -0.5, s1 * botR, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5);
  }
  return out;
}

function buildSphere(latSegs = 7, lonSegs = 10): RawVerts {
  const out: RawVerts = { data: [] };
  for (let lat = 0; lat < latSegs; lat++) {
    const t0 = (lat / latSegs) * Math.PI;
    const t1 = ((lat + 1) / latSegs) * Math.PI;
    for (let lon = 0; lon < lonSegs; lon++) {
      const p0 = (lon / lonSegs) * Math.PI * 2;
      const p1 = ((lon + 1) / lonSegs) * Math.PI * 2;
      const pt = (t: number, p: number) => [
        Math.sin(t) * Math.cos(p) * 0.5,
        Math.cos(t) * 0.5,
        Math.sin(t) * Math.sin(p) * 0.5,
      ];
      const a = pt(t0, p0), b = pt(t1, p0), c = pt(t1, p1), d = pt(t0, p1);
      // Outward-facing CCW winding
      pushTri(out, a[0], a[1], a[2], lon / lonSegs, lat / latSegs, c[0], c[1], c[2], (lon + 1) / lonSegs, (lat + 1) / latSegs, b[0], b[1], b[2], lon / lonSegs, (lat + 1) / latSegs);
      pushTri(out, a[0], a[1], a[2], lon / lonSegs, lat / latSegs, d[0], d[1], d[2], (lon + 1) / lonSegs, lat / latSegs, c[0], c[1], c[2], (lon + 1) / lonSegs, (lat + 1) / latSegs);
    }
  }
  return out;
}

// Sculpted curved katana blade along +Y axis with subtle sori curve and kissaki tip
function buildKatanaBlade(widthScale = 1.0, curve = 0.08): RawVerts {
  const out: RawVerts = { data: [] };
  const segs = 7;
  const ring = (t: number) => {
    const y = t;
    const zCurve = Math.sin(t * Math.PI * 0.85) * curve * t;
    const w = (t > 0.84 ? (1 - t) / 0.16 : 1.0) * 0.055 * widthScale;
    const th = (1 - t * 0.45) * 0.018 * widthScale;
    return [
      [0, y, zCurve + w], // sharp edge
      [th, y, zCurve - w * 0.45], // right ridge
      [0, y, zCurve - w], // spine
      [-th, y, zCurve - w * 0.45], // left ridge
    ];
  };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const r0 = ring(t0), r1 = ring(t1);
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      const a = r0[k], b = r0[n], c = r1[n], d = r1[k];
      pushTri(out, a[0], a[1], a[2], k / 4, t0, b[0], b[1], b[2], (k + 1) / 4, t0, c[0], c[1], c[2], (k + 1) / 4, t1);
      pushTri(out, a[0], a[1], a[2], k / 4, t0, c[0], c[1], c[2], (k + 1) / 4, t1, d[0], d[1], d[2], k / 4, t1);
    }
  }
  return out;
}

// Curved horn / kabuto crescent / spiky hair tuft
function buildHorn(): RawVerts {
  const out: RawVerts = { data: [] };
  const segs = 6;
  const sides = 5;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const r0 = (1 - t0) * 0.22 + 0.01;
    const r1 = (1 - t1) * 0.22 + 0.01;
    const z0 = t0 * t0 * 0.55;
    const z1 = t1 * t1 * 0.55;
    const y0 = t0;
    const y1 = t1;
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const ax = Math.cos(a0) * r0, az = Math.sin(a0) * r0 + z0;
      const bx = Math.cos(a1) * r0, bz = Math.sin(a1) * r0 + z0;
      const cx = Math.cos(a1) * r1, cz = Math.sin(a1) * r1 + z1;
      const dx = Math.cos(a0) * r1, dz = Math.sin(a0) * r1 + z1;
      pushTri(out, ax, y0, az, 0, t0, cx, y1, cz, 1, t1, bx, y0, bz, 1, t0);
      pushTri(out, ax, y0, az, 0, t0, dx, y1, dz, 0, t1, cx, y1, cz, 1, t1);
    }
  }
  return out;
}

// Sculpted layered Tengu wing
function buildWing(): RawVerts {
  const out: RawVerts = { data: [] };
  const pts = [
    [0, 0, 0],
    [0.55, 0.35, -0.08],
    [1.15, 0.52, -0.22],
    [1.55, 0.05, -0.35],
    [1.25, -0.38, -0.22],
    [0.65, -0.45, -0.06],
    [0.15, -0.28, 0.04],
  ];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[0], b = pts[i], c = pts[i + 1];
    pushTri(out, a[0], a[1], a[2] + 0.04, 0, 0.5, b[0], b[1], b[2] + 0.02, 1, 1, c[0], c[1], c[2] + 0.02, 1, 0);
    pushTri(out, a[0], a[1], a[2] - 0.04, 0, 0.5, c[0], c[1], c[2] - 0.02, 1, 0, b[0], b[1], b[2] - 0.02, 1, 1);
  }
  return out;
}

// Curved Japanese Torii kasagi top crossbeam
function buildToriiTop(): RawVerts {
  const out: RawVerts = { data: [] };
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const x0 = (t0 - 0.5) * 2.0, x1 = (t1 - 0.5) * 2.0;
    const lift0 = Math.pow(Math.abs(x0), 2.1) * 0.24;
    const lift1 = Math.pow(Math.abs(x1), 2.1) * 0.24;
    const h = 0.22, d = 0.34;
    const dTop = 0.44;
    // Front
    pushTri(out, x0, lift0, d, t0, 0, x1, lift1, d, t1, 0, x1, lift1 + h, dTop, t1, 1);
    pushTri(out, x0, lift0, d, t0, 0, x1, lift1 + h, dTop, t1, 1, x0, lift0 + h, dTop, t0, 1);
    // Back
    pushTri(out, x1, lift1, -d, t1, 0, x0, lift0, -d, t0, 0, x0, lift0 + h, -dTop, t0, 1);
    pushTri(out, x1, lift1, -d, t1, 0, x0, lift0 + h, -dTop, t0, 1, x1, lift1 + h, -dTop, t1, 1);
    // Top
    pushTri(out, x0, lift0 + h, dTop, t0, 0, x1, lift1 + h, dTop, t1, 0, x1, lift1 + h, -dTop, t1, 1);
    pushTri(out, x0, lift0 + h, dTop, t0, 0, x1, lift1 + h, -dTop, t1, 1, x0, lift0 + h, -dTop, t0, 1);
    // Bottom
    pushTri(out, x0, lift0, -d, t0, 0, x1, lift1, -d, t1, 0, x1, lift1, d, t1, 1);
    pushTri(out, x0, lift0, -d, t0, 0, x1, lift1, d, t1, 1, x0, lift0, d, t0, 1);
  }
  return out;
}

// Jagged stylized rock outcrop / floating shrine island boulder
function buildRock(): RawVerts {
  const out: RawVerts = { data: [] };
  const s = buildSphere(4, 7);
  for (let i = 0; i < s.data.length; i += 8) {
    const x = s.data[i], y = s.data[i + 1], z = s.data[i + 2];
    const jitter = 0.8 + 0.35 * Math.sin(x * 9 + y * 5 + z * 7);
    out.data.push(x * jitter, y * (y < 0 ? 0.65 : 1.05) * jitter, z * jitter, s.data[i + 3], s.data[i + 4], s.data[i + 5], s.data[i + 6], s.data[i + 7]);
  }
  return out;
}

// Curved glowing anime slash ribbon arc
function buildSlashArc(): number[] {
  const data: number[] = [];
  const segs = 22;
  const rIn = 0.56, rOut = 1.08;
  const span = Math.PI * 1.15;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = -span * 0.5 + t0 * span;
    const a1 = -span * 0.5 + t1 * span;
    const w0 = Math.sin(t0 * Math.PI);
    const w1 = Math.sin(t1 * Math.PI);
    const ri0 = rOut - (rOut - rIn) * (0.25 + 0.75 * w0);
    const ri1 = rOut - (rOut - rIn) * (0.25 + 0.75 * w1);

    const ix0 = Math.sin(a0) * ri0, iz0 = Math.cos(a0) * ri0;
    const ox0 = Math.sin(a0) * rOut, oz0 = Math.cos(a0) * rOut;
    const ix1 = Math.sin(a1) * ri1, iz1 = Math.cos(a1) * ri1;
    const ox1 = Math.sin(a1) * rOut, oz1 = Math.cos(a1) * rOut;

    data.push(
      ix0, 0, iz0, t0, 0,
      ox0, 0, oz0, t0, 1,
      ox1, 0, oz1, t1, 1,
      ix0, 0, iz0, t0, 0,
      ox1, 0, oz1, t1, 1,
      ix1, 0, iz1, t1, 0,
    );
  }
  return data;
}

// Piercing Wind Crescent projectile mesh
function buildCrescentBlade(): number[] {
  const data: number[] = [];
  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = (t0 - 0.5) * Math.PI * 0.92;
    const a1 = (t1 - 0.5) * Math.PI * 0.92;
    const thick0 = Math.sin(t0 * Math.PI) * 0.32;
    const thick1 = Math.sin(t1 * Math.PI) * 0.32;
    const ix0 = Math.sin(a0) * 0.9, iz0 = Math.cos(a0) * 0.9 - thick0;
    const ox0 = Math.sin(a0) * 1.15, oz0 = Math.cos(a0) * 1.15 + thick0 * 0.5;
    const ix1 = Math.sin(a1) * 0.9, iz1 = Math.cos(a1) * 0.9 - thick1;
    const ox1 = Math.sin(a1) * 1.15, oz1 = Math.cos(a1) * 1.15 + thick1 * 0.5;
    data.push(
      ix0, 0, iz0, t0, 0,
      ox0, 0, oz0, t0, 1,
      ox1, 0, oz1, t1, 1,
      ix0, 0, iz0, t0, 0,
      ox1, 0, oz1, t1, 1,
      ix1, 0, iz1, t1, 0,
    );
  }
  return data;
}

// Massive Crimson Dragon Flame Cone along +Z
function buildFlameCone(): number[] {
  const data: number[] = [];
  const segs = 12;
  const rings = 5;
  for (let r = 0; r < rings; r++) {
    const u0 = r / rings, u1 = (r + 1) / rings;
    const z0 = u0 * 1.0, z1 = u1 * 1.0;
    const rad0 = 0.08 + u0 * 0.48;
    const rad1 = 0.08 + u1 * 0.48;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const v0 = i / segs, v1 = (i + 1) / segs;
      data.push(
        Math.cos(a0) * rad0, Math.sin(a0) * rad0, z0, u0, v0,
        Math.cos(a1) * rad0, Math.sin(a1) * rad0, z0, u0, v1,
        Math.cos(a1) * rad1, Math.sin(a1) * rad1, z1, u1, v1,
        Math.cos(a0) * rad0, Math.sin(a0) * rad0, z0, u0, v0,
        Math.cos(a1) * rad1, Math.sin(a1) * rad1, z1, u1, v1,
        Math.cos(a0) * rad1, Math.sin(a0) * rad1, z1, u1, v0,
      );
    }
  }
  return data;
}

export function buildMeshSet(gl: WebGL2RenderingContext): MeshSet {
  const groundRaw: RawVerts = { data: [] };
  const gs = 60;
  pushTri(groundRaw, -gs, 0, -gs, 0, 0, -gs, 0, gs, 0, 1, gs, 0, gs, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0);
  pushTri(groundRaw, -gs, 0, -gs, 0, 0, gs, 0, gs, 1, 1, gs, 0, -gs, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);

  return {
    box: uploadMesh(gl, buildBox(1, 1, 0.1)),
    taperBox: uploadMesh(gl, buildBox(0.72, 0.72, 0.15)),
    cylinder: uploadMesh(gl, buildCylinder(10, 0.5, 0.5)),
    cone: uploadMesh(gl, buildCylinder(8, 0.04, 0.52)),
    sphere: uploadMesh(gl, buildSphere(7, 10)),
    katanaBlade: uploadMesh(gl, buildKatanaBlade(1.0, 0.09), false),
    greatBlade: uploadMesh(gl, buildKatanaBlade(2.15, 0.12), false),
    horn: uploadMesh(gl, buildHorn()),
    wing: uploadMesh(gl, buildWing(), false),
    toriiTop: uploadMesh(gl, buildToriiTop()),
    rock: uploadMesh(gl, buildRock()),
    groundQuad: uploadMesh(gl, groundRaw, false),
    skyQuad: makeSimple2D(gl, [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
    shadowQuad: makeSimple2D(gl, [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
    slashArc: makeVfxMesh(gl, buildSlashArc()),
    vfxQuad: makeVfxMesh(gl, [-1, 0, -1, 0, 0, 1, 0, -1, 1, 0, 1, 0, 1, 1, 1, -1, 0, -1, 0, 0, 1, 0, 1, 1, 1, -1, 0, 1, 0, 1]),
    flameCone: makeVfxMesh(gl, buildFlameCone()),
    crescentBlade: makeVfxMesh(gl, buildCrescentBlade()),
  };
}
