import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';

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

// Stretch a unit Y-aligned mesh so it spans a -> b with radius r.
const tmp = new THREE.Vector3();

function span(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  tmp.subVectors(b, a);
  const len = tmp.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(r, len, r);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len));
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
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0.6, 1.5, 4.9);
    camera.lookAt(0.5, 1.0, 0);

    // --- lights: purple rim, cyan fill, green screen glow
    scene.add(new THREE.HemisphereLight(0x6b4fa8, 0x0a0612, 0.8));
    const rim = new THREE.DirectionalLight(0xa855f7, 4);
    rim.position.set(-3, 3, -2);
    const fill = new THREE.DirectionalLight(0x22d3ee, 1.3);
    fill.position.set(-1, 2, 4);
    const screenLight = new THREE.PointLight(0x4ade80, 4, 3.5);
    screenLight.position.set(1.25, 1.25, 0.2);
    scene.add(rim, fill, screenLight);

    // --- materials & shared unit geometries
    const skin = new THREE.MeshPhysicalMaterial({
      color: 0x140b20, roughness: 0.35, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12,
    });
    const bone = new THREE.MeshStandardMaterial({color: 0xcfd0e0, metalness: 0.6, roughness: 0.3});
    const deskMat = new THREE.MeshStandardMaterial({color: 0x1e1333, roughness: 0.8});
    const neon = new THREE.MeshBasicMaterial({color: 0xa855f7});
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const cyl = new THREE.CylinderGeometry(0.6, 1, 1, 8); // tapers toward b
    const cone = new THREE.ConeGeometry(1, 1, 6);

    const world = new THREE.Group();
    scene.add(world);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = world) => {
      const m = new THREE.Mesh(geo, mat);
      parent.add(m);
      return m;
    };
    const blob = (pos: THREE.Vector3, scale: THREE.Vector3, rotZ = 0, parent: THREE.Object3D = world) => {
      const m = add(sphere, skin, parent);
      m.position.copy(pos);
      m.scale.copy(scale);
      m.rotation.z = rotZ;
      return m;
    };

    // --- desk, keyboard, stool
    add(new THREE.BoxGeometry(1.7, 0.05, 1.2), deskMat).position.set(1.05, 0.76, 0);
    add(new THREE.BoxGeometry(1.7, 0.012, 0.012), neon).position.set(1.05, 0.785, 0.6);
    add(new THREE.CylinderGeometry(0.2, 0.16, 0.55, 12), deskMat).position.set(-0.38, 0.3, 0);

    add(new THREE.BoxGeometry(0.26, 0.03, 0.6), deskMat).position.set(0.72, 0.8, 0);
    const KEYS = 4 * 12;
    const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.015, 0.04), new THREE.MeshBasicMaterial(), KEYS);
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
    add(new THREE.CylinderGeometry(0.03, 0.08, 0.42, 8), deskMat, monitor).position.y = -0.42;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const screenTex = new THREE.CanvasTexture(canvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const screen = add(new THREE.PlaneGeometry(0.82, 0.52), new THREE.MeshBasicMaterial({map: screenTex}), monitor);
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

    // --- xenomorph body (faces +x)
    const torso = blob(v(-0.22, 0.98, 0), v(0.19, 0.36, 0.17), -0.45);
    for (let i = 0; i < 3; i++) {
      const rib = add(new THREE.TorusGeometry(0.17 - i * 0.015, 0.014, 6, 18), skin);
      rib.position.set(-0.13 - i * 0.07, 1.12 - i * 0.12, 0);
      rib.rotation.set(Math.PI / 2, 0.45, 0);
    }
    for (let i = 0; i < 4; i++) { // dorsal tubes
      const tube = add(cyl, skin);
      span(tube, v(-0.33 + i * 0.03, 1.05 + i * 0.06, (i % 2 ? 1 : -1) * 0.07),
        v(-0.62 + i * 0.03, 1.28 + i * 0.05, (i % 2 ? 1 : -1) * 0.14), 0.035);
    }
    blob(v(-0.36, 0.64, 0), v(0.17, 0.11, 0.17)); // pelvis
    span(add(cyl, skin), v(-0.04, 1.28, 0), v(0.1, 1.42, 0), 0.06); // neck

    // head: dome swept back, snout, hinged jaw, teeth, inner jaw
    const head = new THREE.Group();
    head.position.set(0.1, 1.42, 0);
    world.add(head);
    blob(v(-0.22, 0.1, 0), v(0.48, 0.16, 0.16), -0.38, head);
    blob(v(0.17, -0.02, 0), v(0.22, 0.1, 0.11), -0.18, head);
    const jaw = new THREE.Group();
    jaw.position.set(0.02, -0.08, 0);
    head.add(jaw);
    blob(v(0.15, -0.02, 0), v(0.17, 0.04, 0.085), 0, jaw);
    for (let i = 0; i < 9; i++) {
      const a = -1.1 + i * 0.275;
      const tooth = add(cone, bone, head);
      tooth.position.set(0.22 + 0.14 * Math.cos(a), -0.1, 0.085 * Math.sin(a));
      tooth.scale.set(0.011, 0.045, 0.011);
      tooth.rotation.x = Math.PI;
    }
    const innerJaw = add(new THREE.CylinderGeometry(0.022, 0.026, 0.14, 8), skin, head);
    innerJaw.rotation.z = -Math.PI / 2;
    const innerTeeth = add(cone, bone, innerJaw);
    innerTeeth.scale.set(0.024, 0.03, 0.024);
    innerTeeth.position.y = 0.08;

    // limbs: meshes re-spanned every frame
    const limb = (geo: THREE.BufferGeometry = cyl, mat: THREE.Material = skin) => add(geo, mat);
    const hands = [-1, 1].map((side) => ({
      side,
      upper: limb(), fore: limb(), elbow: blob(v(0, 0, 0), v(0.045, 0.045, 0.045)),
      palm: blob(v(0, 0, 0), v(0.06, 0.025, 0.045)),
      fingers: [0, 1, 2].map(() => [limb(), limb(cone)]),
    }));
    const legs = [-1, 1].map((side) => {
      const hip = v(-0.36, 0.64, side * 0.12), knee = v(0.02, 0.62, side * 0.2), foot = v(-0.04, 0.04, side * 0.22);
      span(limb(), hip, knee, 0.075);
      span(limb(), knee, foot, 0.05);
      blob(knee, v(0.06, 0.06, 0.06));
      return foot;
    });
    legs.forEach((f) => span(limb(cone), f, f.clone().add(v(0.16, -0.02, 0)), 0.035));
    const TAIL = 12;
    const tail = Array.from({length: TAIL}, () => limb());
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

    // --- animation
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const bladeTip = new THREE.Vector3(), col = new THREE.Color();
    const pts = Array.from({length: TAIL + 1}, () => new THREE.Vector3());
    const pointer = {x: 0, y: 0};
    const tick = (t: number) => {
      // head bob + periodic inner-jaw strike
      const cycle = t % 7;
      const strike = cycle > 6 ? Math.sin((cycle - 6) * Math.PI) : 0;
      head.rotation.z = -0.12 + Math.sin(t * 1.3) * 0.04 + strike * 0.12;
      head.position.y = 1.42 + Math.sin(t * 2.6) * 0.008;
      jaw.rotation.z = -0.05 - strike * 0.35 - Math.max(0, Math.sin(t * 0.9)) * 0.06;
      innerJaw.position.set(0.16 + strike * 0.26, -0.09, 0);
      torso.scale.y = 0.36 + Math.sin(t * 2) * 0.008;

      hands.forEach(({side, upper, fore, elbow, palm, fingers}) => {
        const phase = side * 1.7;
        const shoulder = a.set(-0.04, 1.22, side * 0.2);
        const wrist = b.set(0.6, 0.88 + Math.max(0, Math.sin(t * 9 + phase)) * 0.025, side * 0.15);
        const e = c.addVectors(shoulder, wrist).multiplyScalar(0.5).add(tmp.set(-0.06, -0.2, side * 0.12));
        span(upper, shoulder, e, 0.05);
        span(fore, e, wrist, 0.04);
        elbow.position.copy(e);
        palm.position.copy(wrist).add(tmp.set(0.03, -0.01, 0));
        fingers.forEach(([prox, claw], j) => {
          const tap = Math.max(0, Math.sin(t * 14 + j * 2.1 + phase)) ** 3 * 0.035;
          const base = palm.position.clone().add(tmp.set(0.04, 0, (j - 1) * 0.03));
          const knuckle = base.clone().add(tmp.set(0.06, 0.02 - tap * 0.3, (j - 1) * 0.012));
          const tip = knuckle.clone().add(tmp.set(0.06, -0.07 - tap, 0));
          span(prox, base, knuckle, 0.012);
          span(claw, knuckle, tip, 0.01);
        });
      });

      for (let i = 0; i <= TAIL; i++) {
        const k = i / TAIL;
        pts[i].set(-0.5 - k * 0.9, 0.58 - Math.sin(k * Math.PI) * 0.45 + k * k * 0.5,
          Math.sin(t * 1.4 - i * 0.45) * 0.25 * k);
      }
      for (let i = 0; i < TAIL; i++) span(tail[i], pts[i], pts[i + 1], 0.055 * (1 - i / TAIL) + 0.01);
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
      world.rotation.y += (pointer.x * 0.4 + Math.sin(t * 0.3) * 0.08 - world.rotation.y) * 0.05;
      world.rotation.x += (pointer.y * 0.1 - world.rotation.x) * 0.05;
      renderer.render(scene, camera);
    };

    const resize = () => {
      const {clientWidth: w, clientHeight: h} = mount;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    const onPointer = (e: PointerEvent) => {
      const r = mount.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer);

    const t0 = performance.now();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      window.removeEventListener('pointermove', onPointer);
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
        }
      });
      screenTex.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  if (failed) return <div className="text-7xl sm:text-8xl md:text-9xl">👽</div>;
  return <div ref={mountRef} className="absolute inset-0" aria-label="3D xenomorph typing on a computer" role="img"/>;
}
