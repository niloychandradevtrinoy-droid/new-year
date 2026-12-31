// Characters: zero-GC IK cyclist, spotted deer, full Royal Bengal Tiger, river boat, Fire Falcon & Unicorn
import * as THREE from "three";
import { mulberry32, clamp, smoothstep, lerp } from "./util.js";

const UP = new THREE.Vector3(0, 1, 0);

// Pre-allocated module-level scratch vectors for zero-GC per-frame IK & limb placement
const _dir = new THREE.Vector3();
const _d = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _ikOut = new THREE.Vector3();

function placeLimb(mesh, a, b) {
  _dir.subVectors(b, a);
  const len = _dir.length() || 1e-5;
  mesh.position.copy(a).addScaledVector(_dir, 0.5);
  _dir.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(UP, _dir);
  mesh.scale.set(1, len / mesh.userData.len, 1);
}

function tube(a, b, r, mat) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.userData.len = len;
  placeLimb(m, a, b);
  m.castShadow = true;
  return m;
}

function limb(r1, r2, len, mat) {
  const g = new THREE.CapsuleGeometry((r1 + r2) / 2, len, 4, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / len + 0.5;
    const k = THREE.MathUtils.lerp(r2, r1, THREE.MathUtils.clamp(t, 0, 1)) / ((r1 + r2) / 2);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.userData.len = len;
  m.castShadow = true;
  return m;
}

// Zero-allocation two-bone IK; writes result into out
function solveIK(a, c, l1, l2, pole, out = _ikOut) {
  _d.subVectors(c, a);
  let dist = _d.length();
  dist = Math.min(Math.max(dist, 1e-4), l1 + l2 - 1e-4);
  _d.multiplyScalar(1 / Math.max(_d.length(), 1e-4));
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const y = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const pd = pole.dot(_d);
  _bend.copy(pole).addScaledVector(_d, -pd).normalize();
  return out.copy(a).addScaledVector(_d, x).addScaledVector(_bend, y);
}

/* ------------------------------------------------------------------ */
/*  CYCLIST (zero-GC per-frame IK)                                     */
/* ------------------------------------------------------------------ */
export function createCyclist(scene) {
  const root = new THREE.Group(); // local +x = forward
  const lean = new THREE.Group();
  root.add(lean);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0.6, roughness: 0.35 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 1, roughness: 0.18 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.55 });

  const R = 0.34;
  const rearHub = new THREE.Vector3(-0.53, R, 0);
  const frontHub = new THREE.Vector3(0.55, R, 0);
  const BB = new THREE.Vector3(0, 0.31, 0);
  const seatC = new THREE.Vector3(-0.13, 0.86, 0);
  const headTop = new THREE.Vector3(0.41, 0.93, 0);
  const headBot = new THREE.Vector3(0.46, 0.73, 0);

  function wheel() {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 0.022, 0.024, 8, 36), rubber);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.011, 6, 36), chrome);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), chrome);
    hub.rotation.x = Math.PI / 2;
    const sp = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const side = i % 2 ? 0.03 : -0.03;
      sp.push(0, 0, side, Math.cos(a) * (R - 0.055), Math.sin(a) * (R - 0.055), 0);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    const spokes = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x9aa2aa }));
    w.add(tyre, rim, hub, spokes);
    return w;
  }
  const wheelR = wheel();
  wheelR.position.copy(rearHub);
  const wheelF = wheel();
  const fork = new THREE.Group();
  fork.position.copy(headBot);
  wheelF.position.copy(frontHub).sub(headBot);
  fork.add(wheelF);
  lean.add(wheelR, fork);

  const r = 0.017;
  [[seatC, BB], [BB, headBot], [seatC, headTop], [headTop, headBot]].forEach(([a, b]) => lean.add(tube(a, b, r, frameMat)));
  [-0.055, 0.055].forEach((z) => {
    lean.add(tube(BB.clone().setZ(z * 0.6), rearHub.clone().setZ(z), 0.011, frameMat));
    lean.add(tube(seatC.clone().setZ(z * 0.4), rearHub.clone().setZ(z), 0.01, frameMat));
    fork.add(tube(new THREE.Vector3(0, 0, z * 0.5), frontHub.clone().sub(headBot).setZ(z), 0.012, frameMat));
  });

  const guardGeo = new THREE.TorusGeometry(R + 0.03, 0.022, 4, 24, Math.PI * 0.75);
  const guardR = new THREE.Mesh(guardGeo, frameMat);
  guardR.position.copy(rearHub);
  guardR.rotation.z = Math.PI * 0.12;
  guardR.scale.z = 2.2;
  lean.add(guardR);
  const guardF = new THREE.Mesh(guardGeo, frameMat);
  guardF.position.copy(frontHub).sub(headBot);
  guardF.rotation.z = Math.PI * 0.12;
  guardF.scale.z = 2.2;
  fork.add(guardF);

  const stemTop = new THREE.Vector3(0.39, 1.03, 0).sub(headBot);
  fork.add(tube(headTop.clone().sub(headBot), stemTop, 0.014, chrome));
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.27, 1.02, -0.29),
    new THREE.Vector3(0.38, 1.03, -0.21),
    new THREE.Vector3(0.40, 1.03, 0),
    new THREE.Vector3(0.38, 1.03, 0.21),
    new THREE.Vector3(0.27, 1.02, 0.29),
  ].map((v) => v.sub(headBot)));
  fork.add(new THREE.Mesh(new THREE.TubeGeometry(barCurve, 20, 0.012, 6), chrome));
  [-1, 1].forEach((s) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), rubber);
    grip.position.set(0.255, 1.02, s * 0.31).sub(headBot);
    grip.rotation.x = Math.PI / 2;
    fork.add(grip);
  });

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
  bell.position.set(0.33, 1.05, -0.2).sub(headBot);
  fork.add(bell);

  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 10), chrome);
  lampBody.rotation.z = Math.PI / 2;
  lampBody.position.set(0.5, 0.86, 0).sub(headBot);
  fork.add(lampBody);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 14), lensMat);
  lens.rotation.y = Math.PI / 2;
  lens.position.set(0.536, 0.86, 0).sub(headBot);
  fork.add(lens);
  const headlight = new THREE.SpotLight(0xfff0d0, 0, 38, 0.42, 0.55, 1.6);
  headlight.position.copy(lens.position);
  headlight.visible = false;
  const hlTarget = new THREE.Object3D();
  hlTarget.position.set(6, -0.75, 0).add(lens.position);
  fork.add(headlight, hlTarget);
  headlight.target = hlTarget;

  lean.add(tube(seatC, new THREE.Vector3(-0.15, 0.95, 0), 0.013, chrome));
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), leather);
  saddle.scale.set(1.5, 0.35, 0.95);
  saddle.position.set(-0.16, 0.975, 0);
  saddle.castShadow = true;
  lean.add(saddle);

  // Rear carrier + gift box
  [-0.09, 0.09].forEach((z) => lean.add(tube(new THREE.Vector3(-0.2, 0.86, z), new THREE.Vector3(-0.72, 0.8, z), 0.008, chrome)));
  lean.add(tube(new THREE.Vector3(-0.72, 0.8, 0.09), rearHub.clone().setZ(0.07), 0.007, chrome));
  lean.add(tube(new THREE.Vector3(-0.72, 0.8, -0.09), rearHub.clone().setZ(-0.07), 0.007, chrome));
  const gift = new THREE.Group();
  const giftBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.3), new THREE.MeshStandardMaterial({ color: 0x8e1022, roughness: 0.5 }));
  giftBox.castShadow = true;
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xd4a73a, metalness: 0.7, roughness: 0.3 });
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.27, 0.05), ribMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.27, 0.31), ribMat);
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.04, 0.012, 24, 6), ribMat);
  knot.position.y = 0.15;
  gift.add(giftBox, rib1, rib2, knot);
  gift.position.set(-0.5, 0.95, 0);
  lean.add(gift);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.06), new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1010, emissiveIntensity: 1.5 }));
  tail.position.set(-0.79, 0.62, 0);
  lean.add(tail);

  const crank = new THREE.Group();
  crank.position.copy(BB);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 24), chrome);
  ring.position.z = 0.07;
  crank.add(ring);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.012), chrome);
  armR.geometry.translate(0.085, 0, 0);
  armR.position.z = 0.085;
  const armL = armR.clone();
  armL.position.z = -0.085;
  armL.rotation.z = Math.PI;
  crank.add(armR, armL);
  lean.add(crank);

  const chainPts = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const c = Math.cos(a);
    const x = c > 0 ? BB.x + c * 0.1 : rearHub.x + c * 0.05;
    const y = c > 0 ? BB.y + Math.sin(a) * 0.1 : rearHub.y + Math.sin(a) * 0.05;
    chainPts.push(new THREE.Vector3(x, y, 0.07));
  }
  lean.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(chainPts), new THREE.LineBasicMaterial({ color: 0x555555 })));

  const pedalGeo = new THREE.BoxGeometry(0.1, 0.02, 0.07);
  const pedalR = new THREE.Mesh(pedalGeo, rubber);
  const pedalL = new THREE.Mesh(pedalGeo, rubber);
  lean.add(pedalR, pedalL);

  /* -------------------- RIDER -------------------- */
  const skin = new THREE.MeshStandardMaterial({ color: 0x8d5a3b, roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x22283a, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x0e0b0a, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.6 });
  const gamchhaMat = new THREE.MeshStandardMaterial({ color: 0xa3222a, roughness: 0.9 });

  const rider = new THREE.Group();
  lean.add(rider);
  const hip = new THREE.Vector3(-0.14, 1.03, 0);
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.16, 4, 10), pants);
  pelvis.rotation.x = Math.PI / 2;
  pelvis.position.copy(hip);
  pelvis.castShadow = true;
  rider.add(pelvis);

  const torso = new THREE.Group();
  torso.position.copy(hip);
  rider.add(torso);
  const torsoTilt = 0.62;
  torso.rotation.z = -torsoTilt;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.32, 6, 12), shirt);
  chest.scale.set(0.78, 1, 1.12);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torso.add(chest);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.035, 8, 16), gamchhaMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.55;
  torso.add(scarf);

  // Lightweight 6-segment fluttering gamchha tail (no per-frame computeVertexNormals)
  const scarfTailGeo = new THREE.PlaneGeometry(0.55, 0.14, 6, 1);
  scarfTailGeo.translate(-0.275, 0, 0);
  const scarfTail = new THREE.Mesh(
    scarfTailGeo,
    new THREE.MeshStandardMaterial({ color: 0xb8242e, roughness: 0.85, side: THREE.DoubleSide })
  );
  scarfTail.position.set(-0.07, 0.54, 0.04);
  torso.add(scarfTail);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 8), skin);
  neck.position.y = 0.6;
  torso.add(neck);
  const headG = new THREE.Group();
  headG.position.y = 0.72;
  headG.rotation.z = torsoTilt * 0.75;
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), skin);
  head.scale.set(1.0, 1.12, 0.92);
  head.castShadow = true;
  headG.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  hair.scale.set(1.04, 1.12, 0.96);
  hair.position.set(-0.012, 0.012, 0);
  hair.rotation.z = 0.25;
  headG.add(hair);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 6), skin);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(0.105, -0.01, 0);
  headG.add(nose);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skin);
    ear.scale.set(0.6, 1, 0.5);
    ear.position.set(-0.005, 0, s * 0.098);
    headG.add(ear);
  });

  const L1 = 0.46, L2 = 0.47;
  const A1 = 0.29, A2 = 0.28;
  const legs = [-1, 1].map((s) => ({
    side: s,
    thigh: limb(0.075, 0.058, L1, pants),
    shin: limb(0.055, 0.042, L2, pants),
    foot: new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.09), shoeMat),
  }));
  legs.forEach((l) => {
    l.foot.castShadow = true;
    rider.add(l.thigh, l.shin, l.foot);
  });
  const arms = [-1, 1].map((s) => ({
    side: s,
    upper: limb(0.05, 0.042, A1, shirt),
    fore: limb(0.04, 0.032, A2, skin),
    hand: new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), skin),
  }));
  arms.forEach((a) => rider.add(a.upper, a.fore, a.hand));

  scene.add(root);

  // Pre-allocated scratch vectors for zero-GC update()
  const tmpHip = new THREE.Vector3();
  const tmpAnkle = new THREE.Vector3();
  const tmpKnee = new THREE.Vector3();
  const tmpShoulder = new THREE.Vector3();
  const tmpGrip = new THREE.Vector3();
  const tmpWave = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();
  const tmpElbowPole = new THREE.Vector3();
  const pRight = new THREE.Vector3();
  const pLeft = new THREE.Vector3();
  const legPole = new THREE.Vector3(1, 0.35, 0).normalize();
  const gripBaseLocal = [
    new THREE.Vector3(0.255, 1.02, -0.3).sub(headBot),
    new THREE.Vector3(0.255, 1.02, 0.3).sub(headBot),
  ];

  const state = { crankAngle: 0, wheelAngle: 0, steer: 0, lightOn: 0, bob: 0, lookYaw: 0, lookPitch: 0, wave: 0, humming: 0, time: 0 };

  function update(dist, speed, dt) {
    state.time += dt;
    state.wheelAngle -= dist / R;
    state.crankAngle -= dist / (R * 2.4);
    wheelR.rotation.z = state.wheelAngle;
    wheelF.rotation.z = state.wheelAngle;
    crank.rotation.z = state.crankAngle;
    fork.rotation.y = state.steer;

    const pr = 0.17;
    const ca = Math.cos(state.crankAngle) * pr;
    const sa = Math.sin(state.crankAngle) * pr;
    pRight.set(BB.x + ca, BB.y + sa, 0.13);
    pLeft.set(BB.x - ca, BB.y - sa, -0.13);
    pedalR.position.copy(pRight);
    pedalL.position.copy(pLeft);

    const effort = THREE.MathUtils.clamp(speed / 6, 0, 1);
    const bob = Math.abs(Math.sin(state.crankAngle)) * 0.015 * effort;
    rider.position.y = bob;
    torso.rotation.x = Math.sin(state.crankAngle) * 0.038 * effort + Math.sin(state.time * 4.5) * 0.025 * state.humming;

    headG.rotation.y += (state.lookYaw - headG.rotation.y) * Math.min(1, dt * 4.5);
    const targetPitch = torsoTilt * 0.75 + state.lookPitch + Math.sin(state.time * 5.2) * 0.05 * state.humming;
    headG.rotation.z += (targetPitch - headG.rotation.z) * Math.min(1, dt * 4.5);

    const sp = scarfTailGeo.attributes.position;
    const flutter = 0.4 + effort * 1.4;
    for (let i = 0; i < sp.count; i++) {
      const u = Math.abs(sp.getX(i)) / 0.55;
      sp.setZ(i, Math.sin(state.time * (9 + effort * 10) - u * 5.5) * 0.08 * u * flutter);
      sp.setY(i, (i < 7 ? 0.07 : -0.07) + Math.cos(state.time * 7 - u * 4) * 0.035 * u * flutter - (1 - effort) * 0.2 * u);
    }
    sp.needsUpdate = true;

    for (let i = 0; i < 2; i++) {
      const l = legs[i];
      const pedal = i === 1 ? pRight : pLeft;
      tmpHip.set(hip.x, hip.y - 0.04, l.side * 0.095);
      tmpAnkle.set(pedal.x - 0.02, pedal.y + 0.05 - bob, l.side * 0.11);
      solveIK(tmpHip, tmpAnkle, L1, L2, legPole, tmpKnee);
      placeLimb(l.thigh, tmpHip, tmpKnee);
      placeLimb(l.shin, tmpKnee, tmpAnkle);
      l.foot.position.set(pedal.x + 0.03, pedal.y + 0.035 - bob, l.side * 0.115);
      l.foot.rotation.z = -0.15 + Math.sin(state.crankAngle + (i ? 0 : Math.PI)) * 0.15;
    }

    torso.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const a = arms[i];
      tmpShoulder.set(0, 0.5, a.side * 0.17).applyMatrix4(torso.matrix);
      tmpGrip.copy(gripBaseLocal[i]).applyAxisAngle(UP, state.steer).add(headBot);
      tmpGrip.y -= rider.position.y;
      if (a.side === 1 && state.wave > 0.01) {
        tmpWave.set(
          tmpShoulder.x + 0.15 + Math.sin(state.time * 10) * 0.12,
          tmpShoulder.y + 0.36 + Math.cos(state.time * 10) * 0.05,
          tmpShoulder.z + 0.25
        );
        tmpGrip.lerp(tmpWave, state.wave);
      }
      tmpElbowPole.set(-0.4, -1, a.side * 0.7).normalize();
      solveIK(tmpShoulder, tmpGrip, A1, A2, tmpElbowPole, tmpElbow);
      placeLimb(a.upper, tmpShoulder, tmpElbow);
      placeLimb(a.fore, tmpElbow, tmpGrip);
      a.hand.position.copy(tmpGrip);
    }

    const lightActive = state.lightOn > 0.02;
    headlight.visible = lightActive;
    if (lightActive) headlight.intensity = state.lightOn * 55;
    lensMat.emissiveIntensity = state.lightOn * 6;
  }

  update(0, 0, 0);
  return { root, lean, update, state, bell, gift, headlight };
}

