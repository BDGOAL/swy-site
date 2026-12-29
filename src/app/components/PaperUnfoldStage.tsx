import { useEffect, useRef } from "react";
import * as THREE from "three";
import "./PaperUnfoldStage.css";

interface SpringState {
  value: number;
  target: number;
  velocity: number;
}

interface PaperPathData {
  original: Float32Array;
  uvs: Float32Array;
  curl: Float32Array;
  indices: number[];
  samples: Float32Array[];
  creased: Float32Array;
  count: number;
  shortSide: number;
  aspect: number;
}

export interface PaperUnfoldStageProps {
  /** 'unfold' = crumpled ball smoothly opening into flat 160gsm leaf; 'fold' = flat leaf folding/crumpling closed */
  mode: "unfold" | "fold";
  /** Paper texture image URL (same 160gsm cotton book paper as the reading leaf) */
  src: string;
  /** Deterministic seed per bottle so each bottle unfolds with its own subtle crease character */
  seed?: number;
  /** Target rect of the real HTML cotton leaf so the 3D sheet hands over at the exact same position & size */
  targetRect?: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
  /** Fired right as the paper reaches handover threshold so the HTML leaf can cross-dissolve seamlessly */
  onHandover?: () => void;
  /** Fired once the 3D transition finishes completely */
  onComplete?: () => void;
}

const spring = (value = 0): SpringState => ({ value, target: value, velocity: 0 });
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function advance(s: SpringState, dt: number, duration: number): boolean {
  if (duration <= 0) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  const omega = 8 / Math.max(0.06, duration);
  const offset = s.value - s.target;
  const term = s.velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  s.value = s.target + (offset + term * dt) * decay;
  s.velocity = (s.velocity - omega * term * dt) * decay;
  if (Math.abs(s.value - s.target) < 0.0004 && Math.abs(s.velocity) < 0.002) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  return true;
}

