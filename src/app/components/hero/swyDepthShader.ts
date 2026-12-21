/* ============================================================================
   SWY Parfums — Luxury 35mm Cinema Depth & Optical Fluid Transition Engine (v68.2)
   ----------------------------------------------------------------------------
   Pure native WebGL (zero dependencies):
     - Frame-rate independent smooth damping & camera breath
     - Authentic 35mm Cine Halation / Soft Highlight Bloom during optical transitions
     - Transition 1 (Underwater -> 50/50 Surface): Curved surface-tension refraction
       line + subtle wet dome-port prism + deep marine -> twilight air color breath
     - Transition 2 (50/50 Surface -> Wet Black Sand): Anamorphic horizontal bokeh
       rack-focus + film highlight bloom + darkroom obsidian exposure breath
       (zero muddy grey veil, zero double-bottle ghosting)
     - Transition 3 (Message Bottle -> Real SWY Flacon): Locked wet black sand +
       upward silver-halide darkroom developing sweep along the bottle axis +
       micro rack-focus lock onto crisp SWY flacon & matte wood cap
     - Final Exit (0.88 -> 1.00): Seamless obsidian vignette curtain dissolving
       directly into SWY CollectionGrid (#0A0E14)
   ========================================================================== */

export interface SwyDepthShaderHandle {
  renderFrame: (
    p: number,
    vel: number,
    timeSec: number,
    introT: number,
    curPx: number,
    curPy: number,
    isMob: boolean
  ) => { elev: number; ready: boolean; firstReady: boolean };
  destroy: () => void;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const norm = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1);
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uImg1;
  uniform sampler2D uDep1;
  uniform sampler2D uImg2;
  uniform sampler2D uDep2;
  uniform sampler2D uImg3;
  uniform sampler2D uDep3;
  uniform sampler2D uImg4;
  uniform sampler2D uDep4;

  uniform vec2  uRes;
  uniform vec2  uImgAspect;
  uniform float uP;
  uniform float uVel;
  uniform float uTime;
  uniform float uIntro;     // 0 -> 1 opening cinema settle
  uniform vec2  uPointer;
  uniform float uMobile;
  uniform float uWarmth;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  vec2 coverUv(vec2 uv, vec2 focal, float zoom, vec2 pan) {
    float screenAspect = uRes.x / max(uRes.y, 1.0);
    float imgAspect = uImgAspect.x;
    vec2 scale = vec2(1.0);
    if (screenAspect > imgAspect) {
      scale.y = imgAspect / screenAspect;
    } else {
      scale.x = screenAspect / imgAspect;
    }
    vec2 st = vec2(uv.x, 1.0 - uv.y);
    vec2 centered = (st - focal) * scale / zoom + focal + pan;
    return clamp(centered, 0.003, 0.997);
  }

  // Anamorphic 9-tap optical rack-focus + subtle highlight halation (cinema lens bloom)
  vec3 sampleCinemaOptical(sampler2D tex, vec2 uv, float blurRad, float chromaShift, float halation) {
    if (blurRad < 0.00035 && chromaShift < 0.00025) {
      return texture2D(tex, uv).rgb;
    }
    vec2 ca = vec2(chromaShift, chromaShift * 0.28);
    vec3 c0 = vec3(
      texture2D(tex, clamp(uv + ca, 0.002, 0.998)).r,
      texture2D(tex, uv).g,
      texture2D(tex, clamp(uv - ca, 0.002, 0.998)).b
    );
    if (blurRad < 0.00035) return c0;

    // Horizontally elongated anamorphic bokeh kernel
    vec2 h1 = vec2(blurRad * 1.65, 0.0);
    vec2 d1 = vec2(blurRad * 1.10, blurRad * 0.72);
    vec2 v1 = vec2(0.0, blurRad * 1.05);

    vec3 sA = texture2D(tex, clamp(uv + h1, 0.002, 0.998)).rgb;
    vec3 sB = texture2D(tex, clamp(uv - h1, 0.002, 0.998)).rgb;
    vec3 sC = texture2D(tex, clamp(uv + d1, 0.002, 0.998)).rgb;
    vec3 sD = texture2D(tex, clamp(uv - d1, 0.002, 0.998)).rgb;
    vec3 sE = texture2D(tex, clamp(uv + vec2(-d1.x, d1.y), 0.002, 0.998)).rgb;
    vec3 sF = texture2D(tex, clamp(uv + vec2( d1.x,-d1.y), 0.002, 0.998)).rgb;
    vec3 sG = texture2D(tex, clamp(uv + v1, 0.002, 0.998)).rgb;
    vec3 sH = texture2D(tex, clamp(uv - v1, 0.002, 0.998)).rgb;

    vec3 blur = c0 * 0.24 + (sA + sB) * 0.13 + (sC + sD + sE + sF) * 0.085 + (sG + sH) * 0.08;

    // Preserve highlight bloom (35mm film halation — brights glow softly instead of turning grey)
    if (halation > 0.001) {
      float hi = smoothstep(0.46, 0.92, dot(blur, vec3(0.299, 0.587, 0.114)));
      blur += blur * hi * halation * vec3(1.12, 0.96, 0.80);
    }
    return blur;
  }

  vec4 sampleDepthScene(
    sampler2D imgTex,
    sampler2D depTex,
    vec2 baseUv,
    vec2 parallaxVec,
    vec2 waterRipple,
    float rippleProtect,
    float blurRad,
    float chromaShift,
    float halation
  ) {
    float d = texture2D(depTex, baseUv).r;
    vec2 disp = parallaxVec * (d - 0.48);
    float wMask = 1.0 - smoothstep(0.60, 0.84, d) * rippleProtect;
    vec2 sampleUv = clamp(baseUv - disp + waterRipple * wMask, 0.002, 0.998);
    vec3 col = sampleCinemaOptical(imgTex, sampleUv, blurRad, chromaShift, halation);
    return vec4(col, d);
  }

  float caustics(vec2 p, float t) {
    float a = sin(p.x * 15.0 + t * 0.78 + sin(p.y * 10.5 - t * 0.52));
    float b = cos(p.x * 22.0 - p.y * 13.5 + t * 1.02);
    return pow(clamp((a * b) * 0.5 + 0.5, 0.0, 1.0), 3.4);
  }

  float bell(float x, float center, float halfW) {
    float d = abs(x - center);
    if (d >= halfW) return 0.0;
    float t = 1.0 - d / halfW;
    return t * t * (3.0 - 2.0 * t);
  }

  void main() {
    float p = clamp(uP, 0.0, 1.0);
    float mob = uMobile;
    float vel = clamp(uVel, 0.0, 1.0);
    float intro = clamp(uIntro, 0.0, 1.0);
    vec2 ptr = uPointer * (1.0 - mob * 0.88);

    // Subtle living camera breath when visitor lingers
    vec2 idleDrift = vec2(sin(uTime * 0.34) * 0.0028, cos(uTime * 0.26) * 0.0021);

    // Transition envelopes
    float pBreak = bell(p, 0.275, 0.115);
    float pShore = bell(p, 0.535, 0.105);
    float pMorph = bell(p, 0.755, 0.095);

    // Organic fluid turbulence field
    float fluidN = fbm(vec2(vUv.x * 4.2 + uTime * 0.11, vUv.y * 4.2 - uTime * 0.15));
    float fineN  = fbm(vec2(vUv.x * 8.8 - uTime * 0.18, vUv.y * 7.6 + uTime * 0.10));
    vec2 fluidDistort = (vec2(fluidN, fineN) - 0.5);

    float p1 = clamp(p / 0.36, 0.0, 1.0);
    float p2 = clamp((p - 0.17) / 0.45, 0.0, 1.0);
    float p3 = clamp((p - 0.44) / 0.38, 0.0, 1.0);
    float p4 = clamp((p - 0.66) / 0.34, 0.0, 1.0);

    // Opening film settle: slow lens settle from 1.045 -> 1.00
    float introZoom = (1.0 - intro) * 0.045;

    // ------------------------------------------------------------------
    // SCENE 1: Underwater looking up (-2.4m) — buoyant ascent toward twilight surface
    // ------------------------------------------------------------------
    vec2 f1 = mix(vec2(0.54, 0.45), vec2(0.66, 0.42), mob);
    float zoom1 = mix(1.025, 1.185, smoothstep(0.0, 1.0, p1)) + introZoom + pBreak * 0.055;
    vec2 pan1 = vec2(mix(0.008, -0.018, p1), mix(0.032, -0.052, p1));
    vec2 uv1 = coverUv(vUv, f1, zoom1, pan1);
    vec2 par1 = ptr * vec2(0.028, 0.018) + idleDrift + vec2(mix(-0.012, 0.015, p1), mix(-0.022, 0.028, p1));
    vec2 rip1 = vec2(
      sin(uv1.y * 21.0 + uTime * 1.05) * 0.0020,
      cos(uv1.x * 17.0 - uTime * 0.85) * 0.0014
    ) + fluidDistort * pBreak * 0.036;

    vec4 s1 = sampleDepthScene(
      uImg1, uDep1, uv1, par1, rip1, 0.85,
      pBreak * 0.0085 + (1.0 - intro) * 0.004 + vel * 0.0011,
      pBreak * 0.0034 + vel * 0.0008,
      pBreak * 0.45
    );
    float caus1 = caustics(uv1 * vec2(1.4, 0.9), uTime * 0.68)
                * smoothstep(0.76, 0.08, uv1.y) * smoothstep(0.18, 0.72, uv1.x);
    s1.rgb += vec3(0.96, 0.75, 0.44) * caus1 * (0.075 + vel * 0.045);

    // ------------------------------------------------------------------
    // SCENE 2: 50/50 Split-Waterline — breaking air & dusk horizon
    // ------------------------------------------------------------------
    vec2 f2 = mix(vec2(0.56, 0.50), vec2(0.66, 0.52), mob);
    float zoom2 = mix(1.16, 1.02, smoothstep(0.0, 0.62, p2)) + smoothstep(0.62, 1.0, p2) * 0.13;
    vec2 pan2 = vec2(mix(0.014, -0.014, p2), mix(-0.028, 0.018, p2));
    vec2 uv2 = coverUv(vUv, f2, zoom2, pan2);
    vec2 par2 = ptr * vec2(0.030, 0.018) + idleDrift + vec2(mix(-0.012, 0.018, p2), mix(0.018, -0.018, p2));
    float underMask2 = smoothstep(0.45, 0.57, uv2.y);
    vec2 rip2 = (vec2(
      sin(uv2.y * 25.0 + uTime * 1.18) * 0.0018,
      cos(uv2.x * 19.0 + uTime * 0.90) * 0.0012
    ) * underMask2) + fluidDistort * (pBreak * 0.028 + pShore * 0.020);

    vec4 s2 = sampleDepthScene(
      uImg2, uDep2, uv2, par2, rip2, 0.92,
      max(pBreak * 0.0065, pShore * 0.0175) + vel * 0.0011,
      pBreak * 0.0028 + pShore * 0.0018,
      max(pBreak * 0.38, pShore * 0.52)
    );

    // ------------------------------------------------------------------
    // SCENE 3: Wet Black Sand Shoreline — rack-focus lock onto grounded bottle
    // ------------------------------------------------------------------
    vec2 f3 = mix(vec2(0.58, 0.54), vec2(0.68, 0.60), mob);
    float zoom3 = mix(1.13, 1.03, smoothstep(0.0, 0.72, p3));
    vec2 pan3 = vec2(mix(0.008, 0.0, p3), mix(-0.016, 0.0, p3));
    vec2 uv3 = coverUv(vUv, f3, zoom3, pan3);
    vec2 par3 = ptr * vec2(0.024, 0.014) + idleDrift * 0.68 + vec2(mix(-0.011, 0.004, p3), mix(0.010, -0.004, p3));
    float tideMask3 = smoothstep(0.32, 0.88, uv3.y);
    vec2 rip3 = vec2(sin(uv3.y * 32.0 - uTime * 1.10) * 0.0008, 0.0) * tideMask3
              + fluidDistort * (pShore * 0.018 + pMorph * 0.014);

    vec4 s3 = sampleDepthScene(
      uImg3, uDep3, uv3, par3, rip3, 0.95,
      max(pShore * 0.0160, pMorph * 0.0095),
      pShore * 0.0016 + pMorph * 0.0010,
      max(pShore * 0.45, pMorph * 0.35)
    );

    // ------------------------------------------------------------------
    // SCENE 4: Exact Same Wet Black Sand — Real SWY 100ml Flacon
    // ------------------------------------------------------------------
    vec2 f4 = mix(vec2(0.58, 0.50), vec2(0.68, 0.48), mob);
    float zoom4 = mix(1.06, 1.005, smoothstep(0.0, 0.82, p4)) - smoothstep(0.88, 1.0, p) * 0.018;
    vec2 pan4 = vec2(mix(-0.005, 0.004, p4), mob * 0.135);
    vec2 uv4 = coverUv(vUv, f4, zoom4, pan4);
    vec2 par4 = ptr * vec2(0.024, 0.013) + idleDrift * 0.5 + vec2(mix(-0.007, 0.010, p4), 0.0);

    // Strict geometric protection box keeping SWY flacon & matte wood cap razor-straight
    float bottleBox4 = smoothstep(0.50, 0.56, uv4.x) * smoothstep(0.84, 0.78, uv4.x)
                     * smoothstep(0.02, 0.08, uv4.y) * smoothstep(0.90, 0.85, uv4.y);
    vec2 rip4 = vec2(sin(uv4.y * 34.0 - uTime * 1.00) * 0.00065, 0.0) * smoothstep(0.75, 0.92, uv4.y) * (1.0 - bottleBox4);

    vec4 s4 = sampleDepthScene(
      uImg4, uDep4, uv4,
      par4 * (1.0 - bottleBox4 * 0.55),
      rip4, 1.0,
      pMorph * 0.0072 * (1.0 - bottleBox4 * 0.18),
      pMorph * 0.0010,
      pMorph * 0.32
    );
    float sandGlint = caustics(uv4 * vec2(2.2, 3.0), uTime * 0.55) * smoothstep(0.73, 0.94, uv4.y) * (1.0 - bottleBox4);
    s4.rgb += vec3(0.95, 0.77, 0.50) * sandGlint * 0.045 * uWarmth;

    // ==================================================================
    // THREE LUXURY CINEMA TRANSITIONS (DEEP OBSIDIAN BREATH + HALATION)
    // ==================================================================

    // 1 -> 2: Curved Meniscus Waterline Breakthrough (piercing water surface into dusk air)
    float t12 = smoothstep(0.18, 0.365, p);
    float stY = 1.0 - vUv.y;
    float waveCurve12 = sin(vUv.x * 6.2 + uTime * 1.15) * 0.032 + (fluidN - 0.5) * 0.22;
    float fluidEdge12 = mix(-0.30, 1.30, t12) + waveCurve12;
    float mask12 = 1.0 - smoothstep(fluidEdge12 - 0.22, fluidEdge12 + 0.22, stY);
    float meniscus12 = exp(-pow((stY - fluidEdge12) / 0.075, 2.0)) * sin(t12 * 3.14159);
    vec3 col = mix(s1.rgb, s2.rgb, mask12);
    // Warm golden-amber meniscus specular line + subtle wet-lens peripheral sheen
    col += vec3(0.96, 0.76, 0.48) * meniscus12 * (0.24 + fineN * 0.10);
    float wetRim = smoothstep(0.38, 0.96, length(vUv - 0.5)) * pBreak;
    col += vec3(0.36, 0.48, 0.62) * wetRim * 0.08;

    // 2 -> 3: Anamorphic Rack-Focus + Deep Obsidian Darkroom Exposure Breath (no muddy grey veil!)
    float t23 = smoothstep(0.495, 0.575, p);
    float mistField23 = smoothstep(0.0, 1.0, clamp(t23 * 1.28 - (fluidN * 0.24 + vUv.y * 0.16) + 0.13, 0.0, 1.0));
    col = mix(col, s3.rgb, mistField23);
    // Deepen shadows smoothly into SWY obsidian (#06090E) right at the focal cross so s2 leaves cleanly
    float obsidianDip = pShore * (0.56 + 0.14 * fluidN);
    col = mix(col, vec3(0.028, 0.038, 0.055), obsidianDip);
    // Soft warm-gold 35mm highlight bloom drifting along right horizon
    float cineGlow = pShore * (0.4 + 0.6 * fineN) * smoothstep(0.20, 0.92, vUv.x) * smoothstep(0.05, 0.65, vUv.y);
    col += vec3(0.84, 0.64, 0.40) * cineGlow * 0.11;

    // 3 -> 4: Silver-Halide Darkroom Developing Sweep along Bottle Axis on Locked Black Sand
    float t34 = smoothstep(0.715, 0.795, p);
    vec2 bottleCenter = mix(vec2(0.65, 0.48), vec2(0.50, 0.58), mob);
    float distB = length((vUv - bottleCenter) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
    float bottleZone = exp(-pow(distB / 0.38, 2.0));
    // Upward developing wave originating from the wet black sand base upward through the flacon
    float devWave = mix(-0.18, 1.18, t34) + (fluidN - 0.5) * 0.18;
    float upMask34 = smoothstep(devWave - 0.26, devWave + 0.26, vUv.y);
    float finalMask34 = mix(t34, 1.0 - upMask34, 0.55);
    col = mix(col, s4.rgb, finalMask34);
    // Localized obsidian reflection dip over bottle silhouette at exact midpoint (zero double-bottle ghosting)
    col = mix(col, vec3(0.025, 0.034, 0.048), pMorph * bottleZone * 0.70);
    // Delicate silver-amber developing sheen rising up the glass flacon
    float devBand = exp(-pow((vUv.y - devWave) / 0.09, 2.0)) * bottleZone * sin(t34 * 3.14159);
    col += vec3(0.94, 0.86, 0.74) * devBand * (0.20 + fineN * 0.10);

    // ==================================================================
    // 35MM DARKROOM SILVER-HALIDE GRADE + OPENING LIFT + EXIT CURTAIN
    // ==================================================================
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 silverCol = vec3(luma * 0.965, luma * 0.985, luma * 1.025);
    silverCol = smoothstep(0.02, 0.98, silverCol) * 0.98;
    col = mix(silverCol, col, uWarmth);

    // Subtle cinema lens vignette (breathes gently with scroll velocity)
    float rad = length((vUv - 0.5) * vec2(1.16, 1.0));
    float vig = 1.0 - smoothstep(0.45, 0.99, rad) * (0.34 + vel * 0.15);
    col *= vig;

    // Opening film curtain fade-in from #080B10
    col = mix(vec3(0.031, 0.043, 0.063), col, smoothstep(0.0, 0.85, intro));

    // Seamless bottom-up obsidian curtain dissolve (0.89 -> 1.00) directly into #0A0E14 CollectionGrid
    float exitT = smoothstep(0.89, 1.0, p);
    vec3 swyObsidian = vec3(0.039, 0.055, 0.078); // exact #0A0E14
    float exitCurtain = smoothstep(1.05 - exitT * 1.35, -0.15, vUv.y) * exitT;
    col = mix(col, swyObsidian, clamp(exitCurtain * 0.72 + exitT * 0.34, 0.0, 0.86));

    // Fine organic 35mm micro-grain
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 19.0)) - 0.5) * (0.022 + vel * 0.010);
    col += grain;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error("SWY Hero shader compile error:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function initSwyDepthShader(
  canvas: HTMLCanvasElement,
  assetBase = "/hero/v68"
): SwyDepthShaderHandle | null {
  const gl = canvas.getContext("webgl", {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("SWY Hero program link error:", gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  let destroyed = false;
  let loadedCount = 0;
  let allReady = false;
  let firstReady = false;
  const textures: WebGLTexture[] = [];
  const images: HTMLImageElement[] = [];

  const loadTexture = (url: string, unit: number, isFirst: boolean) => {
    const tex = gl.createTexture();
    if (!tex) return;
    textures.push(tex);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([10, 14, 20, 255])
    );

    const img = new Image();
    images.push(img);
    img.decoding = "async";
    img.onload = () => {
      if (destroyed) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      loadedCount += 1;
      if (isFirst) firstReady = true;
      if (loadedCount >= 8) allReady = true;
    };
    img.src = url;
  };

  const assets: Array<[string, string, number, boolean]> = [
    ["uImg1", `${assetBase}/scene-u1-underwater.jpg`, 0, true],
    ["uDep1", `${assetBase}/depth-1.png`, 1, false],
    ["uImg2", `${assetBase}/scene-u2-breakthrough.jpg`, 2, false],
    ["uDep2", `${assetBase}/depth-2.png`, 3, false],
    ["uImg3", `${assetBase}/scene-u3-shore.jpg`, 4, false],
    ["uDep3", `${assetBase}/depth-3.png`, 5, false],
    ["uImg4", `${assetBase}/scene-4-swy-shore.jpg`, 6, false],
    ["uDep4", `${assetBase}/depth-4.png`, 7, false],
  ];

  assets.forEach(([uniformName, url, unit, isFirst]) => {
    loadTexture(url, unit, isFirst);
    gl.uniform1i(gl.getUniformLocation(prog, uniformName), unit);
  });

  const locRes = gl.getUniformLocation(prog, "uRes");
  const locImgAspect = gl.getUniformLocation(prog, "uImgAspect");
  const locP = gl.getUniformLocation(prog, "uP");
  const locVel = gl.getUniformLocation(prog, "uVel");
  const locTime = gl.getUniformLocation(prog, "uTime");
  const locIntro = gl.getUniformLocation(prog, "uIntro");
  const locPointer = gl.getUniformLocation(prog, "uPointer");
  const locMobile = gl.getUniformLocation(prog, "uMobile");
  const locWarmth = gl.getUniformLocation(prog, "uWarmth");

  gl.uniform2f(locImgAspect, 1344 / 756, 1.0);

  let width = 0;
  let height = 0;
  const resize = () => {
    if (destroyed || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const renderFrame = (
    p: number,
    vel: number,
    timeSec: number,
    introT: number,
    curPx: number,
    curPy: number,
    isMob: boolean
  ) => {
    if (destroyed) return { elev: -2.4, ready: false, firstReady: false };
    resize();

    // Natural darkroom silver-halide development curve (no jarring toggle needed)
    const warmth = 1.0 - smooth(norm(p, 0.81, 0.96)) * 0.70;

    gl.uniform2f(locRes, width, height);
    gl.uniform1f(locP, clamp(p, 0, 1));
    gl.uniform1f(locVel, clamp(vel, 0, 1));
    gl.uniform1f(locTime, timeSec);
    gl.uniform1f(locIntro, clamp(introT, 0, 1));
    gl.uniform2f(locPointer, curPx, curPy);
    gl.uniform1f(locMobile, isMob ? 1.0 : 0.0);
    gl.uniform1f(locWarmth, warmth);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const elev = lerp(-2.4, 0.8, smooth(norm(p, 0.0, 0.72)));
    return { elev, ready: allReady, firstReady };
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    window.removeEventListener("resize", resize);
    images.forEach((img) => {
      img.onload = null;
    });
    textures.forEach((tex) => gl.deleteTexture(tex));
    if (buf) gl.deleteBuffer(buf);
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  };

  return { renderFrame, destroy };
}