/* ------------------------------------------------------------------ */
/*  SPOTTED DEER (chital)                                              */
/* ------------------------------------------------------------------ */
function deerTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "#8a4a22");
  grd.addColorStop(0.65, "#a8622f");
  grd.addColorStop(0.8, "#d9c2a0");
  grd.addColorStop(1, "#efe6d6");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = "rgba(245,235,215,0.85)";
    g.beginPath();
    g.ellipse(Math.random() * 256, 10 + Math.random() * 65, 2 + Math.random() * 2, 1.5 + Math.random() * 1.5, 0, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDeerHerd(scene, positions, heightFn) {
  const rand = mulberry32(77);
  const coat = new THREE.MeshStandardMaterial({
    map: deerTexture(),
    emissive: 0x241206,
    emissiveIntensity: 0.35,
    roughness: 0.82,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.8 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xcdb895, roughness: 0.7 });
  const herd = [];
  const centerPos = new THREE.Vector3();

  positions.forEach((pos, idx) => {
    const g = new THREE.Group();
    const s = 1.15 + rand() * 0.2;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.62, 6, 12), coat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.88;
    body.scale.set(1, 1, 0.82);
    body.castShadow = true;
    g.add(body);
    const neckG = new THREE.Group();
    neckG.position.set(0.38, 1.0, 0);
    g.add(neckG);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 4, 8), coat);
    neck.position.set(0.1, 0.18, 0);
    neck.rotation.z = -0.55;
    neckG.add(neck);
    const headM = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.17, 4, 8), coat);
    headM.position.set(0.28, 0.38, 0);
    headM.rotation.z = -1.25;
    neckG.add(headM);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), dark);
    muzzle.position.set(0.39, 0.33, 0);
    neckG.add(muzzle);
    [-1, 1].forEach((sd) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), coat);
      ear.position.set(0.2, 0.47, sd * 0.06);
      ear.rotation.x = sd * 0.9;
      neckG.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0x332200 }));
      eye.position.set(0.3, 0.42, sd * 0.05);
      neckG.add(eye);
    });
    if (idx === 0) {
      [-1, 1].forEach((sd) => {
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.22, 0.48, sd * 0.04),
          new THREE.Vector3(0.18, 0.7, sd * 0.12),
          new THREE.Vector3(0.1, 0.9, sd * 0.16),
          new THREE.Vector3(0.14, 1.05, sd * 0.12),
        ]);
        neckG.add(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.012, 5), antlerMat));
        const tine = new THREE.CatmullRomCurve3([new THREE.Vector3(0.18, 0.72, sd * 0.12), new THREE.Vector3(0.3, 0.85, sd * 0.14)]);
        neckG.add(new THREE.Mesh(new THREE.TubeGeometry(tine, 4, 0.009, 5), antlerMat));
      });
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xf2ede2 }));
    tail.position.set(-0.52, 0.98, 0);
    tail.rotation.z = 2.4;
    g.add(tail);
    const legs = [];
    [[0.3, 1], [0.3, -1], [-0.32, 1], [-0.32, -1]].forEach(([x, sd]) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.82, sd * 0.1);
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.32, 4, 6), coat);
      up.position.y = -0.2;
      const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.34, 4, 6), coat);
      lo.position.y = -0.56;
      const hoof = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), dark);
      hoof.position.y = -0.76;
      lg.add(up, lo, hoof);
      g.add(lg);
      legs.push(lg);
    });
    g.scale.setScalar(s);
    g.position.copy(pos);
    g.position.y = heightFn(pos.x, pos.z);
    g.rotation.y = rand() * Math.PI * 2;
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    scene.add(g);
    centerPos.add(g.position);
    herd.push({ g, neckG, legs, phase: rand() * 10, state: "graze", runDir: new THREE.Vector3(), t: 0, speed: 0 });
  });
  if (positions.length > 0) centerPos.multiplyScalar(1 / positions.length);

  function triggerRun(awayFromRoad) {
    for (let k = 0; k < herd.length; k++) {
      const d = herd[k];
      if (d.state === "run" || d.state === "gone") continue;
      d.state = "run";
      d.runDir.copy(awayFromRoad(d.g.position));
      d.g.rotation.y = Math.atan2(-d.runDir.z, d.runDir.x);
      d.t = 0;
    }
  }

  function update(dt, time, bikePos, awayFromRoad) {
    for (let k = 0; k < herd.length; k++) {
      const d = herd[k];
      if (!d.g.visible) continue;
      const dist = d.g.position.distanceTo(bikePos);
      if (d.state === "graze") {
        d.neckG.rotation.z = -0.75 + Math.max(0, Math.sin(time * 0.8 + d.phase)) * 0.9;
        if (dist < 28) {
          d.state = "alert";
          d.t = 0;
        }
      } else if (d.state === "alert") {
        d.t += dt;
        d.neckG.rotation.z += (0.18 - d.neckG.rotation.z) * Math.min(1, dt * 5);
        // Gently face the cyclist so they look alive and unmistakable
        const targetYaw = Math.atan2(-(bikePos.z - d.g.position.z), bikePos.x - d.g.position.x);
        d.g.rotation.y += (targetYaw - d.g.rotation.y) * Math.min(1, dt * 1.8);
      } else if (d.state === "run") {
        d.t += dt;
        d.speed = Math.min(7.5, d.speed + dt * 10);
        d.g.position.addScaledVector(d.runDir, d.speed * dt);
        const gait = time * 14 + d.phase;
        for (let i = 0; i < 4; i++) {
          d.legs[i].rotation.z = Math.sin(gait + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.4) * 0.7;
        }
        d.g.position.y += Math.abs(Math.sin(gait)) * 0.02;
        d.neckG.rotation.z = 0.25 + Math.sin(gait) * 0.08;
        if (d.t > 5) {
          d.state = "gone";
          d.g.visible = false;
        }
      }
    }
  }
  return { herd, centerPos, triggerRun, update };
}

