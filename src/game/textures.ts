// Procedural offscreen canvas textures uploaded to WebGL2 (zero external assets).

export interface ProceduralTextures {
  toriiStone: WebGLTexture;
  castleWood: WebGLTexture;
  shrineJade: WebGLTexture;
  noise: WebGLTexture;
  armorWeave: WebGLTexture;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function uploadTex(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildProceduralTextures(gl: WebGL2RenderingContext): ProceduralTextures {
  // 1. Torii Courtyard flagstone with mortar cracks & subtle moss
  const [c1, ctx1] = makeCanvas(256);
  const r1 = seededRand(1337);
  ctx1.fillStyle = '#312b3d';
  ctx1.fillRect(0, 0, 256, 256);
  const rows = 4;
  for (let row = 0; row < rows; row++) {
    const h = 256 / rows;
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const y = row * h;
      const shade = 52 + Math.floor(r1() * 24);
      const bShade = shade + 18 + Math.floor(r1() * 14);
      ctx1.fillStyle = `rgb(${shade}, ${shade - 4}, ${bShade})`;
      ctx1.fillRect(x + 3, y + 3, 58, h - 6);
      // Bevel highlight
      ctx1.fillStyle = `rgba(210, 195, 225, ${0.08 + r1() * 0.08})`;
      ctx1.fillRect(x + 3, y + 3, 58, 4);
      ctx1.fillStyle = 'rgba(12, 8, 18, 0.35)';
      ctx1.fillRect(x + 3, y + h - 7, 58, 4);
      // Speckle grain
      for (let k = 0; k < 22; k++) {
        ctx1.fillStyle = r1() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
        ctx1.fillRect(x + 5 + r1() * 52, y + 5 + r1() * (h - 10), 2 + r1() * 3, 2);
      }
      // Faint cracks
      if (r1() > 0.45) {
        ctx1.strokeStyle = 'rgba(15, 10, 24, 0.45)';
        ctx1.lineWidth = 1.5;
        ctx1.beginPath();
        ctx1.moveTo(x + 12 + r1() * 36, y + 4);
        ctx1.lineTo(x + 18 + r1() * 26, y + h * 0.5);
        ctx1.lineTo(x + 10 + r1() * 40, y + h - 5);
        ctx1.stroke();
      }
    }
  }
  // Subtle crimson fallen petals baked sparsely into crevices
  for (let i = 0; i < 20; i++) {
    ctx1.fillStyle = 'rgba(220, 75, 98, 0.36)';
    ctx1.fillRect(r1() * 252, r1() * 252, 4, 3);
  }

  // 2. Burning Castle Roof dark slate tiles
  const [c2, ctx2] = makeCanvas(256);
  const r2 = seededRand(2049);
  ctx2.fillStyle = '#1f1820';
  ctx2.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const s = 38 + Math.floor(r2() * 22);
      ctx2.fillStyle = `rgb(${s + 14}, ${s}, ${s + 4})`;
      ctx2.fillRect(x + 1, y + 2, 30, 28);
      ctx2.fillStyle = 'rgba(255, 130, 70, 0.12)';
      ctx2.fillRect(x + 1, y + 2, 30, 3);
      ctx2.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx2.fillRect(x + 2, y + 26, 28, 4);
    }
  }
  for (let i = 0; i < 28; i++) {
    ctx2.fillStyle = 'rgba(255, 95, 36, 0.25)';
    ctx2.fillRect(r2() * 250, r2() * 250, 3 + r2() * 4, 2);
  }

  // 3. Floating Shrine jade-marble sacred tile
  const [c3, ctx3] = makeCanvas(256);
  const r3 = seededRand(4099);
  ctx3.fillStyle = '#172933';
  ctx3.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const s = 38 + Math.floor(r3() * 18);
      ctx3.fillStyle = `rgb(${s - 8}, ${s + 22}, ${s + 28})`;
      ctx3.fillRect(x + 3, y + 3, 58, 58);
      ctx3.strokeStyle = 'rgba(95, 240, 200, 0.25)';
      ctx3.lineWidth = 2;
      ctx3.strokeRect(x + 9, y + 9, 46, 46);
      ctx3.fillStyle = 'rgba(190, 255, 240, 0.12)';
      ctx3.fillRect(x + 3, y + 3, 58, 4);
    }
  }

  // 4. Stylized VFX flame/smoke noise texture
  const [c4, ctx4] = makeCanvas(128);
  const r4 = seededRand(9991);
  ctx4.fillStyle = '#000';
  ctx4.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i++) {
    const x = r4() * 128;
    const y = r4() * 128;
    const rad = 6 + r4() * 18;
    const g = ctx4.createRadialGradient(x, y, 0, x, y, rad);
    const v = 120 + Math.floor(r4() * 135);
    g.addColorStop(0, `rgba(${v},${v},${v},0.45)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx4.fillStyle = g;
    ctx4.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // 5. Subtle armor/fabric weave texture for cel characters
  const [c5, ctx5] = makeCanvas(128);
  ctx5.fillStyle = '#eae6ef';
  ctx5.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx5.fillStyle = y % 16 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.08)';
    ctx5.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 8) {
    ctx5.fillStyle = 'rgba(0,0,0,0.04)';
    ctx5.fillRect(x, 0, 2, 128);
  }

  return {
    toriiStone: uploadTex(gl, c1),
    castleWood: uploadTex(gl, c2),
    shrineJade: uploadTex(gl, c3),
    noise: uploadTex(gl, c4),
    armorWeave: uploadTex(gl, c5),
  };
}
