"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import type { MotionValue } from "framer-motion";

/* ------------------------------------------------------------------ */
/* Shaders: displacement happens on the GPU, geometry is built once.   */
/* ------------------------------------------------------------------ */

const VERT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uAmp;
  uniform float uPhase;
  uniform float uMouseStrength;
  varying float vHeight;
  varying float vFade;

  float terrain(vec2 p) {
    float a = sin(p.x * 0.30 + uTime * 0.16 + uPhase) * cos(p.y * 0.26 - uTime * 0.12);
    float b = sin(p.x * 0.75 + p.y * 0.55 + uTime * 0.22) * 0.32;
    float c = sin(length(p - vec2(4.0, -6.0)) * 0.85 - uTime * 0.28) * 0.24;
    return (a + b + c) * uAmp;
  }

  void main() {
    vec3 p = position;
    float y = terrain(p.xz);
    float d = distance(p.xz, uMouse);
    y += exp(-d * d * 0.055) * uMouseStrength;
    p.y = y;
    vHeight = y;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    float edge = 1.0 - smoothstep(22.0, 33.0, abs(p.x));
    vFade = smoothstep(52.0, 14.0, dist) * edge;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uAccent;
  uniform float uAlpha;
  uniform float uAccentOn;
  varying float vHeight;
  varying float vFade;

  void main() {
    float hot = step(0.62, vHeight) * uAccentOn;
    vec3 col = hot > 0.5 ? uAccent : uBase;
    gl_FragColor = vec4(col, uAlpha * vFade * (hot > 0.5 ? 1.35 : 1.0));
    #include <colorspace_fragment>
  }
`;

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function buildGrid(cols: number, rows: number, width: number, depth: number) {
  const p: number[] = [];
  const dx = width / cols;
  const dz = depth / rows;
  for (let r = 0; r <= rows; r++) {
    const z = -depth / 2 + r * dz;
    for (let c = 0; c < cols; c++) {
      const x = -width / 2 + c * dx;
      p.push(x, 0, z, x + dx, 0, z);
    }
  }
  for (let c = 0; c <= cols; c++) {
    const x = -width / 2 + c * dx;
    for (let r = 0; r < rows; r++) {
      const z = -depth / 2 + r * dz;
      p.push(x, 0, z, x, 0, z + dz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  return g;
}

type LayerConfig = {
  y: number;
  amp: number;
  phase: number;
  alpha: number;
  color: string;
  accent: boolean;
  mouse: number;
  colsScale: number;
};

const LAYERS: LayerConfig[] = [
  { y: -3.2, amp: 1.5, phase: 2.1, alpha: 0.2, color: "#B8B5AC", accent: false, mouse: 0.4, colsScale: 0.5 },
  { y: 0, amp: 1.0, phase: 0, alpha: 0.62, color: "#B8B5AC", accent: true, mouse: 1.1, colsScale: 1 },
];

const GROUP_Z = -18;

type SharedState = {
  time: number;
  tx: number;
  ty: number;
  mx: number;
  my: number;
  ndc: THREE.Vector2;
  mouseWorld: THREE.Vector2;
  hasPointer: boolean;
};

function Layer({
  cfg,
  lite,
  shared,
  progress,
  monochromeDark = false,
}: {
  cfg: LayerConfig;
  lite: boolean;
  shared: MutableRefObject<SharedState>;
  progress: MotionValue<number>;
  monochromeDark?: boolean;
}) {
  const geometry = useMemo(() => {
    const cols = Math.round((lite ? 40 : 84) * cfg.colsScale);
    const rows = Math.round((lite ? 30 : 62) * cfg.colsScale);
    return buildGrid(cols, rows, 70, 52);
  }, [cfg.colsScale, lite]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(999, 999) },
          uAmp: { value: cfg.amp },
          uPhase: { value: cfg.phase },
          uAlpha: { value: cfg.alpha },
          uBase: { value: new THREE.Color(monochromeDark ? "#E7E7E7" : cfg.color) },
          uAccent: { value: new THREE.Color(monochromeDark ? "#FFFFFF" : "#C85B32") },
          uAccentOn: { value: monochromeDark ? 0 : cfg.accent ? 1 : 0 },
          uMouseStrength: { value: cfg.mouse },
        },
      }),
    [cfg, monochromeDark],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(() => {
    const s = shared.current;
    // eslint-disable-next-line react-hooks/immutability
    material.uniforms.uTime.value = s.time;
    material.uniforms.uMouse.value.copy(s.mouseWorld);
    material.uniforms.uAmp.value = cfg.amp * (1 + progress.get() * 0.7);
  });

  return (
    <lineSegments
      geometry={geometry}
      material={material}
      position={[0, cfg.y, 0]}
      frustumCulled={false}
    />
  );
}

function Rig({
  shared,
  progress,
  reduced,
}: {
  shared: MutableRefObject<SharedState>;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, delta) => {
    const s = shared.current;
    // eslint-disable-next-line react-hooks/immutability
    if (!reduced) s.time += Math.min(delta, 0.05);
    s.mx += (s.tx - s.mx) * 0.05;
    s.my += (s.ty - s.my) * 0.05;
    const p = progress.get();

    camera.position.set(s.mx * 1.8, 6 + p * 3.6 - s.my * 0.6, 16 - p * 5.5);
    camera.lookAt(s.mx * 0.6, -1.2 - p * 2.6, -10);
    camera.updateMatrixWorld();

    if (s.hasPointer) {
      raycaster.setFromCamera(s.ndc, camera);
      if (raycaster.ray.intersectPlane(plane, hit)) {
        s.mouseWorld.set(hit.x, hit.z - GROUP_Z);
      }
    }
  });
  return null;
}

export type HeroGridProps = {
  progress: MotionValue<number>;
  lite: boolean;
  reduced: boolean;
  active: boolean;
  onReady: () => void;
  monochromeDark?: boolean;
};

export default function HeroGrid({
  progress,
  lite,
  reduced,
  active,
  onReady,
  monochromeDark = false,
}: HeroGridProps) {
  const shared = useRef<SharedState>({
    time: 4,
    tx: 0,
    ty: 0,
    mx: 0,
    my: 0,
    ndc: new THREE.Vector2(),
    mouseWorld: new THREE.Vector2(999, 999),
    hasPointer: false,
  });

  useEffect(() => {
    if (reduced) return;
    const onMove = (e: PointerEvent) => {
      const s = shared.current;
      s.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      s.tx = s.ndc.x;
      s.ty = s.ndc.y;
      s.hasPointer = true;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduced]);

  return (
    <Canvas
      className="!absolute inset-0"
      dpr={lite ? [1, 1.25] : [1, 1.75]}
      gl={{ antialias: !lite, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 6, 16], fov: 40, near: 0.1, far: 120 }}
      frameloop={active && !reduced ? "always" : "demand"}
      onCreated={onReady}
    >
      <Rig shared={shared} progress={progress} reduced={reduced} />
      <group position={[0, 0, GROUP_Z]}>
        {(lite ? LAYERS.slice(1) : LAYERS).map((cfg, i) => (
          <Layer
            key={i}
            cfg={cfg}
            lite={lite}
            shared={shared}
            progress={progress}
            monochromeDark={monochromeDark}
          />
        ))}
      </group>
    </Canvas>
  );
}