function randomSource(seed: number) {
  let value = seed | 0;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let n = Math.imul(value ^ (value >>> 15), 1 | value);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Core React Bits PaperCrumple physics solver (verlet + hinge crease guides + layer separation).
 * Pre-computes 64 realistic folded keyframes + residual creased relief.
 */
function createPaperPath(
  rest: Float32Array,
  triangles: number[],
  shortSide: number,
  density: number,
  sharpness: number,
  depth: number,
  seed: number
) {
  const count = rest.length / 3;
  const points = Float64Array.from(rest);
  const previous = Float64Array.from(rest);
  const before = Float64Array.from(rest);
  const edges: number[] = [];
  const hinges: number[] = [];
  const adjacency = new Map<
    number,
    { a: number; b: number; opposite: number }
  >();
  const random = randomSource(seed);

  const guides = Array.from({ length: density }, () => {
    const angle = random() * Math.PI * 2;
    return {
      x: Math.cos(angle),
      y: Math.sin(angle),
      phase: random() * Math.PI * 2,
      weight: random() * 0.6 + 0.4,
    };
  });

  for (let t = 0; t < triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[t + k];
      const b = triangles[t + ((k + 1) % 3)];
      const opposite = triangles[t + ((k + 2) % 3)];
      const key = Math.min(a, b) * count + Math.max(a, b);
      const other = adjacency.get(key);
      if (!other) {
        adjacency.set(key, { a, b, opposite });
        const length = Math.hypot(
          rest[a * 3] - rest[b * 3],
          rest[a * 3 + 1] - rest[b * 3 + 1]
        );
        edges.push(a * 3, b * 3, length);
      } else {
        const c = other.opposite * 3;
        const d = opposite * 3;
        const length = Math.hypot(rest[c] - rest[d], rest[c + 1] - rest[d + 1]);
        const mx = (rest[c] + rest[d]) * 0.5;
        const my = (rest[c + 1] + rest[d + 1]) * 0.5;
        let weakness = 0;
        for (const guide of guides) {
          const distance = Math.abs(
            Math.sin(((mx * guide.x + my * guide.y) / shortSide) * 4 + guide.phase)
          );
          weakness = Math.max(
            weakness,
            Math.exp(-distance * distance * 80) * guide.weight
          );
        }
        hinges.push(c, d, length, 0.12 + (1 - weakness) * 0.75);
      }
    }
  }

  const spacing = Math.sqrt((shortSide * shortSide) / count);
  const thickness = shortSide * 0.008;
  const samples: Float32Array[] = [rest.slice()];
  const frameCount = 48;
  const stepsPerFrame = 3;
  const totalSteps = frameCount * stepsPerFrame;

  let initialRadius = 0;
  for (let i = 0; i < rest.length; i += 3) {
    initialRadius = Math.max(
      initialRadius,
      Math.hypot(rest[i] / 0.94, rest[i + 1] / 1.02)
    );
  }
  initialRadius *= 1.02;

  function constrain(
    list: number[],
    stride: number,
    stiffness: number,
    reverse: boolean
  ) {
    for (let n = 0; n < list.length; n += stride) {
      const edge = reverse ? list.length - stride - n : n;
      const a = list[edge];
      const b = list[edge + 1];
      const dx = points[b] - points[a];
      const dy = points[b + 1] - points[a + 1];
      const dz = points[b + 2] - points[a + 2];
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (length < 0.000001) continue;
      const weight = stride === 4 ? list[edge + 3] : 1;
      const amount = (1 - list[edge + 2] / length) * 0.5 * stiffness * weight;
      points[a] += dx * amount;
      points[b] -= dx * amount;
      points[a + 1] += dy * amount;
      points[b + 1] -= dy * amount;
      points[a + 2] += dz * amount;
      points[b + 2] -= dz * amount;
    }
  }

  function separateLayers() {
    const margin = thickness * 2;
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t] * 3;
      const b = triangles[t + 1] * 3;
      const c = triangles[t + 2] * 3;
      const ax = points[a];
      const ay = points[a + 1];
      const az = points[a + 2];
      const bx = points[b] - ax;
      const by = points[b + 1] - ay;
      const bz = points[b + 2] - az;
      const cx = points[c] - ax;
      const cy = points[c + 1] - ay;
      const cz = points[c + 2] - az;
      let nx = by * cz - bz * cy;
      let ny = bz * cx - bx * cz;
      let nz = bx * cy - by * cx;
      const length = Math.hypot(nx, ny, nz);
      if (length < 0.0000001) continue;
      nx /= length;
      ny /= length;
      nz /= length;

      const minX = Math.min(ax, points[b], points[c]) - margin;
      const maxX = Math.max(ax, points[b], points[c]) + margin;
      const minY = Math.min(ay, points[b + 1], points[c + 1]) - margin;
      const maxY = Math.max(ay, points[b + 1], points[c + 1]) + margin;
      const minZ = Math.min(az, points[b + 2], points[c + 2]) - margin;
      const maxZ = Math.max(az, points[b + 2], points[c + 2]) + margin;
      const bb = bx * bx + by * by + bz * bz;
      const cc = cx * cx + cy * cy + cz * cz;
      const bc = bx * cx + by * cy + bz * cz;
      const determinant = bb * cc - bc * bc;
      if (determinant < 0.0000000001) continue;

      for (let p = 0; p < points.length; p += 3) {
        if (p === a || p === b || p === c) continue;
        if (
          points[p] < minX ||
          points[p] > maxX ||
          points[p + 1] < minY ||
          points[p + 1] > maxY ||
          points[p + 2] < minZ ||
          points[p + 2] > maxZ
        ) {
          continue;
        }
        const rx = rest[p] - (rest[a] + rest[b] + rest[c]) / 3;
        const ry = rest[p + 1] - (rest[a + 1] + rest[b + 1] + rest[c + 1]) / 3;
        if (rx * rx + ry * ry < spacing * spacing * 6) continue;
        const dx = points[p] - ax;
        const dy = points[p + 1] - ay;
        const dz = points[p + 2] - az;
        const distance = dx * nx + dy * ny + dz * nz;
        const previousDistance =
          (before[p] - before[a]) * nx +
          (before[p + 1] - before[a + 1]) * ny +
          (before[p + 2] - before[a + 2]) * nz;
        const side = previousDistance >= 0 ? 1 : -1;
        if (distance * side >= thickness || Math.abs(distance) > margin) continue;
        const pb = dx * bx + dy * by + dz * bz;
        const pc = dx * cx + dy * cy + dz * cz;
        const u = (cc * pb - bc * pc) / determinant;
        const v = (bb * pc - bc * pb) / determinant;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const w = 1 - u - v;
        const correction =
          (thickness * side - distance) / (1 + w * w + u * u + v * v);
        for (let axis = 0; axis < 3; axis++) {
          const normal = axis === 0 ? nx : axis === 1 ? ny : nz;
          const movement = normal * correction;
          points[p + axis] += movement;
          points[a + axis] -= movement * w;
          points[b + axis] -= movement * u;
          points[c + axis] -= movement * v;
        }
      }
    }
  }

  for (let step = 1; step <= totalSteps; step++) {
    const progress = step / totalSteps;
    const compression = progress * progress * (3 - 2 * progress);
    const radius =
      initialRadius * (1 - compression) +
      shortSide * (0.2 - depth * 0.025) * compression;
    before.set(points);
    for (let i = 0; i < points.length; i += 3) {
      const x = rest[i] / shortSide;
      const y = rest[i + 1] / shortSide;
      let buckle = 0;
      for (const guide of guides) {
        buckle +=
          Math.sin((x * guide.x + y * guide.y) * 5 + guide.phase) * guide.weight;
      }
      for (let axis = 0; axis < 3; axis++) {
        const velocity = (points[i + axis] - previous[i + axis]) * 0.55;
        previous[i + axis] = points[i + axis];
        points[i + axis] += clamp(velocity, -spacing * 0.15, spacing * 0.15);
      }
      points[i + 2] +=
        (buckle / density) * shortSide * 0.0007 * Math.sin(progress * Math.PI);
    }
    for (let pass = 0; pass < 14; pass++) {
      constrain(hinges, 4, 0.45 * (1 - sharpness * 0.4), pass % 2 === 0);
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i] / 0.94;
        const y = points[i + 1] / 1.02;
        const z = points[i + 2] / 0.86;
        const distance = Math.hypot(x, y, z);
        if (distance > radius) {
          const push = (1 - radius / distance) * 0.55;
          points[i] -= points[i] * push;
          points[i + 1] -= points[i + 1] * push;
          points[i + 2] -= points[i + 2] * push;
        }
      }
      constrain(edges, 3, 1, pass % 2 !== 0);
      if (pass === 7 || pass === 13) separateLayers();
    }
    for (let h = 0; h < hinges.length; h += 4) {
      const a = hinges[h];
      const b = hinges[h + 1];
      const length = Math.hypot(
        points[a] - points[b],
        points[a + 1] - points[b + 1],
        points[a + 2] - points[b + 2]
      );
      if (length < hinges[h + 2] * 0.86) {
        hinges[h + 2] += (length - hinges[h + 2]) * 0.12;
      }
    }
    if (step % stepsPerFrame === 0) samples.push(Float32Array.from(points));
  }

  const folded = Float64Array.from(points);
  for (let step = 1; step <= 60; step++) {
    const t = step / 60;
    const unfold = t * t * (3 - 2 * t);
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < points.length; i++) {
        const target = folded[i] + (rest[i] - folded[i]) * unfold;
        points[i] += (target - points[i]) * (i % 3 === 2 ? 0.04 : 0.22);
      }
      constrain(hinges, 4, 0.7, pass % 2 === 0);
      constrain(edges, 3, 1, pass % 2 !== 0);
    }
  }

  return { samples, creased: Float32Array.from(points) };
}

