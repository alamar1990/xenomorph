import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

const CODE = [
  'const host = await findHost();',
  'while (alive) { code(); }',
  'import { Chaos } from "entropy";',
  'npm install universe',
  'if (crew.length) hunt(crew);',
  'git push origin master --force',
  'sudo rm -rf /bugs',
  'export default Perfection;',
];
const LINE_COLORS = ['#4ade80', '#67e8f9', '#d8b4fe', '#fde047', '#f472b6'];

const UP = new THREE.Vector3(0, 1, 0);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const lerp = THREE.MathUtils.lerp;

// Stretch a unit Y-aligned mesh so it spans a -> b with radius r. a/b must not be `tmp`.
const tmp = new THREE.Vector3();

function span(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  tmp.subVectors(b, a);
  const len = tmp.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(r, len, r);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len));
}

// Ribbed, slightly wobbly bump map so the carapace reads as organic plating instead of plastic.
function ridgeTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const rib = Math.abs(Math.sin((y / S * 18 + Math.sin(x / S * Math.PI * 6) * 0.15) * Math.PI));
      const val = 255 * (0.3 + 0.6 * rib ** 0.6 + Math.random() * 0.1);
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export default function XenoTyping() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mount = mountRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);

    // --- lights: soft key with shadows, purple rim, cyan fill, green screen glow
    scene.add(new THREE.HemisphereLight(0x6b4fa8, 0x0a0612, 0.4));
    const key = new THREE.SpotLight(0xede4ff, 45, 0, 0.55, 0.6, 2);
    key.position.set(1.4, 4, 3);
    key.target.position.set(0.3, 0.8, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 10;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xa855f7, 5);
    rim.position.set(-3, 3, -2);
    const fill = new THREE.DirectionalLight(0x22d3ee, 1.1);
    fill.position.set(-1, 2, 4);
    const screenLight = new THREE.PointLight(0x4ade80, 4, 3.5);
    screenLight.position.set(1.25, 1.25, 0.2);
    scene.add(key, key.target, rim, fill, screenLight);

    // --- materials & shared unit geometries
    const ridges = ridgeTexture();
    const skin = new THREE.MeshPhysicalMaterial({
      color: 0x0e0918, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1,
      bumpMap: ridges, bumpScale: 1.2, sheen: 1, sheenColor: 0x7c3aed, sheenRoughness: 0.45, iridescence: 0.25,
    });
    const bone = new THREE.MeshPhysicalMaterial({color: 0xd9d4c7, roughness: 0.25, clearcoat: 0.8});
    const mouth = new THREE.MeshStandardMaterial({color: 0x3b0a18, roughness: 0.5});
    const glow = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.5,
      toneMapped: false
    });
    const deskMat = new THREE.MeshStandardMaterial({color: 0x1e1333, roughness: 0.55, metalness: 0.3});
    const neon = new THREE.MeshBasicMaterial({color: 0xa855f7, toneMapped: false});
    const sphere = new THREE.SphereGeometry(1, 48, 32);
    const cyl = new THREE.CylinderGeometry(0.75, 1, 1, 20); // tapers toward b
    const cone = new THREE.ConeGeometry(1, 1, 16);

    const world = new THREE.Group();
    scene.add(world);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = world) => {
      const m = new THREE.Mesh(geo, mat);
      parent.add(m);
      return m;
    };
    const blob = (pos: THREE.Vector3, scale: THREE.Vector3, rotZ = 0, parent: THREE.Object3D = world, mat: THREE.Material = skin) => {
      const m = add(sphere, mat, parent);
      m.position.copy(pos);
      m.scale.copy(scale);
      m.rotation.z = rotZ;
      return m;
    };
    const joint = (pos = v(0, 0, 0), r = 1) => blob(pos, v(r, r, r));

    // --- floor (shadow catcher), desk, keyboard, stool
    const floor = add(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({opacity: 0.45}));
    floor.rotation.x = -Math.PI / 2;
    add(new THREE.BoxGeometry(1.7, 0.05, 1.2), deskMat).position.set(1.05, 0.76, 0);
    add(new THREE.BoxGeometry(1.7, 0.012, 0.012), neon).position.set(1.05, 0.785, 0.6);
    for (const x of [0.25, 1.85]) add(new THREE.BoxGeometry(0.04, 0.74, 1.1), deskMat).position.set(x, 0.37, 0);
    add(new THREE.CylinderGeometry(0.2, 0.16, 0.55, 32), deskMat).position.set(-0.38, 0.3, 0);

    add(new THREE.BoxGeometry(0.26, 0.03, 0.6), deskMat).position.set(0.72, 0.8, 0);
    const KEYS = 4 * 12;
    const keys = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.04, 0.015, 0.04), new THREE.MeshBasicMaterial({toneMapped: false}), KEYS);
    const keyBase = new THREE.Color(0x3a2860);
    const keyHot = [new THREE.Color(0x22d3ee), new THREE.Color(0xa855f7), new THREE.Color(0x4ade80)];
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < KEYS; i++) {
      m4.setPosition(0.63 + (i % 4) * 0.055, 0.822, -0.27 + Math.floor(i / 4) * 0.049);
      keys.setMatrixAt(i, m4);
      keys.setColorAt(i, keyBase);
    }
    world.add(keys);

    // --- monitor with live code texture
    const monitor = new THREE.Group();
    monitor.position.set(1.55, 1.22, 0);
    monitor.rotation.y = 0.95;
    world.add(monitor);
    add(new THREE.BoxGeometry(0.06, 0.6, 0.9), deskMat, monitor);
    add(new THREE.CylinderGeometry(0.03, 0.05, 0.42, 16), deskMat, monitor).position.y = -0.42;
    add(new THREE.CylinderGeometry(0.16, 0.18, 0.02, 32), deskMat, monitor).position.y = -0.43;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const screenTex = new THREE.CanvasTexture(canvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const screen = add(new THREE.PlaneGeometry(0.82, 0.52), new THREE.MeshBasicMaterial({
      map: screenTex,
      toneMapped: false
    }), monitor);
    screen.position.x = -0.032;
    screen.rotation.y = -Math.PI / 2;

    const lines: string[] = [];
    let lineIdx = 0, charIdx = 0, lastType = 0;
    const drawScreen = (t: number) => {
      ctx.fillStyle = '#0b0614';
      ctx.fillRect(0, 0, 512, 320);
      ctx.font = 'bold 22px monospace';
      const current = CODE[lineIdx % CODE.length].slice(0, charIdx);
      const visible = [...lines.slice(-10), current];
      visible.forEach((l, i) => {
        const n = lines.length - (visible.length - 1) + i;
        ctx.fillStyle = '#4b3a6b';
        ctx.fillText(String(n + 1).padStart(2, ' '), 12, 34 + i * 26);
        ctx.fillStyle = LINE_COLORS[(n + LINE_COLORS.length * 10) % LINE_COLORS.length];
        ctx.fillText(l, 52, 34 + i * 26);
      });
      if (Math.floor(t * 2) % 2) {
        const y = 34 + (visible.length - 1) * 26;
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(52 + ctx.measureText(current).width + 2, y - 18, 12, 22);
      }
      screenTex.needsUpdate = true;
    };

    // --- creature body (faces +x): leaning chest, narrow waist, ribbed sides, spine spikes
    blob(v(-0.2, 1.0, 0), v(0.18, 0.3, 0.16), -0.45);
    blob(v(-0.32, 0.75, 0), v(0.11, 0.09, 0.11));
    blob(v(-0.38, 0.62, 0), v(0.16, 0.1, 0.16)); // pelvis
    for (let i = 0; i < 4; i++) {
      const rib = add(new THREE.TorusGeometry(0.165 - i * 0.015, 0.012, 12, 40), skin);
      rib.position.set(-0.13 - i * 0.055, 1.12 - i * 0.1, 0);
      rib.rotation.set(Math.PI / 2, 0.45, 0);
    }
    const back = v(-0.9, 0.435, 0);
    for (let i = 0; i < 7; i++) {
      const p = v(-0.06, 1.24, 0).lerp(v(-0.36, 0.7, 0), i / 6).addScaledVector(back, 0.15);
      span(add(cone, skin), p, p.clone().addScaledVector(back, 0.07 - i * 0.006), 0.022);
    }
    for (let i = 0; i < 4; i++) { // dorsal tubes with bioluminescent tips
      const z = (i % 2 ? 1 : -1);
      const tipPos = v(-0.62 + i * 0.03, 1.28 + i * 0.05, z * 0.14);
      span(add(cyl, skin), v(-0.33 + i * 0.03, 1.05 + i * 0.06, z * 0.07), tipPos, 0.035);
      blob(tipPos, v(0.028, 0.028, 0.028), 0, world, glow);
    }
    span(add(cyl, skin), v(-0.06, 1.26, 0), v(0.08, 1.4, 0), 0.07); // neck
    joint(v(-0.06, 1.26, 0), 0.07);
    for (const side of [-1, 1]) joint(v(-0.04, 1.22, side * 0.2), 0.075); // shoulders

    // head: smooth elongated cranium (lathe), hinged jaw, teeth, glowing sensor slits
    const head = new THREE.Group();
    head.position.set(0.1, 1.42, 0);
    world.add(head);
    const profile = [[0, 0], [0.05, 0.012], [0.085, 0.05], [0.112, 0.12], [0.132, 0.22], [0.145, 0.32],
      [0.14, 0.42], [0.122, 0.52], [0.094, 0.62], [0.058, 0.71], [0.022, 0.78], [0, 0.8]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const cranium = add(new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(48), 48), skin, head);
    cranium.position.set(0.32, -0.04, 0);
    cranium.rotation.z = Math.PI / 2 - 0.38; // lathe axis points back and up
    cranium.scale.z = 0.8;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const d = 0.28 + i * 0.08;
        blob(v(0.32 - d * 0.929, -0.04 + d * 0.371 - 0.02, side * (0.112 - i * 0.004)),
          v(0.03, 0.007, 0.006), -0.38, head, glow);
      }
    }
    blob(v(0.14, -0.1, 0), v(0.14, 0.035, 0.065), 0, head, mouth);
    for (let i = 0; i < 11; i++) {
      const a = -1.25 + i * 0.25;
      const tooth = add(cone, bone, head);
      tooth.position.set(0.16 + 0.11 * Math.cos(a), -0.1, 0.065 * Math.sin(a));
      tooth.scale.set(0.009, 0.04, 0.009);
      tooth.rotation.x = Math.PI;
    }
    const jaw = new THREE.Group();
    jaw.position.set(0.04, -0.09, 0);
    head.add(jaw);
    blob(v(0.12, -0.03, 0), v(0.15, 0.032, 0.07), 0.08, jaw);
    for (let i = 0; i < 9; i++) {
      const a = -1.1 + i * 0.275;
      const tooth = add(cone, bone, jaw);
      tooth.position.set(0.11 + 0.1 * Math.cos(a), 0.005, 0.058 * Math.sin(a));
      tooth.scale.set(0.008, 0.03, 0.008);
    }

    // limbs: meshes re-spanned every frame, joints hidden under spheres
    const limb = (geo: THREE.BufferGeometry = cyl, mat: THREE.Material = skin) => add(geo, mat);
    const hands = [-1, 1].map((side) => ({
      side,
      upper: limb(), fore: limb(), elbow: joint(v(0, 0, 0), 0.05),
      palm: blob(v(0, 0, 0), v(0.06, 0.025, 0.045)),
      fingers: [0, 1, 2].map(() => ({prox: limb(), knuckle: joint(v(0, 0, 0), 0.014), claw: limb(cone, bone)})),
    }));
    for (const side of [-1, 1]) { // digitigrade legs: hip -> knee -> ankle -> foot
      const hip = v(-0.36, 0.64, side * 0.12), knee = v(0.02, 0.6, side * 0.2);
      const ankle = v(-0.1, 0.2, side * 0.22), foot = v(-0.02, 0.03, side * 0.22);
      span(limb(), hip, knee, 0.08);
      span(limb(), knee, ankle, 0.05);
      span(limb(), ankle, foot, 0.035);
      joint(knee, 0.065);
      joint(ankle, 0.04);
      for (const dz of [-0.04, 0, 0.04]) span(limb(cone, bone), foot, foot.clone().add(v(0.14, -0.02, dz)), 0.02);
    }
    const TAIL = 14;
    const tail = Array.from({length: TAIL}, () => limb());
    const tailJoints = Array.from({length: TAIL}, () => joint());
    const blade = limb(cone, bone);

    // --- particles
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(90 * 3);
    for (let i = 0; i < pPos.length; i += 3) {
      pPos[i] = Math.random() * 4 - 1.8;
      pPos[i + 1] = Math.random() * 2.6;
      pPos[i + 2] = Math.random() * 2 - 1.2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
      color: 0x67e8f9, size: 0.025, transparent: true, opacity: 0.7,
    }));
    world.add(particles);

    world.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
    });
    floor.castShadow = false;

    // --- camera: page scroll pans from wide shot to over-the-shoulder; drag orbits; hover parallax
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const view = {s: 0, sTarget: 0, yaw: 0, pitch: 0};
    const pointer = {x: 0, y: 0};
    const look = new THREE.Vector3();
    const T0 = v(0.5, 1.0, 0), T1 = v(1.1, 1.15, 0);
    const updateCamera = (t: number) => {
      view.s += (view.sTarget - view.s) * (reduced ? 1 : 0.08);
      const e = view.s * view.s * (3 - 2 * view.s);
      const az = lerp(0.03, -0.75, e) + view.yaw + pointer.x * 0.12 + Math.sin(t * 0.3) * 0.05;
      const el = clamp(lerp(0.1, 0.22, e) + view.pitch - pointer.y * 0.05, -0.05, 1.2);
      const rad = lerp(4.9, 2.7, e);
      look.lerpVectors(T0, T1, e);
      camera.position.set(
        look.x + rad * Math.sin(az) * Math.cos(el), look.y + rad * Math.sin(el), look.z + rad * Math.cos(az) * Math.cos(el));
      camera.lookAt(look);
    };

    // --- animation
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), off = new THREE.Vector3();
    const base = new THREE.Vector3(), knuckle = new THREE.Vector3(), tip = new THREE.Vector3();
    const bladeTip = new THREE.Vector3(), col = new THREE.Color();
    const pts = Array.from({length: TAIL + 1}, () => new THREE.Vector3());
    const tick = (t: number) => {
      // head bob, breathing, periodic hiss
      const cycle = t % 8;
      const hiss = cycle > 7 ? Math.sin((cycle - 7) * Math.PI) : 0;
      head.rotation.z = -0.1 + Math.sin(t * 1.3) * 0.04 + hiss * 0.15;
      head.position.y = 1.42 + Math.sin(t * 2.6) * 0.008;
      jaw.rotation.z = -0.04 - hiss * 0.45 - Math.max(0, Math.sin(t * 0.9)) * 0.05;
      glow.emissiveIntensity = 2 + Math.sin(t * 2) * 0.8 + hiss * 2;

      hands.forEach(({side, upper, fore, elbow, palm, fingers}) => {
        const phase = side * 1.7;
        const shoulder = a.set(-0.04, 1.22, side * 0.2);
        const wrist = b.set(0.6, 0.88 + Math.max(0, Math.sin(t * 9 + phase)) * 0.025, side * 0.15);
        const e = c.addVectors(shoulder, wrist).multiplyScalar(0.5).add(off.set(-0.06, -0.2, side * 0.12));
        span(upper, shoulder, e, 0.05);
        span(fore, e, wrist, 0.04);
        elbow.position.copy(e);
        palm.position.copy(wrist).add(off.set(0.03, -0.01, 0));
        fingers.forEach((f, j) => {
          const tap = Math.max(0, Math.sin(t * 14 + j * 2.1 + phase)) ** 3 * 0.035;
          base.copy(palm.position).add(off.set(0.04, 0, (j - 1) * 0.03));
          knuckle.copy(base).add(off.set(0.06, 0.02 - tap * 0.3, (j - 1) * 0.012));
          tip.copy(knuckle).add(off.set(0.06, -0.07 - tap, 0));
          span(f.prox, base, knuckle, 0.012);
          f.knuckle.position.copy(knuckle);
          span(f.claw, knuckle, tip, 0.01);
        });
      });

      for (let i = 0; i <= TAIL; i++) {
        const k = i / TAIL;
        pts[i].set(-0.5 - k * 0.9, 0.58 - Math.sin(k * Math.PI) * 0.45 + k * k * 0.5,
          Math.sin(t * 1.4 - i * 0.45) * 0.25 * k);
      }
      for (let i = 0; i < TAIL; i++) {
        const r = 0.055 * (1 - i / TAIL) + 0.01;
        span(tail[i], pts[i], pts[i + 1], r);
        tailJoints[i].position.copy(pts[i]);
        tailJoints[i].scale.setScalar(r * 0.95);
      }
      span(blade, pts[TAIL], bladeTip.subVectors(pts[TAIL], pts[TAIL - 1]).multiplyScalar(1.6).add(pts[TAIL]), 0.03);

      // key flashes decay toward base; new key lights while typing
      for (let i = 0; i < KEYS; i++) {
        keys.getColorAt(i, col);
        keys.setColorAt(i, col.lerp(keyBase, 0.12));
      }
      if (Math.random() < 0.35) keys.setColorAt(Math.floor(Math.random() * KEYS), keyHot[Math.floor(Math.random() * 3)]);
      keys.instanceColor!.needsUpdate = true;

      if (t - lastType > 0.06) {
        lastType = t;
        if (++charIdx > CODE[lineIdx % CODE.length].length) {
          lines.push(CODE[lineIdx++ % CODE.length]);
          charIdx = 0;
        }
      }
      drawScreen(t);
      screenLight.intensity = 3.5 + Math.sin(t * 20) * 0.3;

      particles.rotation.y = t * 0.03;
      updateCamera(t);
      renderer.render(scene, camera);
    };
    const staticFrame = () => {
      updateCamera(2);
      renderer.render(scene, camera);
    };

    const resize = () => {
      const {clientWidth: w, clientHeight: h} = mount;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (reduced) staticFrame();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    const onScroll = () => {
      const r = mount.getBoundingClientRect();
      const center = (r.top + r.height / 2) / window.innerHeight;
      view.sTarget = clamp((0.55 - center) / 0.55, 0, 1);
      if (reduced) staticFrame();
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});

    const onPointer = (e: PointerEvent) => {
      const r = mount.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer);

    let drag: { x: number, y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      drag = {x: e.clientX, y: e.clientY};
      mount.setPointerCapture(e.pointerId);
      mount.style.cursor = 'grabbing';
    };
    const onDrag = (e: PointerEvent) => {
      if (!drag) return;
      view.yaw = clamp(view.yaw - (e.clientX - drag.x) * 0.006, -1.4, 1.4);
      view.pitch = clamp(view.pitch + (e.clientY - drag.y) * 0.004, -0.15, 0.9);
      drag = {x: e.clientX, y: e.clientY};
      if (reduced) staticFrame();
    };
    const onUp = () => {
      drag = null;
      mount.style.cursor = 'grab';
    };
    mount.addEventListener('pointerdown', onDown);
    mount.addEventListener('pointermove', onDrag);
    mount.addEventListener('pointerup', onUp);
    mount.addEventListener('pointercancel', onUp);

    const t0 = performance.now();
    const start = () => renderer.setAnimationLoop(() => tick((performance.now() - t0) / 1000));
    const io = new IntersectionObserver(([entry]) => {
      if (reduced) return;
      if (entry.isIntersecting) start();
      else renderer.setAnimationLoop(null);
    });
    if (reduced) tick(2);
    else io.observe(mount);

    return () => {
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointer);
      mount.removeEventListener('pointerdown', onDown);
      mount.removeEventListener('pointermove', onDrag);
      mount.removeEventListener('pointerup', onUp);
      mount.removeEventListener('pointercancel', onUp);
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
        }
      });
      screenTex.dispose();
      ridges.dispose();
      envTex.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  if (failed) return <div className="text-7xl sm:text-8xl md:text-9xl">👽</div>;
  return (
    <div ref={mountRef} className="absolute inset-0 cursor-grab touch-pan-y" role="img"
         aria-label="3D alien creature typing on a computer. Drag to rotate, scroll to pan the camera."/>
  );
}
