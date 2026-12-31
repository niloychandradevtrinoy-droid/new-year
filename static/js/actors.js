// Characters: the cyclist (procedural, IK-driven), spotted deer, tiger eyes, river boat
import * as THREE from "three";
import { mulberry32 } from "./util.js";

const UP = new THREE.Vector3(0, 1, 0);

function placeLimb(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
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
  // taper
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

// two-bone IK; returns joint (knee / elbow) position
function solveIK(a, c, l1, l2, pole) {
  const d = new THREE.Vector3().subVectors(c, a);
  let dist = d.length();
  dist = Math.min(dist, l1 + l2 - 1e-4);
  const dir = d.normalize();
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const y = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const bend = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return a.clone().addScaledVector(dir, x).addScaledVector(bend, y);
}

/* ------------------------------------------------------------------ */
/*  CYCLIST                                                            */
/* ------------------------------------------------------------------ */
export function createCyclist(scene) {
  const root = new THREE.Group(); // positioned on road, local +x = forward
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

  // wheels
  function wheel() {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 0.022, 0.024, 10, 48), rubber);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.011, 6, 48), chrome);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 10), chrome);
    hub.rotation.x = Math.PI / 2;
    const sp = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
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
  const fork = new THREE.Group(); // steering group
  fork.position.copy(headBot);
  wheelF.position.copy(frontHub).sub(headBot);
  fork.add(wheelF);
  lean.add(wheelR, fork);

  // frame tubes
  const r = 0.017;
  [
    [seatC, BB], [BB, headBot], [seatC, headTop], [headTop, headBot],
  ].forEach(([a, b]) => lean.add(tube(a, b, r, frameMat)));
  [-0.055, 0.055].forEach((z) => {
    lean.add(tube(BB.clone().setZ(z * 0.6), rearHub.clone().setZ(z), 0.011, frameMat));
    lean.add(tube(seatC.clone().setZ(z * 0.4), rearHub.clone().setZ(z), 0.01, frameMat));
    fork.add(tube(new THREE.Vector3(0, 0, z * 0.5), frontHub.clone().sub(headBot).setZ(z), 0.012, frameMat));
  });

  // mudguards
  const guardGeo = new THREE.TorusGeometry(R + 0.03, 0.022, 4, 30, Math.PI * 0.75);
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

  // handlebar (classic swept roadster bar)
  const stemTop = new THREE.Vector3(0.39, 1.03, 0).sub(headBot);
  fork.add(tube(headTop.clone().sub(headBot), stemTop, 0.014, chrome));
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.27, 1.02, -0.29),
    new THREE.Vector3(0.38, 1.03, -0.21),
    new THREE.Vector3(0.40, 1.03, 0),
    new THREE.Vector3(0.38, 1.03, 0.21),
    new THREE.Vector3(0.27, 1.02, 0.29),
  ].map((v) => v.sub(headBot)));
  const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 24, 0.012, 6), chrome);
  fork.add(bar);
  [-1, 1].forEach((s) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), rubber);
    grip.position.set(0.255, 1.02, s * 0.31).sub(headBot);
    grip.rotation.x = Math.PI / 2;
    fork.add(grip);
  });
  // bell
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
  bell.position.set(0.33, 1.05, -0.2).sub(headBot);
  fork.add(bell);
  // headlamp
  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 12), chrome);
  lampBody.rotation.z = Math.PI / 2;
  lampBody.position.set(0.5, 0.86, 0).sub(headBot);
  fork.add(lampBody);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 16), lensMat);
  lens.rotation.y = Math.PI / 2;
  lens.position.set(0.536, 0.86, 0).sub(headBot);
  fork.add(lens);
  const headlight = new THREE.SpotLight(0xfff0d0, 0, 38, 0.42, 0.55, 1.6);
  headlight.position.copy(lens.position);
  const hlTarget = new THREE.Object3D();
  hlTarget.position.set(6, -0.75, 0).add(lens.position);
  fork.add(headlight, hlTarget);
  headlight.target = hlTarget;

  // saddle + seatpost
  lean.add(tube(seatC, new THREE.Vector3(-0.15, 0.95, 0), 0.013, chrome));
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), leather);
  saddle.scale.set(1.5, 0.35, 0.95);
  saddle.position.set(-0.16, 0.975, 0);
  saddle.castShadow = true;
  lean.add(saddle);

  // rear carrier with a wrapped gift box (the surprise!)
  [-0.09, 0.09].forEach((z) => lean.add(tube(new THREE.Vector3(-0.2, 0.86, z), new THREE.Vector3(-0.72, 0.8, z), 0.008, chrome)));
  lean.add(tube(new THREE.Vector3(-0.72, 0.8, 0.09), rearHub.clone().setZ(0.07), 0.007, chrome));
  lean.add(tube(new THREE.Vector3(-0.72, 0.8, -0.09), rearHub.clone().setZ(-0.07), 0.007, chrome));
  const gift = new THREE.Group();
  const giftBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.3), new THREE.MeshStandardMaterial({ color: 0x8e1022, roughness: 0.5 }));
  giftBox.castShadow = true;
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xd4a73a, metalness: 0.7, roughness: 0.3 });
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.27, 0.05), ribMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.27, 0.31), ribMat);
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.04, 0.012, 32, 6), ribMat);
  knot.position.y = 0.15;
  gift.add(giftBox, rib1, rib2, knot);
  gift.position.set(-0.5, 0.95, 0);
  lean.add(gift);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.06), new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1010, emissiveIntensity: 1.5 }));
  tail.position.set(-0.79, 0.62, 0);
  lean.add(tail);

  // crank set
  const crank = new THREE.Group();
  crank.position.copy(BB);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 32), chrome);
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
  // chain (static loop)
  const chainPts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const top = Math.sin(a) > 0;
    const c = Math.cos(a);
    const x = c > 0 ? BB.x + c * 0.1 : rearHub.x + c * 0.05;
    const y = top ? (c > 0 ? BB.y + Math.sin(a) * 0.1 : rearHub.y + Math.sin(a) * 0.05) : (c > 0 ? BB.y + Math.sin(a) * 0.1 : rearHub.y + Math.sin(a) * 0.05);
    chainPts.push(new THREE.Vector3(x, y, 0.07));
  }
  const chain = new THREE.Line(new THREE.BufferGeometry().setFromPoints(chainPts), new THREE.LineBasicMaterial({ color: 0x555555 }));
  lean.add(chain);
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
  const torsoTilt = 0.62; // forward lean (radians from vertical)
  torso.rotation.z = -torsoTilt;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.32, 6, 14), shirt);
  chest.scale.set(0.78, 1, 1.12);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torso.add(chest);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.035, 8, 18), gamchhaMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.55;
  torso.add(scarf);
  // fluttering gamchha tail in the wind
  const scarfTailGeo = new THREE.PlaneGeometry(0.55, 0.14, 10, 1);
  scarfTailGeo.translate(-0.275, 0, 0);
  const scarfTail = new THREE.Mesh(
    scarfTailGeo,
    new THREE.MeshStandardMaterial({ color: 0xb8242e, roughness: 0.85, side: THREE.DoubleSide })
  );
  scarfTail.position.set(-0.07, 0.54, 0.04);
  torso.add(scarfTail);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 10), skin);
  neck.position.y = 0.6;
  torso.add(neck);
  const headG = new THREE.Group();
  headG.position.y = 0.72;
  headG.rotation.z = torsoTilt * 0.75; // look up the road
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), skin);
  head.scale.set(1.0, 1.12, 0.92);
  head.castShadow = true;
  headG.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  hair.scale.set(1.04, 1.12, 0.96);
  hair.position.set(-0.012, 0.012, 0);
  hair.rotation.z = 0.25;
  headG.add(hair);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 8), skin);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(0.105, -0.01, 0);
  headG.add(nose);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skin);
    ear.scale.set(0.6, 1, 0.5);
    ear.position.set(-0.005, 0, s * 0.098);
    headG.add(ear);
  });

  const L1 = 0.46, L2 = 0.47; // thigh, shin
  const A1 = 0.29, A2 = 0.28; // upper arm, forearm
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
    hand: new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), skin),
  }));
  arms.forEach((a) => rider.add(a.upper, a.fore, a.hand));

  scene.add(root);

  const tmpHip = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const legPole = new THREE.Vector3(1, 0.35, 0).normalize();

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
    const pRight = new THREE.Vector3(BB.x + Math.cos(state.crankAngle) * pr, BB.y + Math.sin(state.crankAngle) * pr, 0.13);
    const pLeft = new THREE.Vector3(BB.x - Math.cos(state.crankAngle) * pr, BB.y - Math.sin(state.crankAngle) * pr, -0.13);
    pedalR.position.copy(pRight);
    pedalL.position.copy(pLeft);

    // body bob with pedalling effort + happy hum rhythm
    const effort = THREE.MathUtils.clamp(speed / 6, 0, 1);
    const bob = Math.abs(Math.sin(state.crankAngle)) * 0.015 * effort;
    rider.position.y = bob;
    torso.rotation.x = Math.sin(state.crankAngle) * 0.038 * effort + Math.sin(state.time * 4.5) * 0.025 * state.humming;

    // expressive head look & humming nod
    headG.rotation.y += (state.lookYaw - headG.rotation.y) * Math.min(1, dt * 4.5);
    const targetPitch = torsoTilt * 0.75 + state.lookPitch + Math.sin(state.time * 5.2) * 0.05 * state.humming;
    headG.rotation.z += (targetPitch - headG.rotation.z) * Math.min(1, dt * 4.5);

    // fluttering scarf tail
    const sp = scarfTailGeo.attributes.position;
    const flutter = 0.4 + effort * 1.4;
    for (let i = 0; i < sp.count; i++) {
      const u = Math.abs(sp.getX(i)) / 0.55;
      sp.setZ(i, Math.sin(state.time * (9 + effort * 10) - u * 5.5) * 0.08 * u * flutter);
      sp.setY(i, (i % 2 === 0 ? 0.07 : -0.07) + Math.cos(state.time * 7 - u * 4) * 0.04 * u * flutter - (1 - effort) * 0.22 * u);
    }
    sp.needsUpdate = true;
    scarfTailGeo.computeVertexNormals();

    // legs
    legs.forEach((l, i) => {
      const pedal = i === 1 ? pRight : pLeft;
      tmpHip.set(hip.x, hip.y - 0.04, l.side * 0.095);
      const ankle = pedal.clone().add(new THREE.Vector3(-0.02, 0.05, 0));
      ankle.z = l.side * 0.11;
      ankle.y -= bob;
      const knee = solveIK(tmpHip, ankle, L1, L2, legPole);
      placeLimb(l.thigh, tmpHip, knee);
      placeLimb(l.shin, knee, ankle);
      l.foot.position.copy(pedal).add(tmp.set(0.03, 0.035 - bob, 0));
      l.foot.position.z = l.side * 0.115;
      l.foot.rotation.z = -0.15 + Math.sin(state.crankAngle + (i ? 0 : Math.PI)) * 0.15;
    });

    // arms (shoulders follow torso transform; right arm can wave!)
    torso.updateMatrix();
    arms.forEach((a) => {
      const shoulder = new THREE.Vector3(0, 0.5, a.side * 0.17).applyMatrix4(torso.matrix);
      const grip = new THREE.Vector3(0.255, 1.02, a.side * 0.3).sub(headBot).applyAxisAngle(UP, state.steer).add(headBot);
      grip.y -= rider.position.y;
      if (a.side === 1 && state.wave > 0.01) {
        const wavePos = new THREE.Vector3(
          shoulder.x + 0.15 + Math.sin(state.time * 10) * 0.12,
          shoulder.y + 0.36 + Math.cos(state.time * 10) * 0.05,
          shoulder.z + 0.25
        );
        grip.lerp(wavePos, state.wave);
      }
      const elbowPole = new THREE.Vector3(-0.4, -1, a.side * 0.7).normalize();
      const elbow = solveIK(shoulder, grip, A1, A2, elbowPole);
      placeLimb(a.upper, shoulder, elbow);
      placeLimb(a.fore, elbow, grip);
      a.hand.position.copy(grip);
    });

    // headlamp follows darkness
    headlight.intensity = state.lightOn * 60;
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
  const coat = new THREE.MeshStandardMaterial({ map: deerTexture(), roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.8 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xcdb895, roughness: 0.7 });
  const herd = [];

  positions.forEach((pos, idx) => {
    const g = new THREE.Group();
    const s = 0.85 + rand() * 0.25;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.62, 6, 14), coat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.88;
    body.scale.set(1, 1, 0.82);
    body.castShadow = true;
    g.add(body);
    const neckG = new THREE.Group();
    neckG.position.set(0.38, 1.0, 0);
    g.add(neckG);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 4, 10), coat);
    neck.position.set(0.1, 0.18, 0);
    neck.rotation.z = -0.55;
    neckG.add(neck);
    const headM = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.17, 4, 10), coat);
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
        neckG.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.012, 5), antlerMat));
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
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.32, 4, 8), coat);
      up.position.y = -0.2;
      const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.34, 4, 8), coat);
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
    herd.push({ g, neckG, legs, phase: rand() * 10, state: "graze", runDir: new THREE.Vector3(), t: 0, speed: 0 });
  });

  function update(dt, time, bikePos, awayFromRoad) {
    herd.forEach((d) => {
      const dist = d.g.position.distanceTo(bikePos);
      if (d.state === "graze") {
        d.neckG.rotation.z = -0.9 + Math.max(0, Math.sin(time * 0.6 + d.phase)) * 0.9;
        if (dist < 26) {
          d.state = "alert";
          d.t = 0;
        }
      } else if (d.state === "alert") {
        d.t += dt;
        d.neckG.rotation.z += (0.15 - d.neckG.rotation.z) * Math.min(1, dt * 6);
        if (d.t > 1.4 + d.phase * 0.08 && dist < 15) {
          d.state = "run";
          d.runDir.copy(awayFromRoad(d.g.position));
          d.g.rotation.y = Math.atan2(-d.runDir.z, d.runDir.x);
          d.t = 0;
        }
      } else if (d.state === "run") {
        d.t += dt;
        d.speed = Math.min(7, d.speed + dt * 10);
        d.g.position.addScaledVector(d.runDir, d.speed * dt);
        const gait = time * 14 + d.phase;
        d.legs.forEach((l, i) => (l.rotation.z = Math.sin(gait + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.4) * 0.7));
        d.g.position.y += Math.abs(Math.sin(gait)) * 0.02;
        d.neckG.rotation.z = 0.25 + Math.sin(gait) * 0.08;
        if (d.t > 5) {
          d.state = "gone";
          d.g.visible = false;
        }
      }
    });
  }
  return { herd, update };
}