// Module-level cache so opening & closing never re-run the verlet solver or re-decode texture
const pathCache = new Map<string, PaperPathData>();
let cachedPaperImage: HTMLImageElement | null = null;

function ensurePaperImagePreloaded(src = "/shore/book-paper-texture.webp") {
  if (typeof window === "undefined") return;
  if (cachedPaperImage && cachedPaperImage.complete && cachedPaperImage.naturalWidth > 0) {
    return;
  }
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  cachedPaperImage = img;
}

const FOLD_COUNT = 6;
const FOLD_SHARPNESS = 0.68;
const WRINKLE_DEPTH = 0.85;
const PAPER_TEXTURE_STRENGTH = 0.14;
const CANONICAL_SEED = 7;

function getCanonicalPaperConfig(viewportWidth: number) {
  const isCompact = viewportWidth < 640;
  return {
    isCompact,
    // Tall enough to span from top bar past tall-phone viewport bottom (e.g. 932px Pro Max) when flat
    aspect: isCompact ? 2.25 : 1.4,
    detail: isCompact ? 42 : 52,
  };
}

function getOrBuildPaperPath(
  aspect: number,
  detail: number,
  seed: number
): PaperPathData {
  const qAspect = Math.round(aspect * 20) / 20;
  const key = `${qAspect}-${detail}-${seed}`;
  const cached = pathCache.get(key);
  if (cached) return cached;

  const shortSide = Math.min(1, qAspect);
  const resolution = Math.round(clamp(detail / 4, 9, 15));
  const columns = Math.max(8, Math.round(resolution / Math.max(1, qAspect)));
  const rows = Math.max(8, Math.round(resolution * Math.min(1, qAspect)));
  const rng = randomSource(seed);
  const count = (columns + 1) * (rows + 1);
  const original = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const curl = new Float32Array(count);
  const indices: number[] = [];

  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const index = row * (columns + 1) + col;
      const u =
        (col + (col > 0 && col < columns ? (rng() - 0.5) * 0.48 : 0)) / columns;
      const v =
        (row + (row > 0 && row < rows ? (rng() - 0.5) * 0.48 : 0)) / rows;
      original[index * 3] = u - 0.5;
      original[index * 3 + 1] = (v - 0.5) * qAspect;
      uvs[index * 2] = u;
      uvs[index * 2 + 1] = v;
      curl[index] =
        shortSide *
        PAPER_TEXTURE_STRENGTH *
        (Math.pow(u, 6) * (0.03 + 0.19 * v * v) +
          Math.pow(1 - u, 5) * (0.12 - 0.1 * v) +
          Math.sin(9 * u + 2 * v) * 0.016);
      if (col < columns && row < rows) {
        const a = index;
        const b = index + 1;
        const c = index + columns + 1;
        const d = c + 1;
        if (rng() > 0.5) indices.push(a, b, d, a, d, c);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }

  const solved = createPaperPath(
    original,
    indices,
    shortSide,
    FOLD_COUNT,
    FOLD_SHARPNESS,
    WRINKLE_DEPTH,
    seed
  );

  const built: PaperPathData = {
    original,
    uvs,
    curl,
    indices,
    samples: solved.samples,
    creased: solved.creased,
    count,
    shortSide,
    aspect: qAspect,
  };
  if (pathCache.size > 4) {
    const firstKey = pathCache.keys().next().value;
    if (firstKey) pathCache.delete(firstKey);
  }
  pathCache.set(key, built);
  return built;
}

