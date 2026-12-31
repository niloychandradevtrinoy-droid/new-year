// Light effects: fireflies, firefly "2027" formation, fireworks, sky lanterns, river lamps
import * as THREE from "three";
import { mulberry32, makeGlowTexture, sampleTextPoints, sampleMultiLineTextPoints } from "./util.js";

const glowVert = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  uniform float uScale;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position,1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
    vColor = aColor;
  }`;
const glowFrag = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main(){
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a = a*a;
    float core = smoothstep(0.12, 0.0, d);
    gl_FragColor = vec4(vColor * (a + core*1.5), a * vAlpha);
  }`;

/* ------------------------------------------------------------------ */
/*  AMBIENT FIREFLIES along the road (GPU animated)                     */
/* ------------------------------------------------------------------ */
export function createFireflies(scene, road, heightFn, count) {
  const rand = mulberry32(11);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const sp = road.samples[Math.floor(rand() * road.samples.length)];
    const x = sp.x + (rand() - 0.5) * 40;
    const z = sp.z + (rand() - 0.5) * 20;
    pos[i * 3] = x;
    pos[i * 3 + 1] = Math.max(heightFn(x, z), 0) + 0.4 + rand() * 3.5;
    pos[i * 3 + 2] = z;
    phase[i] = rand() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uAmt: { value: 0 }, uScale: { value: 300 } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime, uScale, uAmt;
      varying float vA;
      void main(){
        vec3 p = position;
        float t = uTime*0.35 + aPhase;
        p += vec3(sin(t*1.3)*1.2, sin(t*1.7+1.0)*0.5, cos(t*1.1)*1.2);
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mv;
        float blink = pow(max(sin(uTime*1.6 + aPhase*3.0), 0.0), 3.0);
        vA = blink * uAmt;
        gl_PointSize = (0.22 * uScale / -mv.z) * (0.6 + blink*0.6);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord-0.5);
        float a = smoothstep(0.5,0.0,d); a*=a;
        gl_FragColor = vec4(vec3(0.75,1.0,0.35)*(a+smoothstep(0.1,0.0,d)*2.0), a*vA);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return pts;
}

