import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  TorusGeometry,
  WebGLRenderer,
} from "three";
import type { Hue } from "../macros";

/** One ring: how full it is (0..1, more is clamped) and its metric hue, read from `--vivid-<hue>`. */
export type Ring = { progress: number; hue: Hue };
type SceneInput = { rings: Ring[]; energy: number };
export type EnergyScene = { update: (input: SceneInput) => void; dispose: () => void };
type Options = SceneInput & { animate: boolean; onContextLost: () => void };

// Arcs start at 12 o'clock and run clockwise. The angle comes from the fragment's local position, so the
// ring's UV seam never shows. Lighting is faked (top light + fresnel rim): no lights, one draw per ring.
const RING_VERT = /* glsl */ `
  varying vec3 vPos; varying vec3 vN; varying vec3 vView;
  void main() {
    vPos = position;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const RING_FRAG = /* glsl */ `
  uniform vec3 uColor; uniform vec3 uTrack; uniform float uProgress; uniform float uLift;
  varying vec3 vPos; varying vec3 vN; varying vec3 vView;
  const float TAU = 6.2831853;
  void main() {
    float a = fract((1.5707963 - atan(vPos.y, vPos.x)) / TAU);
    float lit = step(a, uProgress);
    vec3 n = normalize(vN);
    float rim = pow(1.0 - abs(dot(n, normalize(vView))), 2.2);
    // uLift flattens the shading toward the pure hue (light scheme), so arcs stay bright instead of maroon.
    float shade = mix(0.62 + 0.38 * n.y, 1.0, uLift);
    float head = smoothstep(0.05, 0.0, uProgress - a) * lit;
    vec3 arc = uColor * shade * mix(0.7, 1.0, a / max(uProgress, 0.001)) + rim * 0.55 * uColor + head * 0.45;
    vec3 track = uTrack * (0.9 + 0.4 * shade) + rim * 0.08;
    gl_FragColor = vec4(mix(track, arc, lit), 1.0);
  }`;

// The core breathes with a cheap three-sine displacement; its rim heat follows how much energy was eaten.
const CORE_VERT = /* glsl */ `
  uniform float uTime; uniform float uEnergy;
  varying vec3 vN; varying vec3 vView; varying float vBump;
  void main() {
    vec3 p = position;
    float b = sin(p.x * 5.0 + uTime * 1.3) * sin(p.y * 5.0 + uTime * 1.1) * sin(p.z * 5.0 + uTime * 0.9);
    vBump = b;
    p += normal * b * (0.02 + 0.03 * uEnergy);
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const CORE_FRAG = /* glsl */ `
  uniform vec3 uCool; uniform vec3 uHot; uniform float uEnergy; uniform float uBody;
  varying vec3 vN; varying vec3 vView; varying float vBump;
  void main() {
    vec3 n = normalize(vN);
    float rim = pow(1.0 - abs(dot(n, normalize(vView))), 1.4);
    vec3 heat = mix(uCool, uHot, smoothstep(0.0, 1.0, uEnergy));
    // Glassy: a dim tinted body, a hot rim, a soft key light from the top left, and the bumps catching it.
    float key = pow(max(dot(n, normalize(vec3(-0.5, 0.7, 0.6))), 0.0), 12.0);
    vec3 col = heat * (uBody + 0.25 * n.y) + heat * rim * 1.1 + vec3(key * 0.7) + heat * max(vBump, 0.0) * 0.25;
    gl_FragColor = vec4(col, 1.0);
  }`;

// Sparks orbit on the GPU: each point carries radius, speed, phase and height; the CPU only advances uTime.
const SPARK_VERT = /* glsl */ `
  uniform float uTime; uniform float uScale;
  attribute vec4 aOrbit;
  varying float vFade;
  void main() {
    float ang = aOrbit.z + uTime * aOrbit.y;
    vec3 p = vec3(cos(ang) * aOrbit.x, aOrbit.w + sin(uTime * 0.7 + aOrbit.z) * 0.05, sin(ang) * aOrbit.x);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vFade = 0.35 + 0.65 * fract(aOrbit.z * 3.7);
    gl_PointSize = uScale * vFade / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const SPARK_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vFade;
    gl_FragColor = vec4(uColor * a, a);
  }`;

const RADII = [1.62, 1.34, 1.06, 0.78];
const TUBE = 0.085;
const SPARKS = 160;

/**
 * The Today hero: one ring per metric around a breathing energy core. Built for phones first: six
 * draw calls, no textures or lights, pixel ratio capped, 30 fps on touch devices, and no frames at all while
 * off screen or in a background tab. With `animate` off (reduced motion) it draws one still frame per change.
 */
export function createEnergyScene(canvas: HTMLCanvasElement, opts: Options): EnergyScene {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2);
  const renderer = new WebGLRenderer({ canvas, antialias: dpr < 2, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  // Medium float precision is plenty for these shaders and cheaper on phone GPUs.
  const precision = coarse ? "mediump" : null;

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 7.4);

  const rig = new Group();
  rig.rotation.x = -0.42;
  scene.add(rig);

  const css = getComputedStyle(canvas);
  const read = (name: string) => css.getPropertyValue(name).trim() || "#888";
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

  // One uniform object shared by all rings, so a scheme change sets it once.
  const ringLift = { value: 0 };
  const ringGeos = RADII.map((r) => new TorusGeometry(r, TUBE, 14, coarse ? 120 : 180));
  const rings = ringGeos.map((geo, i) => {
    const mat = new ShaderMaterial({
      precision,
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      uniforms: { uColor: { value: new Color() }, uTrack: { value: new Color() }, uProgress: { value: 0 }, uLift: ringLift },
    });
    const mesh = new Mesh(geo, mat);
    mesh.position.z = (i - 1.5) * -0.08;
    rig.add(mesh);
    return mesh;
  });

  const coreUniforms = { uTime: { value: 0 }, uEnergy: { value: 0 }, uBody: { value: 0.4 }, uCool: { value: new Color() }, uHot: { value: new Color() } };
  const core = new Mesh(new IcosahedronGeometry(0.5, coarse ? 10 : 18), new ShaderMaterial({ precision, vertexShader: CORE_VERT, fragmentShader: CORE_FRAG, uniforms: coreUniforms }));
  scene.add(core);

  const orbit = new Float32Array(SPARKS * 4);
  for (let i = 0; i < SPARKS; i++) {
    orbit.set([0.75 + Math.random() * 1.25, (0.08 + Math.random() * 0.25) * (Math.random() < 0.5 ? -1 : 1), Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5], i * 4);
  }
  const sparkGeo = new BufferGeometry();
  sparkGeo.setAttribute("position", new BufferAttribute(new Float32Array(SPARKS * 3), 3));
  sparkGeo.setAttribute("aOrbit", new BufferAttribute(orbit, 4));
  const sparkUniforms = { uTime: { value: 0 }, uScale: { value: 26 * dpr }, uColor: { value: new Color() } };
  const sparks = new Points(sparkGeo, new ShaderMaterial({ precision, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: sparkUniforms, blending: AdditiveBlending, premultipliedAlpha: true, depthWrite: false, transparent: true }));
  sparks.frustumCulled = false;
  rig.add(sparks);

  let input: SceneInput = { rings: opts.rings, energy: opts.energy };
  // Shown values ease toward the target; with animation off they jump straight there.
  const target = () => ({ rings: input.rings.map((r) => clamp01(r.progress)), energy: clamp01(input.energy) });
  const shown = { rings: RADII.map(() => 0), energy: 0 };

  // Colors depend only on the scheme and the ring hues, so they are read at start and on a scheme change.
  function applyColors() {
    const track = read("--color-line");
    ringLift.value = Number(read("--ring-lift")) || 0;
    rings.forEach((m, i) => {
      m.material.uniforms.uColor!.value.set(read(`--vivid-${input.rings[i]?.hue ?? "kcal"}`));
      m.material.uniforms.uTrack!.value.set(track);
    });
    coreUniforms.uCool.value.set(read("--vivid-fat"));
    coreUniforms.uHot.value.set(read("--vivid-kcal"));
    sparkUniforms.uColor.value.set(read("--vivid-spark"));
    coreUniforms.uBody.value = Number(read("--core-body")) || 0.4;
  }
  applyColors();

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }

  const pointer = { x: 0, y: 0 };
  let time = 0;
  function draw() {
    if (lost) return;
    for (let i = 0; i < rings.length; i++) {
      const m = rings[i]!;
      m.material.uniforms.uProgress!.value = shown.rings[i] ?? 0;
      // Each ring sways on its own axis, like a gyroscope settling.
      m.rotation.x = Math.sin(time * 0.35 + i * 1.3) * 0.1;
      m.rotation.y = Math.cos(time * 0.3 + i * 0.9) * 0.1;
    }
    rig.rotation.y += (pointer.x * 0.35 - rig.rotation.y) * 0.06;
    rig.rotation.x += (-0.42 + pointer.y * 0.2 - rig.rotation.x) * 0.06;
    coreUniforms.uTime.value = time;
    coreUniforms.uEnergy.value = shown.energy;
    sparkUniforms.uTime.value = time;
    renderer.render(scene, camera);
  }

  function settle() {
    Object.assign(shown, target());
  }

  let frame = 0;
  let last = 0;
  let visible = true;
  let lost = false;
  // 30 fps on touch devices, 60 elsewhere: the motion is slow, so high-refresh screens gain nothing.
  const step = 1000 / (coarse ? 30 : 60) - 1;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    if (now - last < step) return;
    last = now;
    time += dt;
    const k = 1 - Math.exp(-dt * 3.2);
    const goal = target();
    for (let i = 0; i < goal.rings.length; i++) shown.rings[i] = (shown.rings[i] ?? 0) + (goal.rings[i]! - (shown.rings[i] ?? 0)) * k;
    shown.energy += (goal.energy - shown.energy) * k;
    draw();
  }
  function run() {
    cancelAnimationFrame(frame);
    if (opts.animate && visible && !lost && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  const io = new IntersectionObserver(([e]) => {
    visible = Boolean(e?.isIntersecting);
    run();
  });
  io.observe(canvas);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  const onScheme = () => {
    applyColors();
    draw();
  };
  scheme.addEventListener("change", onScheme);
  document.addEventListener("visibilitychange", run);
  const onPointer = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (opts.animate && !coarse) window.addEventListener("pointermove", onPointer, { passive: true });
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    opts.onContextLost();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  if (!opts.animate) settle();
  resize();
  run();

  return {
    update(next) {
      input = next;
      if (!opts.animate) {
        settle();
        draw();
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      scheme.removeEventListener("change", onScheme);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", onLost);
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points) {
          o.geometry.dispose();
          (o.material as ShaderMaterial).dispose();
        }
      });
      renderer.dispose();
    },
  };
}