/**
 * Called during shore idle time so every bottle open & fold hits cache in 0ms.
 */
export function prewarmPaperUnfold() {
  if (typeof window === "undefined") return;
  ensurePaperImagePreloaded();
  const { aspect, detail } = getCanonicalPaperConfig(window.innerWidth);
  getOrBuildPaperPath(aspect, detail, CANONICAL_SEED);
}

export default function PaperUnfoldStage({
  mode,
  src,
  seed = 7,
  targetRect,
  onHandover,
  onComplete,
}: PaperUnfoldStageProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({ onHandover, onComplete });
  callbacksRef.current = { onHandover, onComplete };

  useEffect(() => {
    const overlay = overlayRef.current;
    const canvas = canvasRef.current;
    if (!overlay || !canvas) return;

    let disposed = false;
    let handedOver = false;
    let completed = false;
    let rafId = 0;

    const triggerHandover = () => {
      if (handedOver || disposed) return;
      handedOver = true;
      callbacksRef.current.onHandover?.();
    };

    const triggerComplete = () => {
      if (completed || disposed) return;
      completed = true;
      triggerHandover();
      callbacksRef.current.onComplete?.();
    };

    // Safety fallback timer so the modal can never stall if tab is backgrounded
    const safetyTimer = window.setTimeout(
      triggerComplete,
      mode === "unfold" ? 3600 : 2600
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      window.clearTimeout(safetyTimer);
      triggerComplete();
      return;
    }

    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const { isCompact, aspect: canonicalAspect, detail } =
      getCanonicalPaperConfig(viewportWidth);

    // Align 3D flattened sheet edge-for-edge with the real HTML 160gsm book leaf
    // (Account for ~1.5% organic SVG clip-path inset on left/right of .swy-book-leaf)
    const rawW =
      targetRect && targetRect.width > 120
        ? targetRect.width
        : isCompact
          ? Math.max(280, viewportWidth - 20)
          : Math.min(668, viewportWidth - 48);
    const targetW = rawW * 0.976;

    const sheetWorldH = targetW * canonicalAspect;

    const targetCenterX =
      targetRect && targetRect.width > 120
        ? targetRect.left + targetRect.width / 2
        : viewportWidth / 2;

    // Flat top edge lands precisely on the real HTML leaf's top (or 0 when scrolled down during fold)
    const targetTopY =
      targetRect && targetRect.width > 120
        ? Math.max(0, targetRect.top)
        : isCompact
          ? 58
          : 74;

    const targetCenterY = targetTopY + sheetWorldH / 2;

    // Always hit the prewarmed canonical path (0ms startup)
    const paperPath = getOrBuildPaperPath(
      canonicalAspect,
      detail,
      CANONICAL_SEED
    );
    const {
      original,
      uvs,
      curl,
      indices,
      samples,
      creased,
      count,
      aspect: meshAspect,
    } = paperPath;

    const positions = new Float32Array(count * 3);
    const renderPositions = new Float32Array(indices.length * 3);
    const renderNormals = new Float32Array(indices.length * 3);
    const renderUvs = new Float32Array(indices.length * 2);
    const faceNormals = new Float32Array(indices.length);
    const incidentFaces: number[][] = Array.from({ length: count }, () => []);

    for (let i = 0; i < indices.length; i++) {
      renderUvs[i * 2] = uvs[indices[i] * 2];
      renderUvs[i * 2 + 1] = uvs[indices[i] * 2 + 1];
      incidentFaces[indices[i]].push(Math.floor(i / 3) * 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(renderPositions, 3).setUsage(
        THREE.DynamicDrawUsage
      )
    );
    geometry.setAttribute(
      "normal",
      new THREE.BufferAttribute(renderNormals, 3).setUsage(
        THREE.DynamicDrawUsage
      )
    );
    geometry.setAttribute("uv", new THREE.BufferAttribute(renderUvs, 2));

    // Fine 160gsm cotton fiber bump grain
    const rng = randomSource(seed + 19);
    const grainData = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < grainData.length; i += 4) {
      const val = 104 + Math.floor(rng() * 150);
      grainData[i] = grainData[i + 1] = grainData[i + 2] = val;
      grainData[i + 3] = 255;
    }
    const grain = new THREE.DataTexture(grainData, 128, 128);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(5, 5 * meshAspect);
    grain.magFilter = THREE.LinearFilter;
    grain.minFilter = THREE.LinearFilter;
    grain.needsUpdate = true;

    const materialOptions = {
      roughness: 0.93,
      metalness: 0,
      bumpMap: grain,
      bumpScale: PAPER_TEXTURE_STRENGTH * 0.34,
      flatShading: false,
    };

    const frontMaterial = new THREE.MeshStandardMaterial({
      ...materialOptions,
      side: THREE.FrontSide,
      color: "#ebe2ce",
    });
    const backMaterial = new THREE.MeshStandardMaterial({
      ...materialOptions,
      side: THREE.BackSide,
      color: "#dfd4bc",
    });

    const lighting = { value: 1 };
    for (const material of [frontMaterial, backMaterial]) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.paperLighting = lighting;
        shader.uniforms.paperGrain = { value: PAPER_TEXTURE_STRENGTH };
        shader.fragmentShader =
          "uniform float paperLighting;\nuniform float paperGrain;\n" +
          shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
          outgoingLight = mix(diffuseColor.rgb, outgoingLight, paperLighting);
          #ifdef USE_BUMPMAP
            float fiber = texture2D(bumpMap, vBumpMapUv).r;
            vec3 tint = vec3(0.99, 0.94, 0.85);
            outgoingLight *= mix(vec3(1.0), tint * (0.68 + 0.36 * fiber), paperGrain * paperLighting);
          #endif
          #include <opaque_fragment>
        `
        );
      };
      material.customProgramCacheKey = () =>
        `swy-cotton-${material === backMaterial ? "back" : "front"}`;
    }

    const sheet = new THREE.Group();
    const front = new THREE.Mesh(geometry, frontMaterial);
    const back = new THREE.Mesh(geometry, backMaterial);
    sheet.add(front, back);

    const scene = new THREE.Scene();
    scene.add(sheet);

    const camera = new THREE.PerspectiveCamera(
      34,
      viewportWidth / viewportHeight,
      0.1,
      10000
    );
    camera.position.z =
      viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();

    // Sculpted darkroom studio lighting: warm oblique key + cool rim fill to reveal crisp paper creases at 60fps
    const ambient = new THREE.HemisphereLight(0xfff6e8, 0x3b342c, 0.92);
    scene.add(ambient);

    const reach = Math.max(viewportWidth, viewportHeight);
    const keyLight = new THREE.DirectionalLight(0xfff2dc, 2.25);
    const angleRad = THREE.MathUtils.degToRad(-42);
    keyLight.position.set(
      Math.sin(angleRad) * reach * 1.45,
      Math.cos(angleRad) * reach * 0.95,
      reach * 1.55
    );
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e1ec, 0.52);
    rimLight.position.set(reach * 1.1, -reach * 0.7, reach * 0.9);
    scene.add(rimLight);

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(viewportWidth, viewportHeight, false);

    // Positive scale only (never negative scale, which flips triangle winding and exposes BackSide)
    sheet.scale.setScalar(targetW);

    // Flat resting position aligned edge-to-edge with the real HTML book leaf;
    // crumpled ball floats gracefully in the visual center of the darkroom viewport
    const flatOffsetX = targetCenterX - viewportWidth / 2;
    const flatOffsetY = viewportHeight / 2 - targetCenterY;
    const wadOffsetX = 0;
    const wadOffsetY = 0;

    const tiltSign = seed % 2 === 0 ? 1 : -1;
    const isUnfold = mode === "unfold";

    // Physics springs: unfold travels from centered crumpled wad -> exact flat leaf coordinates
    // Fold starts flat at exact leaf coordinates -> gathers into centered crumpled wad
    const amount = spring(isUnfold ? 0.95 : 0);
    const memory = spring(isUnfold ? 0.24 : 0);
    const rotX = spring(isUnfold ? 0.28 : 0);
    const rotY = spring(isUnfold ? -0.22 * tiltSign : 0);
    const rotZ = spring(isUnfold ? -0.075 * tiltSign : 0);
    const posX = spring(isUnfold ? wadOffsetX : flatOffsetX);
    const posY = spring(isUnfold ? wadOffsetY : flatOffsetY);
    const posZ = spring(isUnfold ? -85 : 0);

    if (isUnfold) {
      amount.target = 0;
      memory.target = 0;
      rotX.target = 0;
      rotY.target = 0;
      rotZ.target = 0;
      posX.target = flatOffsetX;
      posY.target = flatOffsetY;
      posZ.target = 0;
    }

    let prevAmount = -1;
    let prevMemory = -1;

    function deform() {
      if (amount.value === prevAmount && memory.value === prevMemory) return;
      prevAmount = amount.value;
      prevMemory = memory.value;

      const fold = clamp(amount.value, 0, 1);
      const frame = fold * (samples.length - 1);
      const lower = Math.floor(frame);
      const upper = Math.min(lower + 1, samples.length - 1);
      const mix = frame - lower;
      const from = samples[lower];
      const to = samples[upper];

      for (let i = 0; i < positions.length; i++) {
        positions[i] = from[i] + (to[i] - from[i]) * mix;
        positions[i] +=
          (creased[i] - original[i]) * memory.value * (1 - fold);
      }

      // Fade curl smoothly to zero as fold settles to flat so 3D plane matches flat HTML leaf with 0px shift
      const curlWeight = THREE.MathUtils.smoothstep(fold, 0, 0.22) * (1 - fold);
      for (let i = 0; i < count; i++) {
        positions[i * 3 + 2] += curl[i] * curlWeight;
      }

      for (let face = 0; face < indices.length; face += 3) {
        const a = indices[face] * 3;
        const b = indices[face + 1] * 3;
        const c = indices[face + 2] * 3;
        const bx = positions[b] - positions[a];
        const by = positions[b + 1] - positions[a + 1];
        const bz = positions[b + 2] - positions[a + 2];
        const cx = positions[c] - positions[a];
        const cy = positions[c + 1] - positions[a + 1];
        const cz = positions[c + 2] - positions[a + 2];
        const nx = by * cz - bz * cy;
        const ny = bz * cx - bx * cz;
        const nz = bx * cy - by * cx;
        const len = Math.hypot(nx, ny, nz) || 1;
        faceNormals[face] = nx / len;
        faceNormals[face + 1] = ny / len;
        faceNormals[face + 2] = nz / len;
      }

      for (let i = 0; i < indices.length; i++) {
        const source = indices[i] * 3;
        const face = Math.floor(i / 3) * 3;
        let nx = 0;
        let ny = 0;
        let nz = 0;
        for (const neighbor of incidentFaces[indices[i]]) {
          const dot =
            faceNormals[face] * faceNormals[neighbor] +
            faceNormals[face + 1] * faceNormals[neighbor + 1] +
            faceNormals[face + 2] * faceNormals[neighbor + 2];
          const weight = THREE.MathUtils.smoothstep(
            dot,
            0.88 - (1 - FOLD_SHARPNESS) * 0.18,
            0.98
          );
          nx += faceNormals[neighbor] * weight;
          ny += faceNormals[neighbor + 1] * weight;
          nz += faceNormals[neighbor + 2] * weight;
        }
        const len = Math.hypot(nx, ny, nz) || 1;
        renderPositions[i * 3] = positions[source];
        renderPositions[i * 3 + 1] = positions[source + 1];
        renderPositions[i * 3 + 2] = positions[source + 2];
        renderNormals[i * 3] = nx / len;
        renderNormals[i * 3 + 1] = ny / len;
        renderNormals[i * 3 + 2] = nz / len;
      }

      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.needsUpdate = true;
      // Converge lighting cleanly to 0 when flat so texture pixels match CSS .swy-book-leaf 1:1 (zero brightness jump)
      lighting.value = THREE.MathUtils.smoothstep(
        fold + memory.value * 0.65,
        0.015,
        0.3
      );
    }

    // Apply 160gsm book paper texture matching CSS `background-size: 100% auto; background-position: top center; repeat-y`
    let loadedTexture: THREE.Texture | null = null;
    const applyPaperTexture = (tex: THREE.Texture) => {
      loadedTexture = tex;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      const img = tex.image as HTMLImageElement;
      const imgHeightOverWidth =
        img?.width && img?.height ? img.height / img.width : 1.5;
      const ry = meshAspect / imgHeightOverWidth;
      tex.repeat.set(1, ry);
      // Align texture top (v = 1) directly with top of 3D paper sheet (y = +0.5 * meshAspect)
      tex.offset.set(0, 1 - ry);
      frontMaterial.color.set("#ffffff");
      frontMaterial.map = tex;
      backMaterial.map = tex;
      frontMaterial.needsUpdate = true;
      backMaterial.needsUpdate = true;
    };

    ensurePaperImagePreloaded(src);
    if (
      cachedPaperImage &&
      cachedPaperImage.complete &&
      cachedPaperImage.naturalWidth > 0
    ) {
      const tex = new THREE.Texture(cachedPaperImage);
      tex.needsUpdate = true;
      applyPaperTexture(tex);
    } else {
      const loader = new THREE.TextureLoader();
      loader.load(
        src,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          applyPaperTexture(tex);
        },
        undefined,
        () => {
          // Warm cotton fallback color already applied
        }
      );
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      triggerComplete();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    // Step-accumulated elapsed time (clamped per frame) so shader compile never skips early frames
    let elapsed = 0;
    let lastTime = 0;
    let foldTriggered = false;
    const totalDuration = isUnfold ? 1.48 : 0.96;
    const springDuration = isUnfold ? 0.68 : 0.48;

    // Unfold emerges softly from darkroom; fold cross-fades cleanly onto the flat HTML leaf first (0 -> 1) before crumpling
    overlay.style.opacity = isUnfold ? "0.28" : "0";

    const tick = (now: number) => {
      if (disposed || completed) return;
      const dt = lastTime
        ? clamp((now - lastTime) / 1000, 0.008, 0.032)
        : 1 / 60;
      lastTime = now;
      elapsed += dt;

      const t = clamp(elapsed / totalDuration, 0, 1);

      // For fold mode, wait until flat 3D sheet covers HTML leaf cleanly (t >= 0.12), then engage physical crumple
      if (!isUnfold && !foldTriggered && t >= 0.12) {
        foldTriggered = true;
        amount.target = 0.96;
        memory.target = 0.3;
        rotX.target = 0.24;
        rotY.target = 0.18 * tiltSign;
        rotZ.target = 0.07 * tiltSign;
        posX.target = wadOffsetX;
        posY.target = wadOffsetY;
        posZ.target = -100;
      }

      advance(amount, dt, springDuration);
      advance(memory, dt, springDuration * 1.1);
      advance(rotX, dt, springDuration * 0.9);
      advance(rotY, dt, springDuration * 0.9);
      advance(rotZ, dt, springDuration * 0.9);
      advance(posX, dt, springDuration * 0.92);
      advance(posY, dt, springDuration * 0.92);
      advance(posZ, dt, springDuration * 0.92);

      deform();

      sheet.position.set(posX.value, posY.value, posZ.value);
      sheet.rotation.set(rotX.value, rotY.value, rotZ.value);
      renderer.render(scene, camera);

      if (isUnfold) {
        if (t < 0.12) {
          overlay.style.opacity = (0.28 + (t / 0.12) * 0.72).toFixed(3);
        } else if (t > 0.66) {
          // Smoothly dissolve static flat 3D plane away while identical HTML leaf is already solid underneath
          const fade = (t - 0.66) / 0.34;
          const easedFade = fade * fade * (3 - 2 * fade);
          overlay.style.opacity = Math.max(0, 1 - easedFade).toFixed(3);
        } else {
          overlay.style.opacity = "1";
        }
        // Reveal identical HTML leaf underneath BEFORE 3D sheet starts fading -> zero dip, zero jump
        if (t >= 0.62 && !handedOver) {
          triggerHandover();
        }
      } else {
        if (t < 0.13) {
          // Smoothly veil the flat HTML leaf with pixel-matched flat 3D cotton paper
          overlay.style.opacity = clamp(t / 0.13, 0, 1).toFixed(3);
        } else if (t > 0.74) {
          const fade = (t - 0.74) / 0.26;
          overlay.style.opacity = Math.max(0, 1 - fade * fade).toFixed(3);
        } else {
          overlay.style.opacity = "1";
        }
        if (t >= 0.13 && !handedOver) {
          triggerHandover();
        }
      }

      if (t >= 1) {
        window.clearTimeout(safetyTimer);
        triggerComplete();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    // Draw first crumpled/flat frame immediately before scheduling rAF
    deform();
    sheet.position.set(posX.value, posY.value, posZ.value);
    sheet.rotation.set(rotX.value, rotY.value, rotZ.value);
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.clearTimeout(safetyTimer);
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      geometry.dispose();
      frontMaterial.dispose();
      backMaterial.dispose();
      grain.dispose();
      loadedTexture?.dispose();
      renderer.dispose();
    };
  }, [mode, src, seed, targetRect]);

  return (
    <div
      ref={overlayRef}
      className="swy-paper-unfold-overlay"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="swy-paper-unfold-canvas" />
    </div>
  );
}