/* ------------------------------------------------------------------ */
/*  FIREFLY FORMATION ("HAPPY NEW YEAR / 2027 / <RECIPIENT>")          */
/* ------------------------------------------------------------------ */
export function createFireflyFormation(scene, count = 2400, recipientName = "Friend") {
  const group = new THREE.Group();
  const rand = mulberry32(5);
  const start = new Float32Array(count * 3);
  const target = new Float32Array(count * 3);
  const phase = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    start[i * 3] = (rand() - 0.5) * 34;
    start[i * 3 + 1] = rand() * 8 - 1;
    start[i * 3 + 2] = (rand() - 0.5) * 20;
    phase[i] = rand() * 100;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aTarget", new THREE.BufferAttribute(target, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));

  function buildBannerTexture(name) {
    const cleanName = (String(name || "Friend").trim() || "Friend").slice(0, 18);
    const W = 960;
    const H = 420;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    g.textAlign = "center";
    g.textBaseline = "middle";

    const lines = [
      { text: "HAPPY NEW YEAR", y: 105, maxFont: 90, color: "#fff3c2", glow: "#ffcf4a", family: "Georgia, serif" },
      { text: "2027", y: 222, maxFont: 128, color: "#ffffff", glow: "#ffd466", family: "Georgia, serif" },
      { text: cleanName, y: 338, maxFont: 86, color: "#ffe99e", glow: "#ffbe3b", family: "'Noto Sans Bengali', Georgia, serif" },
    ];

    for (const line of lines) {
      let sz = line.maxFont;
      g.font = `700 ${sz}px ${line.family}`;
      const w = g.measureText(line.text).width;
      if (w > 860) {
        sz = Math.max(32, Math.floor((sz * 860) / w));
        g.font = `700 ${sz}px ${line.family}`;
      }
      g.shadowColor = line.glow;
      g.shadowBlur = 24;
      g.fillStyle = line.color;
      g.fillText(line.text, W / 2, line.y);
      g.shadowBlur = 8;
      g.fillText(line.text, W / 2, line.y);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  let bannerTex = buildBannerTexture(recipientName);
  const bannerMat = new THREE.MeshBasicMaterial({
    map: bannerTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(21, 9.2), bannerMat);
  bannerMesh.position.set(0, 2.4, -0.15);
  group.add(bannerMesh);

  function fillTargets(name) {
    const cleanName = (String(name || "Friend").trim() || "Friend").slice(0, 18);
    const localRand = mulberry32(99);
    const targets = sampleMultiLineTextPoints(
      [
        { text: "HAPPY NEW YEAR", y: 105, maxFont: 90, family: "Georgia, serif" },
        { text: "2027", y: 222, maxFont: 128, family: "Georgia, serif" },
        { text: cleanName, y: 338, maxFont: 86, family: "'Noto Sans Bengali', Georgia, serif" },
      ],
      count,
      localRand
    );
    for (let i = 0; i < count; i++) {
      target[i * 3] = targets[i][0] * 10.5;
      target[i * 3 + 1] = targets[i][1] * 10.5 + 2.4;
      target[i * 3 + 2] = (localRand() - 0.5) * 0.35;
    }
    geo.attributes.aTarget.needsUpdate = true;

    const old = bannerTex;
    bannerTex = buildBannerTexture(cleanName);
    bannerMat.map = bannerTex;
    bannerMat.needsUpdate = true;
    old.dispose();
  }
  fillTargets(recipientName);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uAmt: { value: 0 }, uScale: { value: 300 } },
    vertexShader: /* glsl */ `
      attribute vec3 aTarget; attribute float aPhase;
      uniform float uTime, uMorph, uScale, uAmt;
      varying float vA;
      void main(){
        float m = smoothstep(0.0, 1.0, clamp(uMorph*1.4 - fract(aPhase*0.137)*0.4, 0.0, 1.0));
        float t = uTime*0.4 + aPhase;
        vec3 wander = vec3(sin(t*1.3)*1.5, sin(t*1.7)*0.7, cos(t*1.1)*1.5);
        vec3 p = mix(position + wander, aTarget + wander*0.03, m);
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mv;
        float blink = mix(pow(max(sin(uTime*1.8 + aPhase*3.0),0.0),2.0), 0.85 + 0.15*sin(uTime*3.2+aPhase), m);
        vA = blink * uAmt;
        gl_PointSize = 0.65 * uScale / -mv.z * (0.78 + blink*0.42);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord-0.5);
        float a = smoothstep(0.5,0.0,d); a*=a;
        gl_FragColor = vec4(vec3(1.0,0.93,0.52)*(a*1.3+smoothstep(0.16,0.0,d)*2.2), min(1.0, a*vA*1.35));
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);

  group.visible = false;
  group.setRecipient = fillTargets;
  group.setScale = (scale) => {
    mat.uniforms.uScale.value = scale;
  };
  group.setMorph = (morph, time) => {
    const m = Math.max(0, Math.min(1, morph));
    mat.uniforms.uTime.value = time;
    mat.uniforms.uMorph.value = m;
    mat.uniforms.uAmt.value = Math.max(0, Math.min(1, m / 0.2));
    // Smoothly illuminate the razor-sharp glowing text banner as fireflies converge
    const bannerT = Math.max(0, Math.min(1, (m - 0.45) / 0.55));
    bannerMat.opacity = bannerT * bannerT * (3 - 2 * bannerT) * 0.95;
  };

  scene.add(group);
  return group;
}

/* ------------------------------------------------------------------ */
/*  WISH-FLIES — big glowing orbs the user taps (task)                  */
/* ------------------------------------------------------------------ */
export function createWishFlies(scene) {
  const tex = makeGlowTexture(THREE, "rgba(255,255,230,1)", "rgba(200,255,120,0.35)");
  const list = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xd8ff8a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(0.9);
    s.visible = false;
    scene.add(s);
    list.push({ sprite: s, home: new THREE.Vector3(), alive: false, phase: i * 1.7, dying: 0 });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/*  FIREWORKS                                                          */
/* ------------------------------------------------------------------ */
export function createFireworks(scene, onBoom) {
  const MAX = 9000;
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const alpha = new Float32Array(MAX);
  const size = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const maxLife = new Float32Array(MAX);
  const drag = new Float32Array(MAX);
  const grav = new Float32Array(MAX);
  const sparkle = new Uint8Array(MAX);
  let cursor = 0;
  let aliveCount = 0;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 300 } },
    vertexShader: glowVert,
    fragmentShader: glowFrag,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  // flash lights (hidden when idle so they cost 0 GPU shader work during forest ride)
  const flashes = [];
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 120, 1.6);
    l.visible = false;
    scene.add(l);
    flashes.push(l);
  }
  let flashIdx = 0;
  const flashInfo = { color: new THREE.Color(0xffffff), intensity: 0 };

  const rockets = [];
  const rand = Math.random;
  const tmpC = new THREE.Color();

  function emit(p, v, c, lf, sz, dr = 0.985, g = 3.2, spk = 0) {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    if (life[i] <= 0) aliveCount++;
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    vel[i * 3] = v.x; vel[i * 3 + 1] = v.y; vel[i * 3 + 2] = v.z;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    life[i] = lf; maxLife[i] = lf; size[i] = sz; alpha[i] = 1; drag[i] = dr; grav[i] = g; sparkle[i] = spk;
  }

  const PALETTE = [0xffd27a, 0xff4d6d, 0x6ee7ff, 0xb388ff, 0x7dff9a, 0xffffff, 0xff9f43, 0xff6ad5];
  const textCache = {};

  function burst(p, type, color) {
    const c1 = new THREE.Color(color ?? PALETTE[Math.floor(rand() * PALETTE.length)]);
    const c2 = new THREE.Color(PALETTE[Math.floor(rand() * PALETTE.length)]);
    const v = new THREE.Vector3();
    const n = type === "willow" ? 340 : type === "text" ? 900 : 380;
    if (type === "text") {
      const key = color || "2027";
      if (!textCache[key]) textCache[key] = sampleTextPoints(key, 900, Math.random);
      const pts = textCache[key];
      const gold = new THREE.Color(0xffd98a);
      for (let i = 0; i < pts.length; i++) {
        v.copy(api.right).multiplyScalar(pts[i][0] * 60).addScaledVector(api.up, pts[i][1] * 60);
        v.x += (rand() - 0.5) * 0.6;
        emit(p, v, gold, 3.6 + rand() * 0.6, 1.0, 0.9, 0.3, 1);
      }
    } else if (type === "heart") {
      const red = new THREE.Color(0xff3b6b);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        v.copy(api.right).multiplyScalar(x * 2.0).addScaledVector(api.up, y * 2.0);
        emit(p, v, red, 2.8, 1.1, 0.92, 0.9);
      }
    } else if (type === "ring") {
      const axis = new THREE.Vector3(rand() - 0.5, 1, rand() - 0.5).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        v.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(24 + rand()).applyQuaternion(q);
        emit(p, v, i % 2 ? c1 : c2, 2.2, 1.0, 0.95, 2.2);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const u = rand() * 2 - 1, th = rand() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        const sp = type === "willow" ? 17 + rand() * 4 : 22 + rand() * 6;
        v.set(r * Math.cos(th), u, r * Math.sin(th)).multiplyScalar(sp);
        if (type === "willow") emit(p, v, tmpC.set(0xffc46b), 4 + rand(), 0.9, 0.94, 4.5, 1);
        else emit(p, v, rand() < 0.75 ? c1 : c2, 2 + rand() * 0.8, 1.0, 0.955, 3.0, rand() < 0.3 ? 1 : 0);
      }
    }
    const f = flashes[flashIdx++ % flashes.length];
    f.position.copy(p);
    f.color.copy(type === "heart" ? new THREE.Color(0xff3b6b) : c1);
    f.intensity = 900;
    f.visible = true;
    flashInfo.color.copy(f.color);
    flashInfo.intensity = 1.0;
    onBoom && onBoom(p);
  }

  function launch(from, to, type, color) {
    rockets.push({ p: from.clone(), from: from.clone(), to: to.clone(), t: 0, dur: 1.4 + rand() * 0.5, type, color });
  }

  const api = {
    launch, burst, update, material: mat, flashInfo,
    right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0),
    get active() { return rockets.length; },
  };
  const tv = new THREE.Vector3();
  const trailC = new THREE.Color(0xffc890);
  function update(dt) {
    // Fade flash lights & water flash reflection
    let maxF = 0;
    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i];
      if (!f.visible) continue;
      f.intensity *= Math.pow(0.02, dt);
      if (f.intensity <= 0.5) {
        f.intensity = 0;
        f.visible = false;
      } else if (f.intensity > maxF) {
        maxF = f.intensity;
        flashInfo.color.copy(f.color);
      }
    }
    flashInfo.intensity = Math.min(1, maxF / 650);

    // Zero-cost early return when no fireworks are active
    if (rockets.length === 0 && aliveCount === 0) return;

    for (let r = rockets.length - 1; r >= 0; r--) {
      const k = rockets[r];
      k.t += dt / k.dur;
      const e = 1 - Math.pow(1 - Math.min(k.t, 1), 2);
      k.p.lerpVectors(k.from, k.to, e);
      k.p.x += Math.sin(k.t * 20) * 0.05;
      for (let j = 0; j < 2; j++) emit(k.p, tv.set((rand() - 0.5) * 0.8, -1 - rand(), (rand() - 0.5) * 0.8), trailC, 0.5 + rand() * 0.3, 0.55, 0.9, 1);
      if (k.t >= 1) {
        burst(k.p, k.type, k.color);
        rockets.splice(r, 1);
      }
    }
    let remaining = 0;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) {
        if (alpha[i] !== 0) alpha[i] = 0;
        continue;
      }
      life[i] -= dt;
      if (life[i] <= 0) {
        life[i] = 0;
        alpha[i] = 0;
        continue;
      }
      remaining++;
      const d = Math.pow(drag[i], dt * 60);
      vel[i * 3] *= d;
      vel[i * 3 + 1] = vel[i * 3 + 1] * d - grav[i] * dt;
      vel[i * 3 + 2] *= d;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const lt = life[i] / maxLife[i];
      let a = Math.min(1, lt * 2.2);
      if (sparkle[i] && lt < 0.6) a *= Math.random() < 0.5 ? 1 : 0.15;
      alpha[i] = Math.max(0, a);
    }
    aliveCount = remaining;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
  }

  return api;
}

/* ------------------------------------------------------------------ */
/*  SKY LANTERNS (fanush)                                              */
/* ------------------------------------------------------------------ */
export function createSkyLanterns(scene) {
  const tex = makeGlowTexture(THREE, "rgba(255,200,120,1)", "rgba(255,120,40,0.25)");
  const paperGeo = new THREE.CylinderGeometry(0.3, 0.22, 0.6, 14, 1, true);
  const list = [];
  function release(origin, n = 30, spread = 10) {
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const paper = new THREE.Mesh(
        paperGeo,
        new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xff8a2a, emissiveIntensity: 2.5 + Math.random() * 1.5, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
      );
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
      glow.scale.setScalar(2.2);
      g.add(paper, glow);
      g.position.set(origin.x + (Math.random() - 0.5) * spread, origin.y + Math.random() * 1.5, origin.z + (Math.random() - 0.5) * spread);
      scene.add(g);
      list.push({ g, vy: 0.7 + Math.random() * 0.6, phase: Math.random() * 10, delay: i * 0.25 + Math.random() * 0.4, age: 0 });
    }
  }
  function update(dt, time) {
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i];
      l.age += dt;
      if (l.age < l.delay) {
        l.g.visible = false;
        continue;
      }
      l.g.visible = true;
      l.g.position.y += l.vy * dt;
      l.g.position.x += Math.sin(time * 0.4 + l.phase) * 0.4 * dt + 0.25 * dt;
      l.g.position.z += Math.cos(time * 0.3 + l.phase) * 0.3 * dt;
      l.g.children[0].material.emissiveIntensity = 2.5 + Math.sin(time * 9 + l.phase) * 0.4;
      if (l.g.position.y > 120) {
        scene.remove(l.g);
        list.splice(i, 1);
      }
    }
  }
  return { release, update };
}

/* ------------------------------------------------------------------ */
/*  RIVER LAMPS (floating prodip)                                      */
/* ------------------------------------------------------------------ */
export function createRiverLamps(scene) {
  const tex = makeGlowTexture(THREE, "rgba(255,220,140,1)", "rgba(255,140,40,0.3)");
  const baseGeo = new THREE.CylinderGeometry(0.16, 0.1, 0.07, 10);
  const leafGeo = new THREE.CircleGeometry(0.32, 10);
  leafGeo.rotateX(-Math.PI / 2);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2c4a1a, roughness: 0.8, side: THREE.DoubleSide });
  const flameMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb050, emissiveIntensity: 10 });
  const flameGeo = new THREE.SphereGeometry(0.035, 8, 6);
  flameGeo.scale(1, 1.8, 1);
  const list = [];
  function spawn(p, flow) {
    const g = new THREE.Group();
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.04;
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.14;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
    glow.scale.setScalar(0.9);
    glow.position.y = 0.16;
    g.add(leaf, base, flame, glow);
    g.position.copy(p);
    scene.add(g);
    list.push({ g, flow: flow.clone(), phase: Math.random() * 10 });
    return g;
  }
  function update(dt, time) {
    list.forEach((l) => {
      l.g.position.addScaledVector(l.flow, dt);
      l.g.position.y = 0.02 + Math.sin(time * 1.5 + l.phase) * 0.02;
      l.g.rotation.y += dt * 0.1;
      l.g.children[3].material.opacity = 0.7 + Math.sin(time * 11 + l.phase) * 0.15;
    });
  }
  return { spawn, update, list };
}


/* ------------------------------------------------------------------ */
/*  BICYCLE SPARKLE TRAIL + FLOATING MUSICAL NOTES (when humming)      */
/* ------------------------------------------------------------------ */
function makeNoteTexture(symbol) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.font = "bold 88px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(255, 215, 120, 0.9)";
  g.shadowBlur = 18;
  g.fillStyle = "#ffe8a3";
  g.fillText(symbol, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTrailFX(scene) {
  // wheel dust / golden trail sparks
  const MAX = 180;
  const pos = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  let cur = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({
    color: 0xffd78a,
    size: 0.16,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new THREE.Points(geo, mat);
  dust.frustumCulled = false;
  scene.add(dust);

  // floating musical notes for humming ("gun-guniye gaan")
  const noteTex = [makeNoteTexture("♪"), makeNoteTexture("♫")];
  const notes = [];
  let noteTimer = 0;

  function update(dt, time, bikePos, speed, humming) {
    if (speed > 1.5) {
      const emitN = speed > 10 ? 3 : 1;
      for (let k = 0; k < emitN; k++) {
        const i = cur++ % MAX;
        pos[i * 3] = bikePos.x + (Math.random() - 0.5) * 0.4;
        pos[i * 3 + 1] = bikePos.y + 0.08 + Math.random() * 0.15;
        pos[i * 3 + 2] = bikePos.z + (Math.random() - 0.5) * 0.4;
        vel[i * 3] = (Math.random() - 0.5) * 0.7;
        vel[i * 3 + 1] = 0.45 + Math.random() * 0.65;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
        life[i] = 0.65 + Math.random() * 0.45;
      }
    }
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) {
        pos[i * 3 + 1] = -999;
        continue;
      }
      life[i] -= dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true;

    // spawn floating musical notes when rider is humming
    if (humming) {
      noteTimer -= dt;
      if (noteTimer <= 0) {
        noteTimer = 0.65 + Math.random() * 0.45;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: noteTex[Math.floor(Math.random() * noteTex.length)],
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
          })
        );
        sp.position.set(bikePos.x + (Math.random() - 0.5) * 0.4, bikePos.y + 1.85, bikePos.z + (Math.random() - 0.5) * 0.4);
        sp.scale.setScalar(0.45);
        scene.add(sp);
        notes.push({ sp, age: 0, phase: Math.random() * 6 });
      }
    }
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      n.age += dt;
      n.sp.position.y += dt * 1.15;
      n.sp.position.x += Math.sin(time * 3 + n.phase) * dt * 0.45;
      n.sp.material.opacity = Math.max(0, 1 - n.age / 2.2);
      n.sp.scale.setScalar(0.42 + n.age * 0.14);
      if (n.age >= 2.2) {
        scene.remove(n.sp);
        n.sp.material.dispose();
        notes.splice(i, 1);
      }
    }
  }
  return { update };
}

/* ------------------------------------------------------------------ */
/*  SHOOTING STARS across the midnight sky                             */
/* ------------------------------------------------------------------ */
export function createShootingStars(scene) {
  const stars = [];
  let timer = 2.5;
  const mat = new THREE.LineBasicMaterial({ color: 0xfff4d2, transparent: true, opacity: 0.9 });

  function update(dt, focus, night) {
    if (night > 0.35) {
      timer -= dt;
      if (timer <= 0) {
        timer = 2.2 + Math.random() * 3.8;
        const start = new THREE.Vector3(
          focus.x + (Math.random() - 0.5) * 180,
          55 + Math.random() * 45,
          focus.z - 80 - Math.random() * 90
        );
        const dir = new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 30), -18 - Math.random() * 14, (Math.random() - 0.5) * 20);
        const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone().addScaledVector(dir, -0.14)]);
        const line = new THREE.Line(geo, mat.clone());
        scene.add(line);
        stars.push({ line, pos: start, dir, age: 0, dur: 0.85 + Math.random() * 0.4 });
      }
    }
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.age += dt;
      s.pos.addScaledVector(s.dir, dt);
      const arr = s.line.geometry.attributes.position.array;
      arr[0] = s.pos.x; arr[1] = s.pos.y; arr[2] = s.pos.z;
      arr[3] = s.pos.x - s.dir.x * 0.16; arr[4] = s.pos.y - s.dir.y * 0.16; arr[5] = s.pos.z - s.dir.z * 0.16;
      s.line.geometry.attributes.position.needsUpdate = true;
      s.line.material.opacity = Math.max(0, 1 - s.age / s.dur);
      if (s.age >= s.dur) {
        scene.remove(s.line);
        s.line.geometry.dispose();
        s.line.material.dispose();
        stars.splice(i, 1);
      }
    }
  }
  return { update };
}


/* ------------------------------------------------------------------ */
/*  FALLING PERSONALIZED BENGALI NOTES & "HAPPY NEW YEAR" CARDS        */
/* ------------------------------------------------------------------ */
export function createNoteDrop(scene, recipientName = "Friend", senderName = "Someone Special") {
  const POOL = 28;
  const THEMES = [
    { bg: "#0d1633", border: "#ffd97d", fg: "#fff2c6", sub: "#ffb8cc" },
    { bg: "#fff9ec", border: "#c78b20", fg: "#1c0e03", sub: "#8f1d32" },
    { bg: "#3b0c22", border: "#ffd97d", fg: "#fff0c2", sub: "#ffd4e3" },
    { bg: "#0c2b29", border: "#f5d48a", fg: "#fff6d6", sub: "#9efae8" },
  ];

  function drawCard(line1, line2, theme) {
    const W = 768;
    const H = 384;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");

    // Crisp card background + high-contrast ornate double border
    g.fillStyle = theme.bg;
    g.fillRect(0, 0, W, H);

    g.strokeStyle = theme.border;
    g.lineWidth = 14;
    g.strokeRect(14, 14, W - 28, H - 28);
    g.lineWidth = 3;
    g.strokeRect(32, 32, W - 64, H - 64);

    // Corner sparkles
    g.fillStyle = theme.border;
    g.font = "36px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("✦", 62, 62);
    g.fillText("✦", W - 62, 62);
    g.fillText("✦", 62, H - 62);
    g.fillText("✦", W - 62, H - 62);

    // Auto-fit crisp bold typography
    const drawFit = (text, y, maxFont, color, family) => {
      let sz = maxFont;
      g.font = `700 ${sz}px ${family}`;
      while (sz > 30 && g.measureText(text).width > W - 110) {
        sz -= 2;
        g.font = `700 ${sz}px ${family}`;
      }
      g.fillStyle = color;
      g.fillText(text, W / 2, y);
    };

    drawFit(line1, 148, 62, theme.fg, "'Noto Sans Bengali', Georgia, serif");
    drawFit(line2, 248, 52, theme.sub, "'Noto Sans Bengali', Georgia, serif");

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function buildTextures(to, from) {
    const t = (String(to || "Friend").trim() || "Friend").slice(0, 20);
    const f = (String(from || "Someone Special").trim() || "Someone Special").slice(0, 20);
    const cards = [
      ["শুভ নববর্ষ ২০২৭", `প্রিয় ${t} ✨`],
      ["HAPPY NEW YEAR 2027", `Dear ${t}! 🎆`],
      [`${t}, নতুন বছর হোক`, "স্বপ্নের মতো সুন্দর! 🌟"],
      ["সবসময় হাসিখুশি থেকো", `প্রিয় ${t} 💛`],
      ["HAPPY NEW YEAR!", "শুভ নববর্ষ ২০২৭ 🎉"],
      ["অনেক ভালোবাসা ও শুভেচ্ছা", `— ইতি ${f} 💌`],
      [`${t}, তোমার জীবন`, "আলোয় ভরে উঠুক! ✨"],
      ["WELCOME 2027", `স্বাগতম নতুন বছর, ${t}! 🎊`],
    ];
    return cards.map(([l1, l2], i) => drawCard(l1, l2, THEMES[i % THEMES.length]));
  }

  let textures = buildTextures(recipientName, senderName);
  const geo = new THREE.PlaneGeometry(3.8, 1.95);
  const pool = [];
  let cursor = 0;
  let activeCount = 0;
  let cardScale = 1.0;

  for (let i = 0; i < POOL; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: textures[i % textures.length],
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
      fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    pool.push({
      mesh,
      active: false,
      vx: 0,
      vy: 0,
      vz: 0,
      phase: Math.random() * 10,
    });
  }

  function spawnOne(x, y, z, vxSpread = 1.6, vyMin = -0.85, vyMax = -1.25) {
    const n = pool[cursor++ % POOL];
    if (!n.active) activeCount++;
    n.active = true;
    n.mesh.visible = true;
    n.mesh.position.set(x, y, z);
    n.mesh.scale.setScalar(cardScale);
    n.mesh.material.opacity = 1;
    n.vx = (Math.random() - 0.5) * vxSpread;
    n.vy = vyMin + Math.random() * (vyMax - vyMin);
    n.vz = (Math.random() - 0.5) * vxSpread;
  }

  function setCardScale(s) {
    cardScale = s;
    for (let i = 0; i < POOL; i++) {
      pool[i].mesh.scale.setScalar(s);
    }
  }

  function dropFrom(worldPos, count = 1) {
    for (let i = 0; i < count; i++) {
      spawnOne(
        worldPos.x + (Math.random() - 0.5) * 2.4,
        worldPos.y + (Math.random() - 0.5) * 0.6,
        worldPos.z + (Math.random() - 0.5) * 2.4
      );
    }
  }

  function shower(centerPos, count = 10) {
    for (let i = 0; i < count; i++) {
      spawnOne(
        centerPos.x + (Math.random() - 0.5) * 22,
        centerPos.y + (Math.random() - 0.5) * 8,
        centerPos.z + (Math.random() - 0.5) * 10,
        1.1,
        -0.8,
        -1.2
      );
    }
  }

  function setNames(to, from) {
    const old = textures;
    textures = buildTextures(to, from);
    for (let i = 0; i < POOL; i++) {
      pool[i].mesh.material.map = textures[i % textures.length];
      pool[i].mesh.material.needsUpdate = true;
    }
    old.forEach((tex) => tex.dispose());
  }

  function update(dt, time, camera) {
    if (activeCount === 0) return;
    let rem = 0;
    for (let i = 0; i < POOL; i++) {
      const n = pool[i];
      if (!n.active) continue;
      const p = n.mesh.position;
      p.x += (n.vx + Math.sin(time * 1.9 + n.phase) * 0.75) * dt;
      p.y += n.vy * dt;
      p.z += (n.vz + Math.cos(time * 1.6 + n.phase) * 0.55) * dt;

      // Always keep cards upright & cleanly facing the camera with gentle paper sway!
      if (camera) {
        n.mesh.quaternion.copy(camera.quaternion);
      }
      n.mesh.rotateZ(Math.sin(time * 1.8 + n.phase) * 0.22);
      n.mesh.rotateX(Math.sin(time * 1.3 + n.phase) * 0.12);

      if (p.y < 1.6) {
        n.mesh.material.opacity = Math.max(0, p.y / 1.6);
      }
      if (p.y <= 0.05) {
        n.active = false;
        n.mesh.visible = false;
        continue;
      }
      rem++;
    }
    activeCount = rem;
  }

  return { dropFrom, shower, setNames, setCardScale, update };
}
