// Custom GLSL ES 3.00 shaders for raw WebGL2 anime cel-shading,
// inverted-hull ink outlines, Blood Moon sky dome, textured ground with
// crater/scorch decals, additive slash ribbons, and instanced particles.

export function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) throw new Error('Failed to create shader objects');

  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(vs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error(`Vertex shader compile error: ${info}`);
  }

  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error(`Fragment shader compile error: ${info}`);
  }

  const prog = gl.createProgram();
  if (!prog) throw new Error('Failed to create WebGL2 program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Shader link error: ${info}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

// 1. Anime 3-Band Cel Shader with Rim Light, Specular Highlight, Hit Flash & Volumetric Fog
export const CEL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uModel;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  gl_Position = uViewProj * wp;
}
`;

export const CEL_FS = `#version 300 es
precision mediump float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;

uniform vec4 uColor;
uniform vec3 uEmissive;
uniform vec3 uLightDir;
uniform vec3 uKeyColor;
uniform vec3 uShadowColor;
uniform vec3 uRimColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCameraPos;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform sampler2D uTex;
uniform float uUseTex;
uniform vec2 uUvScale;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightDir);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 H = normalize(L + V);

  vec3 texCol = mix(vec3(1.0), texture(uTex, vUv * uUvScale).rgb, uUseTex);
  vec3 base = uColor.rgb * texCol;

  float ndl = dot(N, L) * 0.5 + 0.5;
  // Crisp anime 3-band toon step with subtle anti-aliased transition
  float band = smoothstep(0.32, 0.36, ndl) * 0.52 + smoothstep(0.68, 0.72, ndl) * 0.48;
  vec3 lit = mix(base * uShadowColor, base * uKeyColor, band);

  // Sharp anime specular hair/blade glint
  float spec = smoothstep(0.84, 0.87, max(dot(N, H), 0.0));
  lit += vec3(1.0, 0.94, 0.92) * spec * 0.34;

  // Crimson Blood Moon silhouette rim light
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  lit += uRimColor * smoothstep(0.38, 0.52, rim) * (0.48 + 0.38 * max(dot(N, L), 0.0));

  lit += uEmissive;
  lit = mix(lit, uFlashColor, clamp(uFlash, 0.0, 1.0));

  float dist = length(vWorldPos - uCameraPos);
  float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.65));
  vec3 finalCol = mix(lit, uFogColor, clamp(fog, 0.0, 0.94));
  fragColor = vec4(finalCol, uColor.a);
}
`;

// 2. Inverted-Hull Ink Outline Shader (culls front faces, pushes back faces along normal)
export const OUTLINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uOutlineWidth;
uniform vec3 uCameraPos;

out float vDist;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float dist = length(wp.xyz - uCameraPos);
  vDist = dist;
  vec3 wn = normalize(mat3(uModel) * aNormal);
  float scale = uOutlineWidth * clamp(dist * 0.075, 0.65, 2.1);
  wp.xyz += wn * scale;
  gl_Position = uViewProj * wp;
}
`;

export const OUTLINE_FS = `#version 300 es
precision mediump float;
in float vDist;
uniform vec3 uOutlineColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
out vec4 fragColor;

void main() {
  float fog = 1.0 - exp(-pow(vDist * uFogDensity, 1.65));
  vec3 col = mix(uOutlineColor, uFogColor, clamp(fog, 0.0, 0.92));
  fragColor = vec4(col, 1.0);
}
`;

// 3. Textured Arena Ground with Moonlit Reflection + Scorch/Crater Decals
export const GROUND_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uViewProj;
out vec3 vWorldPos;
out vec2 vUv;