/* ------------------------------------------------------------------ */
/*  FULL REALISTIC ROYAL BENGAL TIGER (রয়েল বেঙ্গল টাইগার)             */
/* ------------------------------------------------------------------ */
function makeTigerTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#b85c14");
  grd.addColorStop(0.55, "#dc7a22");
  grd.addColorStop(0.78, "#f0cda0");
  grd.addColorStop(1, "#f7ead6");
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);

  // Subtle fur grain
  const rand = mulberry32(901);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rand() > 0.5 ? "rgba(80,35,8,0.14)" : "rgba(255,220,175,0.14)";
    g.fillRect(rand() * 512, rand() * 256, 3 + rand() * 8, 1.5);
  }

  // Jagged black Bengal stripes
  g.fillStyle = "#120c08";
  for (let x = 12; x < 512; x += 22 + rand() * 14) {
    const w = 6 + rand() * 9;
    const h = 110 + rand() * 115;
    g.beginPath();
    g.moveTo(x, 0);
    g.quadraticCurveTo(x + (rand() - 0.5) * 18, h * 0.45, x + (rand() - 0.5) * 12, h);
    g.lineTo(x + w + (rand() - 0.5) * 10, h * 0.88);
    g.quadraticCurveTo(x + w + (rand() - 0.5) * 16, h * 0.4, x + w, 0);
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTiger(scene, anchorFrame, heightFn) {
  const g = new THREE.Group();
  const furTex = makeTigerTexture();
  const furMat = new THREE.MeshStandardMaterial({
    map: furTex,
    emissive: 0x381905,
    emissiveIntensity: 0.45,
    roughness: 0.78,
    metalness: 0.02,
  });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4e6d0, emissive: 0x22160a, emissiveIntensity: 0.25, roughness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18100c, roughness: 0.7 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x9c4a4a, roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd260,
    emissive: 0xffb020,
    emissiveIntensity: 0.8,
    roughness: 0.15,
  });

  // Start inside cleared pocket already partially visible, prowl right up to road edge!
  const startPos = anchorFrame.pos.clone().addScaledVector(anchorFrame.right, -5.2).addScaledVector(anchorFrame.tan, 8.0);
  const edgePos = anchorFrame.pos.clone().addScaledVector(anchorFrame.right, -2.0).addScaledVector(anchorFrame.tan, 7.5);
  const retreatPos = anchorFrame.pos.clone().addScaledVector(anchorFrame.right, -11.5).addScaledVector(anchorFrame.tan, 10.0);
  startPos.y = heightFn(startPos.x, startPos.z);
  edgePos.y = heightFn(edgePos.x, edgePos.z);
  retreatPos.y = heightFn(retreatPos.x, retreatPos.z);

  const tigerLight = new THREE.PointLight(0xffb56b, 14, 18, 1.8);
  tigerLight.position.set(1.2, 2.1, 0.8);
  tigerLight.visible = false;
  g.add(tigerLight);

  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  // Muscular shoulders & chest
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.44, 6, 14), furMat);
  chest.rotation.z = Math.PI / 2;
  chest.position.set(0.38, 0.84, 0);
  chest.scale.set(1.06, 1.0, 0.86);
  chest.castShadow = true;
  bodyPivot.add(chest);

  // Tapered waist / abdomen
  const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.48, 6, 12), furMat);
  waist.rotation.z = Math.PI / 2;
  waist.position.set(-0.08, 0.81, 0);
  waist.scale.set(0.95, 1.0, 0.8);
  waist.castShadow = true;
  bodyPivot.add(waist);

  // Muscular hindquarters
  const rump = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.34, 6, 12), furMat);
  rump.rotation.z = Math.PI / 2;
  rump.position.set(-0.5, 0.82, 0);
  rump.scale.set(1.0, 1.0, 0.84);
  rump.castShadow = true;
  bodyPivot.add(rump);

  // Pale underside chest ruff
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.72, 4, 10), creamMat);
  belly.rotation.z = Math.PI / 2;
  belly.position.set(0.05, 0.62, 0);
  belly.scale.set(0.55, 1, 0.78);
  bodyPivot.add(belly);

  // Head & neck group
  const neckG = new THREE.Group();
  neckG.position.set(0.68, 0.9, 0);
  bodyPivot.add(neckG);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.32, 10), furMat);
  neck.rotation.z = -1.25;
  neck.position.set(0.12, 0.04, 0);
  neckG.add(neck);

  const headG = new THREE.Group();
  headG.position.set(0.28, 0.08, 0);
  neckG.add(headG);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), furMat);
  skull.scale.set(1.18, 0.94, 1.08);
  skull.castShadow = true;
  headG.add(skull);

  // Cheek ruffs (signature Royal Bengal look)
  [-1, 1].forEach((s) => {
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), creamMat);
    ruff.position.set(-0.02, -0.05, s * 0.17);
    ruff.scale.set(0.9, 0.75, 0.65);
    headG.add(ruff);
  });

  // White muzzle + dark nose
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), creamMat);
  muzzle.position.set(0.2, -0.05, 0);
  muzzle.scale.set(1.15, 0.78, 1.08);
  headG.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), noseMat);
  nose.position.set(0.305, -0.02, 0);
  nose.scale.set(0.7, 0.75, 1.15);
  headG.add(nose);

  // Rounded feline ears (black back with bright white spot)
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), darkMat);
    ear.position.set(-0.06, 0.18, s * 0.155);
    ear.scale.set(0.55, 1.0, 0.9);
    headG.add(ear);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.026, 8), creamMat);
    spot.rotation.y = -Math.PI / 2;
    spot.position.set(-0.1, 0.185, s * 0.155);
    headG.add(spot);
  });

  // Glowing amber eyes (blink naturally)
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeMat);
    e.position.set(0.195, 0.065, s * 0.088);
    e.scale.set(0.85, 0.72, 1.0);
    headG.add(e);
    return e;
  });

  // 4 Articulated 2-segment legs (upper + lower/paw)
  const legDefs = [
    { x: 0.45, z: 0.21, front: true, phase: 0 },
    { x: 0.45, z: -0.21, front: true, phase: Math.PI },
    { x: -0.5, z: 0.2, front: false, phase: Math.PI },
    { x: -0.5, z: -0.2, front: false, phase: 0 },
  ];
  const legs = legDefs.map((d) => {
    const hipG = new THREE.Group();
    hipG.position.set(d.x, 0.72, d.z);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(d.front ? 0.095 : 0.105, 0.28, 5, 10),
      furMat
    );
    upper.position.y = -0.18;
    upper.castShadow = true;
    hipG.add(upper);

    const kneeG = new THREE.Group();
    kneeG.position.set(d.front ? -0.02 : -0.06, -0.35, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.28, 4, 8), furMat);
    lower.position.y = -0.16;
    lower.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), creamMat);
    paw.scale.set(1.35, 0.55, 1.0);
    paw.position.set(0.04, -0.33, 0);
    kneeG.add(lower, paw);
    hipG.add(kneeG);
    bodyPivot.add(hipG);
    return { hipG, kneeG, front: d.front, phase: d.phase };
  });

  // 3-segment curving striped tail
  const tailSegs = [];
  let tailParent = bodyPivot;
  for (let i = 0; i < 3; i++) {
    const tg = new THREE.Group();
    tg.position.set(i === 0 ? -0.78 : -0.32, i === 0 ? 0.82 : 0, 0);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036 - i * 0.007, 0.048 - i * 0.008, 0.34, 8),
      i === 2 ? darkMat : furMat
    );
    seg.rotation.z = Math.PI / 2;
    seg.position.set(-0.16, 0, 0);
    tg.add(seg);
    tailParent.add(tg);
    tailSegs.push(tg);
    tailParent = tg;
  }

  g.position.copy(startPos);
  g.scale.setScalar(1.28);
  scene.add(g);

  const st = { glow: 0, target: 0, retreating: false, prowl: 0, walkPhase: 0, retreatT: 0 };
  const tmpTarget = new THREE.Vector3();

  function update(dt, time, bikePos, activeStage) {
    const dist = g.position.distanceTo(bikePos);
    const active = st.target > 0.1 || activeStage === "task_tiger" || (dist < 26 && !st.retreating);
    tigerLight.visible = (activeStage === "task_tiger" || (dist < 24 && !st.retreating));

    // Glow intensity for piercing amber eyes
    const desiredGlow = st.retreating ? 0 : active ? 1 : 0.25;
    st.glow += (desiredGlow - st.glow) * Math.min(1, dt * 2.5);
    eyeMat.emissiveIntensity = 0.8 + st.glow * 7.5;

    // Blink naturally
    const blink = Math.sin(time * 1.15) > 0.985 ? 0.12 : 0.72;
    eyes[0].scale.y = blink;
    eyes[1].scale.y = blink;

    let moveAmt = 0;
    if (st.retreating) {
      st.retreatT = Math.min(1, st.retreatT + dt * 0.34);
      g.position.lerpVectors(edgePos, retreatPos, smoothstep(0, 1, st.retreatT));
      g.position.y = heightFn(g.position.x, g.position.z);
      const yaw = Math.atan2(-(retreatPos.z - edgePos.z), retreatPos.x - edgePos.x);
      g.rotation.y += (yaw - g.rotation.y) * Math.min(1, dt * 3.5);
      moveAmt = st.retreatT < 0.95 ? 1 : 0;
    } else if (active) {
      const prevProwl = st.prowl;
      st.prowl = Math.min(1, st.prowl + dt * 0.45);
      moveAmt = st.prowl < 0.98 ? (st.prowl - prevProwl) / Math.max(dt, 1e-4) * 2.6 : 0;
      g.position.lerpVectors(startPos, edgePos, smoothstep(0, 1, st.prowl));
      g.position.y = heightFn(g.position.x, g.position.z);
      // Face toward rider smoothly
      tmpTarget.subVectors(bikePos, g.position);
      const targetYaw = Math.atan2(-tmpTarget.z, tmpTarget.x);
      g.rotation.y += (targetYaw - g.rotation.y) * Math.min(1, dt * 3.0);
    }

    // Diagonal-sequence prowling gait with 2-segment knee flexion
    const gaitSpeed = moveAmt > 0.05 ? 4.4 : 0;
    st.walkPhase += dt * gaitSpeed;
    const amp = clamp(moveAmt, 0, 1);

    for (let i = 0; i < 4; i++) {
      const l = legs[i];
      const p = st.walkPhase + l.phase;
      const swing = Math.sin(p) * 0.42 * amp;
      const lift = Math.max(0, Math.cos(p));
      l.hipG.rotation.z = swing;
      l.kneeG.rotation.z = l.front ? -lift * 0.55 * amp - 0.1 : lift * 0.48 * amp + 0.12;
    }

    // Low stalking crouch & rolling shoulder sway
    const crouch = st.retreating ? 0 : active ? -0.1 : 0;
    bodyPivot.position.y = crouch + Math.sin(st.walkPhase * 2) * 0.028 * amp;
    bodyPivot.rotation.x = Math.sin(st.walkPhase) * 0.04 * amp;

    // Low-slung head locked onto cyclist while stalking
    neckG.rotation.z = st.retreating ? 0.05 : active ? -0.22 + Math.sin(time * 1.6) * 0.04 : -0.1;
    headG.rotation.y = st.retreating ? 0 : Math.sin(time * 0.9) * 0.12;

    // S-curve stalking tail twitch
    tailSegs[0].rotation.y = Math.sin(time * 2.4) * 0.25;
    tailSegs[0].rotation.z = 0.28 + Math.sin(time * 1.7) * 0.08;
    tailSegs[1].rotation.y = Math.sin(time * 2.4 - 0.9) * 0.35;
    tailSegs[1].rotation.z = -0.22;
    tailSegs[2].rotation.y = Math.sin(time * 2.4 - 1.8) * 0.45;
    tailSegs[2].rotation.z = -0.35;
  }

  return { group: g, update, state: st };
}