/* ------------------------------------------------------------------ */
/*  TIGER EYES in the bushes                                           */
/* ------------------------------------------------------------------ */
export function createTigerEyes(scene, pos) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc030, emissiveIntensity: 0 });
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), mat);
    e.scale.set(1, 0.7, 1);
    e.position.set(0, 0, s * 0.09);
    g.add(e);
    return e;
  });
  // dark silhouette behind the eyes
  const shadowHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x120c06, roughness: 1 })
  );
  shadowHead.position.x = -0.18;
  shadowHead.scale.set(1.2, 0.9, 1);
  g.add(shadowHead);
  g.position.copy(pos);
  scene.add(g);
  const st = { glow: 0, target: 0, blink: 0 };
  function update(dt, time, lookAt) {
    st.glow += (st.target - st.glow) * Math.min(1, dt * 2.5);
    mat.emissiveIntensity = st.glow * 9;
    const blink = Math.sin(time * 1.3) > 0.985 ? 0.1 : 1;
    eyes.forEach((e) => (e.scale.y = 0.7 * blink));
    if (lookAt) g.lookAt(lookAt.x, g.position.y, lookAt.z), g.rotateY(-Math.PI / 2);
    shadowHead.visible = st.glow > 0.05;
  }
  return { group: g, update, state: st };
}