void main() {
  vWorldPos = aPos;
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const GROUND_FS = `#version 300 es
precision mediump float;
in vec3 vWorldPos;
in vec2 vUv;

uniform sampler2D uTex;
uniform vec3 uTint;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCameraPos;
uniform vec3 uLightDir;
uniform float uTime;
uniform float uArenaRadius;
uniform vec4 uDecals[12]; // xy = pos.xz, z = radius, w = strength (0..1)
uniform float uArenaStyle; // 0 = torii, 1 = castle, 2 = shrine

out vec4 fragColor;

void main() {
  float r = length(vWorldPos.xz);
  vec2 tiledUv = vWorldPos.xz * 0.22;
  vec3 tex = texture(uTex, tiledUv).rgb;
  vec3 col = tex * uTint;

  // Stylized courtyard stone ring & sacred glyph markings
  float ringOuter = smoothstep(0.32, 0.12, abs(r - (uArenaRadius - 0.6)));
  float ringInner = smoothstep(0.18, 0.05, abs(r - 7.5));
  float ringMid = smoothstep(0.16, 0.04, abs(r - 14.5));
  float ang = atan(vWorldPos.z, vWorldPos.x);
  float spokes = smoothstep(0.06, 0.015, abs(sin(ang * 4.0))) * step(7.5, r) * step(r, 14.5);

  vec3 markCol = uAccentColor;
  if (uArenaStyle > 1.5) {
    float pulse = 0.72 + 0.28 * sin(uTime * 2.5 - r * 0.5);
    col += markCol * (ringOuter * 0.8 + ringInner * 0.55 + ringMid * 0.45 + spokes * 0.35) * pulse;
  } else {
    col = mix(col, markCol * 0.75, ringOuter * 0.75 + ringInner * 0.3 + ringMid * 0.25);
  }

  // Wet moonlit specular sheen
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);
  float sheen = pow(max(H.y, 0.0), 22.0) * (tex.r * 0.6 + 0.25);
  col += uAccentColor * sheen * 0.28;

  // Procedural scorch & crater decals
  for (int i = 0; i < 12; i++) {
    vec4 d = uDecals[i];
    if (d.w > 0.01) {
      float dr = length(vWorldPos.xz - d.xy) / max(d.z, 0.1);
      if (dr < 1.35) {
        float crater = smoothstep(1.0, 0.18, dr) * d.w;
        float rimGlow = smoothstep(0.26, 0.0, abs(dr - 0.82)) * d.w;
        float crack = smoothstep(0.08, 0.0, abs(sin(atan(vWorldPos.z - d.y, vWorldPos.x - d.x) * 7.0))) * smoothstep(1.2, 0.2, dr) * d.w;
        col = mix(col, vec3(0.04, 0.02, 0.05), crater * 0.82 + crack * 0.45);
        col += vec3(1.0, 0.38, 0.14) * rimGlow * 0.65;
      }
    }
  }

  // Subtle fade outside arena rim into moody distance ground
  float outside = smoothstep(uArenaRadius, uArenaRadius + 14.0, r);
  col = mix(col, uFogColor * 0.65, outside * 0.8);

  float dist = length(vWorldPos - uCameraPos);
  float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.55));
  fragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 0.96)), 1.0);
}
`;

// 4. Procedural Anime Sky Dome + Giant Blood Moon + Drifting Clouds
export const SKY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

export const SKY_FS = `#version 300 es
precision mediump float;
in vec2 vNdc;

uniform mat4 uInvViewRot;
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uMoonColor;
uniform vec3 uMoonDir;
uniform float uTime;
uniform float uAspect;
uniform float uTanHalfFov;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec3 viewRay = normalize(vec3(vNdc.x * uAspect * uTanHalfFov, vNdc.y * uTanHalfFov, -1.0));
  vec3 dir = normalize((uInvViewRot * vec4(viewRay, 0.0)).xyz);
  float elev = clamp(dir.y, -0.2, 1.0);

  vec3 col = mix(uHorizonColor, uZenithColor, smoothstep(-0.02, 0.62, elev));

  // Fine circular pinpoint twinkling stars
  if (elev > 0.06) {
    vec2 sp = vec2(atan(dir.x, dir.z) * 18.0, elev * 28.0);
    vec2 cell = floor(sp);
    vec2 f = fract(sp) - 0.5;
    float s = hash21(cell);
    if (s > 0.965) {
      vec2 jitter = (vec2(hash21(cell + 7.1), hash21(cell + 13.7)) - 0.5) * 0.55;
      float d = length(f - jitter);
      float dotMask = smoothstep(0.16, 0.03, d);
      float twinkle = 0.5 + 0.5 * sin(uTime * 3.2 + s * 80.0);
      col += vec3(1.0, 0.94, 0.98) * dotMask * twinkle * smoothstep(0.06, 0.28, elev);
    }
  }

  // Perfectly circular Blood Moon with anime halo & crater texture
  vec3 mDir = normalize(uMoonDir);
  float md = dot(dir, mDir);
  float halo = smoothstep(0.84, 0.992, md);
  col += uMoonColor * halo * 0.44;
  float outerRing = smoothstep(0.978, 0.981, md) * (1.0 - smoothstep(0.982, 0.985, md));
  col += uMoonColor * outerRing * 0.3;

  float disk = smoothstep(0.9862, 0.9876, md);
  if (disk > 0.01) {
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
    vec3 up = cross(mDir, right);
    vec2 mUv = vec2(dot(dir - mDir, right), dot(dir - mDir, up)) * 18.0;
    float crater = noise(mUv * 1.8) * 0.45 + noise(mUv * 4.2) * 0.25;
    vec3 moonCol = mix(uMoonColor * 0.78, vec3(1.0, 0.93, 0.84), clamp(0.68 - crater * 0.72, 0.0, 1.0));
    col = mix(col, moonCol, disk);
  }

  // Layered drifting anime clouds near horizon
  if (elev > -0.02 && elev < 0.46) {
    vec2 cp = dir.xz / (elev + 0.22);
    float cl = noise(cp * 0.75 + vec2(uTime * 0.025, 0.0)) * 0.65 + noise(cp * 1.8 - vec2(uTime * 0.018, 0.0)) * 0.35;
    float cMask = smoothstep(0.56, 0.66, cl) * smoothstep(-0.02, 0.08, elev) * (1.0 - smoothstep(0.28, 0.46, elev));
    col = mix(col, mix(uHorizonColor * 1.25, uMoonColor * 0.9, halo * 0.85), cMask * 0.55);
  }

  fragColor = vec4(col, 1.0);
}
`;

// 5. Additive Unlit VFX Shader (slash ribbons, shockwaves, dragon wave, wind blades, telegraph rings)
export const VFX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uModel;
out vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}
`;

export const VFX_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform vec4 uColor;
uniform vec3 uCoreColor;
uniform float uProgress; // 0..1 animation parameter
uniform float uMode; // 0 = ribbon slash, 1 = ring, 2 = solid glow, 3 = flame cone
uniform sampler2D uTex;
out vec4 fragColor;

void main() {
  float alpha = uColor.a;
  vec3 col = uColor.rgb;
  if (uMode < 0.5) {
    // Tapered glowing anime slash ribbon
    float trail = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.25, vUv.x);
    float edge = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float core = smoothstep(0.32, 0.5, vUv.y) * smoothstep(0.68, 0.5, vUv.y);
    float fade = 1.0 - uProgress;
    col = mix(col, uCoreColor, core * 0.88);
    alpha *= trail * edge * fade;
  } else if (uMode < 1.5) {
    // Shockwave / telegraph ground ring
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float band = smoothstep(0.14, 0.03, abs(d - (0.68 + uProgress * 0.2)));
    float inner = smoothstep(0.88, 0.2, d) * 0.18 * (1.0 - uProgress);
    alpha *= (band + inner) * (1.0 - uProgress * 0.7);
    col = mix(col, uCoreColor, band * 0.65);
  } else if (uMode < 2.5) {
    // Solid glowing energy / lightning / wind blade
    float noise = texture(uTex, vUv * 2.0 + vec2(uProgress * 3.0, 0.0)).r;
    col = mix(col, uCoreColor, 0.55 + 0.35 * noise);
    alpha *= (1.0 - uProgress * 0.5) * (0.7 + 0.3 * noise);
  } else {
    // Flame wave cone
    float n = texture(uTex, vec2(vUv.x * 2.2 - uProgress * 4.5, vUv.y * 1.4)).r;
    float tip = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.45, vUv.x);
    float side = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float mask = smoothstep(0.22, 0.78, n + side * 0.4);
    col = mix(col, uCoreColor, mask * 0.78);
    alpha *= tip * side * (0.55 + 0.45 * mask) * (1.0 - uProgress * 0.85);
  }
  if (alpha < 0.01) discard;
  fragColor = vec4(col * alpha, alpha);
}
`;

// 6. Zero-GC Point-Sprite / Billboard Particle Shader
export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in float aSize;

uniform mat4 uViewProj;
uniform float uPixelScale;

out vec4 vColor;

void main() {
  vColor = aColor;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float size = aSize * uPixelScale / max(clip.w, 0.8);
  gl_PointSize = clamp(size, 1.5, 48.0);
}
`;

export const PARTICLE_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  // Sharp glowing diamond/petal crispness
  float core = smoothstep(1.0, 0.18, d);
  fragColor = vec4(vColor.rgb * (0.7 + 0.6 * core), vColor.a * core);
}
`;

// 7. Soft Ground Contact Shadow Shader
export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
uniform mat4 uViewProj;
uniform vec3 uCenter;
uniform float uRadius;
out vec2 vUv;
void main() {
  vUv = aPos;
  vec3 wp = vec3(uCenter.x + aPos.x * uRadius, 0.025, uCenter.z + aPos.y * uRadius);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const SHADOW_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  float d = length(vUv);
  float a = smoothstep(1.0, 0.18, d) * uAlpha;
  if (a < 0.01) discard;
  fragColor = vec4(0.03, 0.01, 0.05, a);
}
`;