/* ------------------------------------------------------------------ */
/*  COUNTRY BOAT (nouka) with lantern                                  */
/* ------------------------------------------------------------------ */
export function createBoat(scene) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2516, roughness: 0.85 });
  const hullGeo = new THREE.BoxGeometry(6, 0.7, 1.5, 16, 2, 4);
  const p = hullGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = Math.abs(x) / 3;
    const narrow = 1 - Math.pow(t, 2.2);
    const bottom = y < 0 ? 0.35 + 0.65 * narrow : 1;
    p.setZ(i, z * narrow * bottom);
    p.setY(i, y + Math.pow(t, 3) * 0.7);
  }
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, wood);
  hull.castShadow = true;
  g.add(hull);

  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 2.2, 12, 1, true, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x6a5530, roughness: 1, side: THREE.DoubleSide })
  );
  hood.rotation.set(0, 0, Math.PI / 2);
  hood.position.set(-0.4, 0.35, 0);
  g.add(hood);

  const man = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 1 });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), bodyMat);
  b.position.y = 0.75;
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), bodyMat);
  h.position.y = 1.32;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.2, 6), new THREE.MeshStandardMaterial({ color: 0x6b5a3a }));
  pole.position.set(0.3, 0.9, 0.2);
  pole.rotation.z = 0.5;
  man.add(b, h, pole);
  man.position.set(2.1, 0.3, 0);
  g.add(man);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 8 })
  );
  lantern.position.set(1.0, 1.25, 0);
  const lp = new THREE.PointLight(0xffa048, 8, 16, 2);
  lp.position.copy(lantern.position);
  lp.visible = false;
  g.add(lantern, lp);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4), wood);
  hook.position.set(1.0, 0.8, 0);
  g.add(hook);
  scene.add(g);
  return { group: g, light: lp };
}