/* ------------------------------------------------------------------ */
/*  COUNTRY BOAT (nouka) with lantern                                  */
/* ------------------------------------------------------------------ */
export function createBoat(scene) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2516, roughness: 0.85 });
  const hullGeo = new THREE.BoxGeometry(6, 0.7, 1.5, 24, 2, 6);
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
  // bamboo hood (chhoi)
  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 2.2, 16, 1, true, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x6a5530, roughness: 1, side: THREE.DoubleSide })
  );
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.rotation.set(0, 0, Math.PI / 2);
  hood.position.set(-0.4, 0.35, 0);
  g.add(hood);
  // boatman silhouette with pole
  const man = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 1 });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), bodyMat);
  b.position.y = 0.75;
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bodyMat);
  h.position.y = 1.32;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.2, 6), new THREE.MeshStandardMaterial({ color: 0x6b5a3a }));
  pole.position.set(0.3, 0.9, 0.2);
  pole.rotation.z = 0.5;
  man.add(b, h, pole);
  man.position.set(2.1, 0.3, 0);
  g.add(man);
  // lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 8 })
  );
  lantern.position.set(1.0, 1.25, 0);
  const lp = new THREE.PointLight(0xffa048, 8, 16, 2);
  lp.position.copy(lantern.position);
  g.add(lantern, lp);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4), wood);
  hook.position.set(1.0, 0.8, 0);
  g.add(hook);
  scene.add(g);
  return g;
}