/* ------------------------------------------------------------------ */
/*  FIRE FALCON (আগুনের বাজপাখি — raptor flight & fanned primaries)    */
/* ------------------------------------------------------------------ */
export function createFireFalcon(scene) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xcc3018,
    emissive: 0xff4e0e,
    emissiveIntensity: 2.0,
    roughness: 0.35,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xff7e14,
    emissive: 0xff5a00,
    emissiveIntensity: 2.8,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffca3a,
    emissiveIntensity: 3.5,
    side: THREE.DoubleSide,
  });

  // Streamlined raptor torso (+x = forward)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.78, 6, 12), bodyMat);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(0.82, 1, 0.78);
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), bodyMat);
  head.position.set(0.56, 0.07, 0);
  head.scale.set(1.25, 0.88, 0.88);
  g.add(head);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 5), tipMat);
  crest.rotation.z = 1.15;
  crest.position.set(0.38, 0.19, 0);
  g.add(crest);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 6), tipMat);
  beak.rotation.z = -Math.PI / 2 - 0.22;
  beak.position.set(0.77, 0.03, 0);
  g.add(beak);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5b0, emissiveIntensity: 8 });
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeMat);
    eye.position.set(0.63, 0.1, s * 0.105);
    g.add(eye);
  });

  // Sculpted cambered aerodynamic wings with 5 individually fanned primary feathers each
  const tipMarkers = [];
  const wings = [-1, 1].map((side) => {
    const rootW = new THREE.Group();
    rootW.position.set(0.14, 0.06, side * 0.14);

    // Swept cambered inner wing shape
    const innerShape = new THREE.Shape();
    innerShape.moveTo(0.28, 0);
    innerShape.quadraticCurveTo(0.22, 0.55, 0.06, 0.98);
    innerShape.lineTo(-0.32, 0.82);
    innerShape.quadraticCurveTo(-0.28, 0.35, -0.3, 0);
    innerShape.closePath();
    const innerGeo = new THREE.ExtrudeGeometry(innerShape, { depth: 0.035, bevelEnabled: false });
    innerGeo.rotateX(side > 0 ? Math.PI / 2 : -Math.PI / 2);
    const inner = new THREE.Mesh(innerGeo, wingMat);
    rootW.add(inner);

    // Swept outer wing + 5 primary feathers
    const outerG = new THREE.Group();
    outerG.position.set(0.02, 0.0, side * 0.92);
    const outerShape = new THREE.Shape();
    outerShape.moveTo(0.18, 0);
    outerShape.quadraticCurveTo(0.06, 0.42, -0.26, 0.72);
    outerShape.lineTo(-0.42, 0.35);
    outerShape.lineTo(-0.32, 0);
    outerShape.closePath();
    const outerGeo = new THREE.ExtrudeGeometry(outerShape, { depth: 0.024, bevelEnabled: false });
    outerGeo.rotateX(side > 0 ? Math.PI / 2 : -Math.PI / 2);
    outerG.add(new THREE.Mesh(outerGeo, wingMat));

    const feathers = [];
    for (let f = 0; f < 5; f++) {
      const fLen = 0.62 + (f === 1 || f === 2 ? 0.22 : f === 0 ? 0.1 : -0.05);
      const fGeo = new THREE.ConeGeometry(0.068, fLen, 4);
      fGeo.rotateX(side * Math.PI / 2);
      fGeo.scale(1.0, 0.16, 1.0);
      fGeo.translate(0, 0, side * (fLen * 0.48));
      const feather = new THREE.Mesh(fGeo, f < 3 ? tipMat : wingMat);
      feather.position.set(-0.02 - f * 0.095, 0, side * (0.48 - f * 0.075));
      const baseYaw = side * (0.28 - f * 0.17);
      feather.rotation.y = baseYaw;
      outerG.add(feather);
      feathers.push({ mesh: feather, baseYaw });
    }

    const tip = new THREE.Object3D();
    tip.position.set(-0.18, 0, side * 1.15);
    outerG.add(tip);
    tipMarkers.push(tip);

    rootW.add(outerG);
    g.add(rootW);
    return { side, rootW, outerG, feathers };
  });

  // Fiery tail fan
  const tailG = new THREE.Group();
  tailG.position.set(-0.56, 0, 0);
  for (let i = -2; i <= 2; i++) {
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.98 + (2 - Math.abs(i)) * 0.18, 4), i === 0 ? tipMat : wingMat);
    plume.rotation.z = Math.PI / 2;
    plume.rotation.y = i * 0.16;
    plume.scale.set(1, 1, 0.22);
    plume.position.set(-0.46, 0, i * 0.075);
    tailG.add(plume);
  }
  const tailTip = new THREE.Object3D();
  tailTip.position.set(-0.95, 0, 0);
  tailG.add(tailTip);
  g.add(tailG);

  const glow = new THREE.PointLight(0xff7722, 18, 30, 1.8);
  glow.visible = false;
  g.add(glow);

  // Trailing fire embers from both wingtips + tail
  const MAX = 220;
  const ePos = new Float32Array(MAX * 3);
  const eVel = new Float32Array(MAX * 3);
  const eLife = new Float32Array(MAX);
  let eCur = 0;
  let eAlive = 0;
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute("position", new THREE.BufferAttribute(ePos, 3).setUsage(THREE.DynamicDrawUsage));
  const eMat = new THREE.PointsMaterial({
    color: 0xffa63a,
    size: 0.3,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const embers = new THREE.Points(eGeo, eMat);
  embers.frustumCulled = false;
  scene.add(embers);

  g.visible = false;
  g.scale.setScalar(1.75);
  scene.add(g);

  const st = { active: false, t: 0, curve: null };
  const _tipWorld = new THREE.Vector3();
  const _pNow = new THREE.Vector3();
  const _dirNow = new THREE.Vector3();
  const _dirAhead = new THREE.Vector3();
  let bankRoll = 0;

  function emitEmber(worldPos, dir, spread = 0.25) {
    const i = eCur++ % MAX;
    if (eLife[i] <= 0) eAlive++;
    ePos[i * 3] = worldPos.x + (Math.random() - 0.5) * spread;
    ePos[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * spread;
    ePos[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * spread;
    eVel[i * 3] = -dir.x * 1.4 + (Math.random() - 0.5) * 0.9;
    eVel[i * 3 + 1] = 0.5 + Math.random() * 1.0;
    eVel[i * 3 + 2] = -dir.z * 1.4 + (Math.random() - 0.5) * 0.9;
    eLife[i] = 0.65 + Math.random() * 0.55;
  }

  function trigger(origin, tan, right) {
    st.active = true;
    st.t = 0;
    bankRoll = 0;
    g.visible = true;
    glow.visible = true;
    // Dramatic low swoop directly down the open road corridor in front of cyclist & camera!
    const pts = [
      origin.clone().addScaledVector(tan, 28).addScaledVector(right, -8).add(new THREE.Vector3(0, 10.5, 0)),
      origin.clone().addScaledVector(tan, 12).addScaledVector(right, 1.5).add(new THREE.Vector3(0, 3.2, 0)),
      origin.clone().addScaledVector(tan, 6).addScaledVector(right, -3.5).add(new THREE.Vector3(0, 3.6, 0)),
      origin.clone().addScaledVector(tan, 24).addScaledVector(right, 5).add(new THREE.Vector3(0, 7.2, 0)),
      origin.clone().addScaledVector(tan, 42).add(new THREE.Vector3(0, 16, 0)),
    ];
    st.curve = new THREE.CatmullRomCurve3(pts);
  }

  function update(dt, time) {
    // Update embers (early return if none active & falcon hidden)
    if (eAlive > 0) {
      let rem = 0;
      for (let i = 0; i < MAX; i++) {
        if (eLife[i] <= 0) {
          ePos[i * 3 + 1] = -999;
          continue;
        }
        eLife[i] -= dt;
        if (eLife[i] <= 0) {
          eLife[i] = 0;
          ePos[i * 3 + 1] = -999;
          continue;
        }
        rem++;
        ePos[i * 3] += eVel[i * 3] * dt;
        ePos[i * 3 + 1] += eVel[i * 3 + 1] * dt;
        ePos[i * 3 + 2] += eVel[i * 3 + 2] * dt;
      }
      eAlive = rem;
      eGeo.attributes.position.needsUpdate = true;
    }

    if (!st.active || !st.curve) return;

    st.t += dt / 6.0;
    if (st.t >= 1) {
      st.active = false;
      g.visible = false;
      glow.visible = false;
      return;
    }

    st.curve.getPointAt(st.t, _pNow);
    st.curve.getTangentAt(st.t, _dirNow).normalize();
    st.curve.getTangentAt(Math.min(1, st.t + 0.04), _dirAhead).normalize();

    g.position.copy(_pNow);
    g.rotation.y = Math.atan2(-_dirNow.z, _dirNow.x);
    g.rotation.z = Math.asin(THREE.MathUtils.clamp(_dirNow.y, -0.8, 0.8));

    // Curvature-driven natural banking roll
    const turnCross = _dirNow.x * _dirAhead.z - _dirNow.z * _dirAhead.x;
    const targetBank = clamp(turnCross * 4.2, -0.85, 0.85);
    bankRoll = lerp(bankRoll, targetBank, Math.min(1, dt * 4.0));
    g.rotation.x = bankRoll;

    // Realistic raptor flight cycle: 3-4 powerful wingbeats alternating with banking glide/soar
    const cycle = (time * 0.45) % 1;
    const gliding = cycle > 0.62;
    const flapPhase = time * 12.2;
    const flap = Math.sin(flapPhase);
    const outerLag = Math.sin(flapPhase - 0.72);
    const downstroke = flap < 0 ? 1 : 0; // flare primary feathers on downstroke

    for (let i = 0; i < 2; i++) {
      const w = wings[i];
      if (gliding) {
        const targetRoot = w.side * 0.12; // subtle dihedral V while soaring
        w.rootW.rotation.x = lerp(w.rootW.rotation.x, targetRoot, Math.min(1, dt * 6));
        w.outerG.rotation.x = lerp(w.outerG.rotation.x, w.side * 0.05, Math.min(1, dt * 6));
      } else {
        w.rootW.rotation.x = w.side * (flap * 0.62 + 0.06);
        w.outerG.rotation.x = w.side * (outerLag * 0.52);
      }
      // Primary feather flare / tuck
      for (let f = 0; f < w.feathers.length; f++) {
        const fe = w.feathers[f];
        const flare = gliding ? 0.08 : downstroke ? 0.14 : -0.18;
        fe.mesh.rotation.y = fe.baseYaw + w.side * flare * (f / 4);
      }
    }

    tailG.rotation.z = Math.sin(time * 5.2) * 0.08;
    glow.intensity = 15 + Math.sin(time * 18) * 3.5;

    // Emit embers from both wingtips + tail
    g.updateMatrixWorld(true);
    tipMarkers[0].getWorldPosition(_tipWorld);
    emitEmber(_tipWorld, _dirNow, 0.18);
    tipMarkers[1].getWorldPosition(_tipWorld);
    emitEmber(_tipWorld, _dirNow, 0.18);
    tailTip.getWorldPosition(_tipWorld);
    emitEmber(_tipWorld, _dirNow, 0.25);
  }

  return { group: g, trigger, update, state: st };
}

/* ------------------------------------------------------------------ */
/*  MYTHICAL UNICORN (মায়াবী ইউনিকর্ন — sculpted canter & rear salute) */
/* ------------------------------------------------------------------ */
export function createUnicorn(scene, anchorFrame, heightFn) {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: 0x4a7ab5,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.14,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: 0xaee8ff,
    emissive: 0x56ccf2,
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.9,
    roughness: 0.3,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xfff5c0,
    emissive: 0xffd76a,
    emissiveIntensity: 3.2,
    metalness: 0.65,
    roughness: 0.18,
  });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0xb6cce8, metalness: 0.55, roughness: 0.28 });

  const pivot = new THREE.Group();
  g.add(pivot);

  // Sculpted equine anatomy: deep chest, tapered barrel, muscular croup
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.48, 6, 14), coat);
  chest.rotation.z = Math.PI / 2;
  chest.position.set(0.32, 1.32, 0);
  chest.scale.set(1.06, 1.0, 0.82);
  chest.castShadow = true;
  pivot.add(chest);

  const barrel = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.52, 6, 12), coat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(-0.12, 1.3, 0);
  barrel.scale.set(0.96, 1.0, 0.8);
  barrel.castShadow = true;
  pivot.add(barrel);

  const croup = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), coat);
  croup.position.set(-0.48, 1.31, 0);
  croup.scale.set(1.12, 0.98, 0.84);
  croup.castShadow = true;
  pivot.add(croup);

  // Arched neck + sculpted head
  const neckG = new THREE.Group();
  neckG.position.set(0.56, 1.44, 0);
  pivot.add(neckG);
  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.58, 6, 12), coat);
  neck.position.set(0.16, 0.3, 0);
  neck.rotation.z = -0.42;
  neckG.add(neck);

  // Multi-strand flowing luminous mane ribbons (curved TubeGeometry)
  for (let i = 0; i < 4; i++) {
    const offY = i * 0.14;
    const offZ = (i - 1.5) * 0.04;
    const strand = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08 + i * 0.045, 0.14 + offY, offZ),
      new THREE.Vector3(-0.08 + i * 0.02, 0.18 + offY, offZ + (i % 2 ? 0.08 : -0.08)),
      new THREE.Vector3(-0.26, 0.04 + offY * 0.85, offZ * 1.4),
      new THREE.Vector3(-0.42, -0.14 + offY * 0.7, offZ),
    ]);
    neckG.add(new THREE.Mesh(new THREE.TubeGeometry(strand, 10, 0.036 - i * 0.004, 6, false), maneMat));
  }

  // Tapered horse head + muzzle
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.32, 6, 10), coat);
  head.position.set(0.38, 0.6, 0);
  head.rotation.z = -1.16;
  neckG.add(head);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), coat);
  muzzle.position.set(0.55, 0.52, 0);
  muzzle.scale.set(1.1, 0.85, 0.9);
  neckG.add(muzzle);

  // Glowing spiraled golden-cyan horn
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.68, 10), hornMat);
  horn.position.set(0.54, 0.92, 0);
  horn.rotation.z = -0.68;
  neckG.add(horn);

  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.17, 6), coat);
    ear.position.set(0.28, 0.76, s * 0.075);
    neckG.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 6, 6), maneMat);
    eye.position.set(0.42, 0.64, s * 0.08);
    neckG.add(eye);
  });

  // 3-segment flowing tail
  const tailSegs = [];
  let tParent = pivot;
  for (let i = 0; i < 3; i++) {
    const tg = new THREE.Group();
    tg.position.set(i === 0 ? -0.74 : -0.22, i === 0 ? 1.38 : -0.26, 0);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 - i * 0.015, 0.28, 4, 8), maneMat);
    seg.rotation.z = -0.6;
    seg.position.set(-0.1, -0.14, 0);
    tg.add(seg);
    tParent.add(tg);
    tailSegs.push(tg);
    tParent = tg;
  }

  // 4 Articulated 2-segment equine legs (upper limb + lower cannon/hoof)
  const legDefs = [
    { x: 0.44, z: 0.15, front: true, phase: 0 },
    { x: 0.44, z: -0.15, front: true, phase: 0.85 },
    { x: -0.48, z: 0.15, front: false, phase: Math.PI },
    { x: -0.48, z: -0.15, front: false, phase: Math.PI + 0.85 },
  ];
  const legs = legDefs.map((d) => {
    const hipG = new THREE.Group();
    hipG.position.set(d.x, 1.18, d.z);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(d.front ? 0.068 : 0.08, 0.42, 5, 8), coat);
    up.position.y = -0.25;
    up.castShadow = true;
    hipG.add(up);

    const kneeG = new THREE.Group();
    kneeG.position.set(0, -0.49, 0);
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.46, 4, 8), coat);
    lo.position.y = -0.25;
    lo.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.09, 8), hoofMat);
    hoof.position.y = -0.52;
    kneeG.add(lo, hoof);
    hipG.add(kneeG);
    pivot.add(hipG);
    return { hipG, kneeG, front: d.front, phase: d.phase };
  });

  const auraLight = new THREE.PointLight(0x7be0ff, 12, 24, 1.8);
  auraLight.position.set(0.3, 1.9, 0);
  auraLight.visible = false;
  pivot.add(auraLight);

  // Shimmering stardust aura + hoof sparkles
  const sCount = 52;
  const sPos = new Float32Array(sCount * 3);
  for (let i = 0; i < sCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.85 + Math.random() * 1.45;
    sPos[i * 3] = Math.cos(a) * r;
    sPos[i * 3 + 1] = 0.35 + Math.random() * 2.2;
    sPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  const stardust = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({ color: 0xbff2ff, size: 0.17, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  g.add(stardust);

  // Curved path right through the open cleared pocket alongside the road!
  const pathPts = [
    anchorFrame.pos.clone().addScaledVector(anchorFrame.right, 6.5).addScaledVector(anchorFrame.tan, 4),
    anchorFrame.pos.clone().addScaledVector(anchorFrame.right, 2.6).addScaledVector(anchorFrame.tan, 9),
    anchorFrame.pos.clone().addScaledVector(anchorFrame.right, 2.5).addScaledVector(anchorFrame.tan, 11),
    anchorFrame.pos.clone().addScaledVector(anchorFrame.right, 8.5).addScaledVector(anchorFrame.tan, 18),
  ];
  pathPts.forEach((p) => (p.y = heightFn(p.x, p.z)));
  const path = new THREE.CatmullRomCurve3(pathPts);

  g.position.copy(pathPts[0]);
  g.scale.setScalar(1.28);
  scene.add(g);

  const st = { started: false, t: 0, phase: "idle" }; // idle | enter | rear | exit | done
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();

  function trigger() {
    if (st.started) return;
    st.started = true;
    st.phase = "enter";
    st.t = 0;
  }

  function update(dt, time, bikePos) {
    const dist = g.position.distanceTo(bikePos);
    const showLight = (dist < 42 || st.phase === "enter" || st.phase === "rear") && st.phase !== "done";
    auraLight.visible = showLight;
    if (showLight) auraLight.intensity = 12 + Math.sin(time * 3.4) * 3.5;

    if (dist > 60 && !st.started) return;

    stardust.rotation.y = time * 0.48;
    tailSegs[0].rotation.z = Math.sin(time * 3.2) * 0.12;
    tailSegs[1].rotation.z = Math.sin(time * 3.2 - 0.8) * 0.2;
    tailSegs[2].rotation.z = Math.sin(time * 3.2 - 1.6) * 0.28;

    let canterAmt = 0;
    if (st.phase === "enter") {
      st.t = Math.min(1, st.t + dt * 0.28);
      const u = st.t * 0.52;
      path.getPointAt(u, _pos);
      path.getTangentAt(u, _tan).normalize();
      g.position.set(_pos.x, heightFn(_pos.x, _pos.z), _pos.z);
      g.rotation.y = Math.atan2(-_tan.z, _tan.x);
      canterAmt = 1;
      if (st.t >= 1) {
        st.phase = "rear";
        st.t = 0;
      }
    } else if (st.phase === "rear") {
      st.t += dt;
      const rear = Math.sin(Math.min(st.t / 2.6, 1) * Math.PI);
      // Turn gracefully toward rider while rearing
      const targetYaw = Math.atan2(-(bikePos.z - g.position.z), bikePos.x - g.position.x) + 0.35;
      g.rotation.y += (targetYaw - g.rotation.y) * Math.min(1, dt * 2.5);
      pivot.rotation.z = rear * 0.46;
      pivot.position.y = rear * 0.4;
      // Tuck foreknees sharply during rearing salute; hind legs stay planted
      legs[0].hipG.rotation.z = rear * 0.95 + Math.sin(time * 11) * 0.12 * rear;
      legs[0].kneeG.rotation.z = -rear * 1.15;
      legs[1].hipG.rotation.z = rear * 0.78 - Math.sin(time * 11) * 0.12 * rear;
      legs[1].kneeG.rotation.z = -rear * 1.0;
      legs[2].hipG.rotation.z = -rear * 0.22;
      legs[2].kneeG.rotation.z = rear * 0.18;
      legs[3].hipG.rotation.z = -rear * 0.22;
      legs[3].kneeG.rotation.z = rear * 0.18;
      neckG.rotation.z = -rear * 0.28;
      hornMat.emissiveIntensity = 3.2 + rear * 3.8;
      if (st.t >= 2.8) {
        st.phase = "exit";
        st.t = 0;
        hornMat.emissiveIntensity = 3.2;
      }
    } else if (st.phase === "exit") {
      st.t = Math.min(1, st.t + dt * 0.25);
      const u = 0.52 + st.t * 0.48;
      path.getPointAt(u, _pos);
      path.getTangentAt(u, _tan).normalize();
      g.position.set(_pos.x, heightFn(_pos.x, _pos.z), _pos.z);
      g.rotation.y = Math.atan2(-_tan.z, _tan.x);
      pivot.rotation.z = lerp(pivot.rotation.z, 0, Math.min(1, dt * 5));
      pivot.position.y = lerp(pivot.position.y, 0, Math.min(1, dt * 5));
      canterAmt = 1;
      if (st.t >= 1) {
        st.phase = "done";
        auraLight.visible = false;
      }
    }

    if (canterAmt > 0) {
      const gait = time * 10.5;
      for (let i = 0; i < 4; i++) {
        const l = legs[i];
        const p = gait + l.phase;
        l.hipG.rotation.z = Math.sin(p) * 0.55;
        const bend = Math.max(0, Math.cos(p));
        l.kneeG.rotation.z = l.front ? -bend * 0.85 : bend * 0.68;
      }
      pivot.position.y = Math.abs(Math.sin(gait)) * 0.09;
      neckG.rotation.z = Math.sin(gait - 0.5) * 0.14;
    } else if (st.phase === "idle") {
      neckG.rotation.z = Math.sin(time * 1.4) * 0.1;
    }
  }

  return { group: g, trigger, update, state: st };
}


/* ------------------------------------------------------------------ */
/*  CELEBRATION HELICOPTER (drops personalized Bengali New Year notes) */
/* ------------------------------------------------------------------ */
export function createHelicopter(scene) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x16213e,
    emissive: 0x0b1124,
    emissiveIntensity: 0.45,
    metalness: 0.55,
    roughness: 0.35,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0c97a,
    emissive: 0x8a6420,
    emissiveIntensity: 0.55,
    metalness: 0.75,
    roughness: 0.25,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xffd27d,
    transparent: true,
    opacity: 0.78,
  });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x0f1422 });

  // Sleek fuselage (+x = forward)
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 1.9, 6, 12), bodyMat);
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(0.88, 1.0, 0.92);
  g.add(hull);

  // Gold belly stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.38), goldMat);
  stripe.position.set(-0.05, -0.1, 0);
  g.add(stripe);

  // Glowing amber cockpit glass canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10, 0, Math.PI), glassMat);
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(1.05, 0.12, 0);
  canopy.scale.set(0.92, 0.78, 1.08);
  g.add(canopy);

  // Tapered tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 3.1, 8), bodyMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(-2.55, 0.18, 0);
  g.add(boom);

  // Vertical stabilizer fin + horizontal tailplane
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.1), goldMat);
  fin.position.set(-4.0, 0.55, 0);
  fin.rotation.z = 0.25;
  g.add(fin);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.2), bodyMat);
  hTail.position.set(-3.3, 0.2, 0);
  g.add(hTail);

  // Twin landing skids + struts
  [-0.65, 0.65].forEach((z) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6), goldMat);
    skid.rotation.z = Math.PI / 2;
    skid.position.set(0.05, -0.98, z);
    g.add(skid);
    [-0.65, 0.7].forEach((x) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5), darkMat);
      strut.position.set(x, -0.68, z * 0.85);
      strut.rotation.x = z > 0 ? -0.3 : 0.3;
      g.add(strut);
    });
  });

  // Main rotor mast + 4 spinning blades + translucent blur disc
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.55, 8), darkMat);
  mast.position.set(0, 0.88, 0);
  g.add(mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.15, 0);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 0.18), goldMat);
    blade.rotation.y = (i * Math.PI) / 2;
    blade.position.set(Math.cos((i * Math.PI) / 2) * 1.7, 0, -Math.sin((i * Math.PI) / 2) * 1.7);
    mainRotor.add(blade);
  }
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.45, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  blurDisc.rotation.x = -Math.PI / 2;
  mainRotor.add(blurDisc);
  g.add(mainRotor);

  // Spinning tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-4.05, 0.65, 0.18);
  for (let i = 0; i < 2; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.03), goldMat);
    tb.rotation.z = (i * Math.PI) / 2;
    tailRotor.add(tb);
  }
  g.add(tailRotor);

  // Blinking red/green navigation strobes (MeshBasicMaterial — 0 light cost!)
  const redStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
  redStrobe.position.set(-4.0, 1.12, 0);
  const greenStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38ff8c }));
  greenStrobe.position.set(0.3, -0.32, 0.72);
  const leftStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
  leftStrobe.position.set(0.3, -0.32, -0.72);
  g.add(redStrobe, greenStrobe, leftStrobe);

  // Translucent downward searchlight beam cone (additive, 0 GPU light cost!)
  const beamGeo = new THREE.ConeGeometry(4.2, 16, 16, 1, true);
  beamGeo.translate(0, -8, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(1.0, -0.45, 0);
  beam.rotation.z = 0.25;
  g.add(beam);

  g.visible = false;
  g.scale.setScalar(1.2);
  scene.add(g);

  const st = { active: false, t: 0, curve: null, dropTimer: 0, onDropTick: null };
  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _ahead = new THREE.Vector3();
  const _dropPos = new THREE.Vector3();

  function trigger(focusPos, onDropTick) {
    st.active = true;
    st.t = 0;
    st.dropTimer = 0;
    st.onDropTick = onDropTick || null;
    g.visible = true;

    // Sweeping flyby arc directly across the midnight river sky in front of the viewer
    const cx = focusPos.x;
    const cz = focusPos.z;
    st.curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 38, 17.5, cz - 14),
      new THREE.Vector3(cx - 16, 15.2, cz - 2),
      new THREE.Vector3(cx + 2, 14.0, cz + 4),
      new THREE.Vector3(cx + 20, 15.0, cz + 1),
      new THREE.Vector3(cx + 42, 18.2, cz - 12),
    ]);
  }

  function update(dt, time) {
    if (!st.active || !st.curve) return;

    mainRotor.rotation.y += dt * 32;
    tailRotor.rotation.z += dt * 42;

    const blink = Math.sin(time * 10) > 0.2;
    redStrobe.visible = blink;
    greenStrobe.visible = true;
    leftStrobe.visible = true;
    beamMat.opacity = 0.1 + Math.sin(time * 4) * 0.025;

    st.t += dt / 11.0;
    if (st.t >= 1) {
      st.active = false;
      g.visible = false;
      return;
    }

    st.curve.getPointAt(st.t, _pos);
    st.curve.getTangentAt(st.t, _dir).normalize();
    st.curve.getTangentAt(Math.min(1, st.t + 0.04), _ahead).normalize();

    g.position.copy(_pos);
    g.rotation.y = Math.atan2(-_dir.z, _dir.x);
    g.rotation.z = -0.14; // slight nose-down forward flight pitch
    const bank = (_dir.x * _ahead.z - _dir.z * _ahead.x) * 2.5;
    g.rotation.x = clamp(bank, -0.35, 0.35);

    // Drop personalized Bengali notes across the middle 80% of the flyby
    if (st.onDropTick && st.t > 0.1 && st.t < 0.9) {
      st.dropTimer -= dt;
      if (st.dropTimer <= 0) {
        st.dropTimer = 0.2;
        _dropPos.set(_pos.x, _pos.y - 1.1, _pos.z);
        st.onDropTick(_dropPos);
      }
    }
  }

  return { group: g, trigger, update, state: st };
}