/* ------------------------------------------------------------------ */
/*  FIRE FALCON (আগুনের বাজপাখি — blazing mythical falcon)             */
/* ------------------------------------------------------------------ */
export function createFireFalcon(scene) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9381e,
    emissive: 0xff5a12,
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xff8c1a,
    emissive: 0xff6200,
    emissiveIntensity: 2.2,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffd147,
    emissiveIntensity: 3.0,
    side: THREE.DoubleSide,
  });

  // streamlined raptor torso (local +x = forward)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.72, 6, 14), bodyMat);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(0.85, 1, 0.8);
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bodyMat);
  head.position.set(0.55, 0.08, 0);
  head.scale.set(1.2, 0.9, 0.9);
  g.add(head);

  // crest feathers
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 5), tipMat);
  crest.rotation.z = 1.1;
  crest.position.set(0.38, 0.18, 0);
  g.add(crest);

  // hooked golden beak
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 6), tipMat);
  beak.rotation.z = -Math.PI / 2 - 0.2;
  beak.position.set(0.76, 0.04, 0);
  g.add(beak);

  // glowing eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5b0, emissiveIntensity: 8 });
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(0.62, 0.11, s * 0.11);
    g.add(eye);
  });

  // articulated 2-segment wings
  const wings = [-1, 1].map((side) => {
    const rootW = new THREE.Group();
    rootW.position.set(0.12, 0.06, side * 0.15);
    const innerGeo = new THREE.BoxGeometry(0.58, 0.04, 0.95);
    innerGeo.translate(-0.08, 0, side * 0.48);
    const inner = new THREE.Mesh(innerGeo, wingMat);
    rootW.add(inner);

    const outerG = new THREE.Group();
    outerG.position.set(0, 0, side * 0.94);
    const outerGeo = new THREE.ConeGeometry(0.34, 1.15, 4);
    outerGeo.rotateX(side * Math.PI / 2);
    outerGeo.scale(1, 0.14, 1);
    outerGeo.translate(-0.1, 0, side * 0.52);
    const outer = new THREE.Mesh(outerGeo, tipMat);
    outerG.add(outer);
    rootW.add(outerG);
    g.add(rootW);
    return { side, rootW, outerG };
  });

  // fiery tail fan
  const tailG = new THREE.Group();
  tailG.position.set(-0.55, 0, 0);
  for (let i = -2; i <= 2; i++) {
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.95 + (2 - Math.abs(i)) * 0.18, 4), i === 0 ? tipMat : wingMat);
    plume.rotation.z = Math.PI / 2;
    plume.rotation.y = i * 0.14;
    plume.scale.set(1, 1, 0.25);
    plume.position.set(-0.45, 0, i * 0.07);
    tailG.add(plume);
  }
  g.add(tailG);

  const glow = new THREE.PointLight(0xff7722, 18, 30, 1.8);
  g.add(glow);

  // trailing fire embers
  const MAX = 260;
  const ePos = new Float32Array(MAX * 3);
  const eVel = new Float32Array(MAX * 3);
  const eLife = new Float32Array(MAX);
  let eCur = 0;
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute("position", new THREE.BufferAttribute(ePos, 3).setUsage(THREE.DynamicDrawUsage));
  const eMat = new THREE.PointsMaterial({
    color: 0xffa63a,
    size: 0.32,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const embers = new THREE.Points(eGeo, eMat);
  embers.frustumCulled = false;
  scene.add(embers);

  g.visible = false;
  g.scale.setScalar(1.35);
  scene.add(g);

  const st = { active: false, t: 0, curve: null };

  function trigger(origin, tan, right) {
    st.active = true;
    st.t = 0;
    g.visible = true;
    const pts = [
      origin.clone().addScaledVector(tan, -8).addScaledVector(right, -18).add(new THREE.Vector3(0, 13, 0)),
      origin.clone().addScaledVector(tan, 8).addScaledVector(right, -4).add(new THREE.Vector3(0, 5.2, 0)),
      origin.clone().addScaledVector(tan, 22).addScaledVector(right, 5).add(new THREE.Vector3(0, 4.4, 0)),
      origin.clone().addScaledVector(tan, 34).addScaledVector(right, -3).add(new THREE.Vector3(0, 7.5, 0)),
      origin.clone().addScaledVector(tan, 52).addScaledVector(right, 14).add(new THREE.Vector3(0, 18, 0)),
    ];
    st.curve = new THREE.CatmullRomCurve3(pts);
  }

  const prevPos = new THREE.Vector3();
  function update(dt, time) {
    // update embers even after falcon exits
    for (let i = 0; i < MAX; i++) {
      if (eLife[i] <= 0) {
        ePos[i * 3 + 1] = -999;
        continue;
      }
      eLife[i] -= dt;
      ePos[i * 3] += eVel[i * 3] * dt;
      ePos[i * 3 + 1] += eVel[i * 3 + 1] * dt;
      ePos[i * 3 + 2] += eVel[i * 3 + 2] * dt;
    }

    if (st.active && st.curve) {
      st.t += dt / 8.5;
      if (st.t >= 1) {
        st.active = false;
        g.visible = false;
      } else {
        prevPos.copy(g.position);
        const p = st.curve.getPointAt(st.t);
        const dir = st.curve.getTangentAt(st.t).normalize();
        g.position.copy(p);
        g.rotation.y = Math.atan2(-dir.z, dir.x);
        g.rotation.z = Math.asin(THREE.MathUtils.clamp(dir.y, -0.8, 0.8));
        g.rotation.x = Math.sin(time * 2.2) * 0.35;

        // strong wingbeat
        const flap = Math.sin(time * 11.5);
        wings.forEach((w) => {
          w.rootW.rotation.x = w.side * (flap * 0.55 + 0.08);
          w.outerG.rotation.x = w.side * Math.sin(time * 11.5 - 0.7) * 0.45;
        });
        tailG.rotation.z = Math.sin(time * 6) * 0.12;
        glow.intensity = 16 + Math.sin(time * 18) * 4;

        // emit 4 fire embers per frame
        for (let k = 0; k < 4; k++) {
          const i = eCur++ % MAX;
          ePos[i * 3] = p.x + (Math.random() - 0.5) * 0.6;
          ePos[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.4;
          ePos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.6;
          eVel[i * 3] = -dir.x * 1.5 + (Math.random() - 0.5) * 1.2;
          eVel[i * 3 + 1] = 0.6 + Math.random() * 1.2;
          eVel[i * 3 + 2] = -dir.z * 1.5 + (Math.random() - 0.5) * 1.2;
          eLife[i] = 0.7 + Math.random() * 0.7;
        }
      }
    }
    eGeo.attributes.position.needsUpdate = true;
  }

  return { group: g, trigger, update, state: st };
}

/* ------------------------------------------------------------------ */
/*  MYTHICAL UNICORN (মায়াবী ইউনিকর্ন — moonlit luminous unicorn)      */
/* ------------------------------------------------------------------ */
export function createUnicorn(scene, pos, heightFn) {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: 0x3b5998,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.15,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: 0xaee8ff,
    emissive: 0x56ccf2,
    emissiveIntensity: 1.4,
    roughness: 0.4,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xfff5c0,
    emissive: 0xffd76a,
    emissiveIntensity: 3.2,
    metalness: 0.6,
    roughness: 0.2,
  });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x99b3d1, metalness: 0.5, roughness: 0.3 });

  const pivot = new THREE.Group(); // allows graceful rearing
  g.add(pivot);

  // horse torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.92, 8, 16), coat);
  body.rotation.z = Math.PI / 2;
  body.position.y = 1.28;
  body.scale.set(1, 1, 0.85);
  body.castShadow = true;
  pivot.add(body);

  // arched neck & head
  const neckG = new THREE.Group();
  neckG.position.set(0.55, 1.42, 0);
  pivot.add(neckG);
  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 6, 12), coat);
  neck.position.set(0.14, 0.28, 0);
  neck.rotation.z = -0.45;
  neckG.add(neck);

  // flowing luminous mane along the neck
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 6), maneMat);
    m.position.set(0.02 + i * 0.04, 0.12 + i * 0.09, 0);
    m.rotation.z = 1.25;
    neckG.add(m);
  }

  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), coat);
  head.position.set(0.36, 0.56, 0);
  head.rotation.z = -1.15;
  neckG.add(head);

  // spiraled glowing horn!
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.62, 10), hornMat);
  horn.position.set(0.52, 0.86, 0);
  horn.rotation.z = -0.68;
  neckG.add(horn);

  // ears & luminous eyes
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 6), coat);
    ear.position.set(0.27, 0.72, s * 0.08);
    neckG.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), maneMat);
    eye.position.set(0.4, 0.61, s * 0.085);
    neckG.add(eye);
  });

  // flowing glowing tail
  const tailG = new THREE.Group();
  tailG.position.set(-0.68, 1.38, 0);
  pivot.add(tailG);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.22, -0.15, 0),
    new THREE.Vector3(-0.34, -0.55, 0),
    new THREE.Vector3(-0.46, -0.92, 0),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.075, 8, false), maneMat);
  tailG.add(tail);

  // 4 slender legs
  const legs = [];
  [[0.44, 1], [0.44, -1], [-0.46, 1], [-0.46, -1]].forEach(([x, sd]) => {
    const lg = new THREE.Group();
    lg.position.set(x, 1.15, sd * 0.15);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.44, 5, 10), coat);
    up.position.y = -0.26;
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.48, 5, 10), coat);
    lo.position.y = -0.74;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.09, 8), hoofMat);
    hoof.position.y = -1.04;
    lg.add(up, lo, hoof);
    pivot.add(lg);
    legs.push(lg);
  });

  const auraLight = new THREE.PointLight(0x7be0ff, 12, 22, 1.8);
  auraLight.position.set(0.3, 1.9, 0);
  pivot.add(auraLight);

  // shimmering stardust ring around unicorn
  const sCount = 55;
  const sPos = new Float32Array(sCount * 3);
  for (let i = 0; i < sCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.8 + Math.random() * 1.4;
    sPos[i * 3] = Math.cos(a) * r;
    sPos[i * 3 + 1] = 0.4 + Math.random() * 2.2;
    sPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  const stardust = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({ color: 0xbff2ff, size: 0.18, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  g.add(stardust);

  g.position.copy(pos);
  g.position.y = heightFn(pos.x, pos.z);
  g.scale.setScalar(1.12);
  scene.add(g);

  const st = { alerted: false, rearT: 0 };

  function update(dt, time, bikePos) {
    const dist = g.position.distanceTo(bikePos);
    stardust.rotation.y = time * 0.45;
    tailG.rotation.z = Math.sin(time * 3.5) * 0.18;
    auraLight.intensity = 10 + Math.sin(time * 3.2) * 3;

    // face toward the rider gently
    if (dist < 42) {
      const dx = bikePos.x - g.position.x;
      const dz = bikePos.z - g.position.z;
      const targetY = Math.atan2(-dz, dx) + 0.5;
      g.rotation.y += (targetY - g.rotation.y) * Math.min(1, dt * 1.8);
    }

    if (dist < 22 && !st.alerted) {
      st.alerted = true;
      st.rearT = 0;
    }

    if (st.alerted && st.rearT < 3.2) {
      st.rearT += dt;
      const rear = Math.sin(Math.min(st.rearT / 2.6, 1) * Math.PI);
      pivot.rotation.z = rear * 0.42;
      pivot.position.y = rear * 0.35;
      legs[0].rotation.z = rear * 0.9 + Math.sin(time * 12) * 0.2 * rear;
      legs[1].rotation.z = rear * 0.7 - Math.sin(time * 12) * 0.2 * rear;
      neckG.rotation.z = -rear * 0.25;
    } else {
      pivot.rotation.z += (0 - pivot.rotation.z) * Math.min(1, dt * 3);
      pivot.position.y += (0 - pivot.position.y) * Math.min(1, dt * 3);
      neckG.rotation.z = Math.sin(time * 1.4) * 0.12;
      legs[0].rotation.z = Math.sin(time * 2.2) * 0.08;
      legs[1].rotation.z = -Math.sin(time * 2.2) * 0.08;
    }
  }

  return { group: g, update, state: st };
}
