// The Sundarbans world: road, terrain, river, mangrove forest, village, sky & time-of-day
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { mulberry32, fbm, smoothstep, lerp, clamp } from "./util.js";

export const ROAD_Y = 0.42;
export const WATER_Y = 0;

export function riverX(z) {
  return -70 + 10 * Math.sin(z * 0.01);
}

/* ------------------------------------------------------------------ */
/*  ROAD                                                               */
/* ------------------------------------------------------------------ */
export function createRoad() {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const z = 20 - i * 34;
    const x = 11 * Math.sin(i * 0.95) + 5 * Math.sin(i * 2.0);
    pts.push(new THREE.Vector3(x, ROAD_Y, z));
  }
  pts.push(new THREE.Vector3(-16, ROAD_Y, -276));
  pts.push(new THREE.Vector3(-28, ROAD_Y, -296));
  pts.push(new THREE.Vector3(-37, ROAD_Y, -308));
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  curve.arcLengthDivisions = 2000;
  const length = curve.getLength();

  // spatial grid of samples for fast distance queries
  const N = 900;
  const samples = curve.getSpacedPoints(N);
  const cell = 16;
  const grid = new Map();
  samples.forEach((p, i) => {
    const k = Math.floor(p.x / cell) + "," + Math.floor(p.z / cell);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  function distance(x, z) {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let best = Infinity;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const arr = grid.get(cx + a + "," + (cz + b));
        if (!arr) continue;
        for (const i of arr) {
          const dx = samples[i].x - x, dz = samples[i].z - z;
          const d = dx * dx + dz * dz;
          if (d < best) best = d;
        }
      }
    return Math.sqrt(best);
  }
  return { curve, length, samples, distance };
}

/* ------------------------------------------------------------------ */
/*  TERRAIN                                                            */
/* ------------------------------------------------------------------ */
export function makeHeightFn(road) {
  function base(x, z) {
    let h = 0.55 + fbm(x * 0.025, z * 0.025, 4) * 1.3;
    const creek = 1 - smoothstep(0.0, 0.06, Math.abs(fbm(x * 0.009 + 5.3, z * 0.009 - 3.1, 3)));
    h -= creek * 1.7;
    const dr = Math.abs(x - riverX(z));
    const rm = 1 - smoothstep(16, 30, dr);
    return h * (1 - rm) - 3.2 * rm;
  }
  return function height(x, z) {
    const d = road.distance(x, z);
    const k = 1 - smoothstep(2.6, 7.5, d);
    return lerp(base(x, z), ROAD_Y - 0.04, k);
  };
}

function noiseCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}

export function createTerrain(scene, heightFn) {
  const W = 230, D = 460, SX = 64, SZ = 110;
  const geo = new THREE.PlaneGeometry(W, D, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(-20, 0, -155);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMud = new THREE.Color(0x2b2118), cWet = new THREE.Color(0x1d1712);
  const cGrass = new THREE.Color(0x2f3a1d), cMoss = new THREE.Color(0x3d4524);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightFn(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.15, z * 0.15, 2) * 0.5 + 0.5;
    if (h < 0.15) tmp.copy(cWet).lerp(cMud, smoothstep(-0.6, 0.15, h));
    else tmp.copy(cMud).lerp(n > 0.5 ? cMoss : cGrass, smoothstep(0.15, 0.9, h));
    tmp.multiplyScalar(0.8 + n * 0.4);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const detail = new THREE.CanvasTexture(
    noiseCanvas(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = 200 + Math.random() * 55;
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    })
  );
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.repeat.set(90, 290);
  detail.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detail });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

export function createRoadMesh(scene, road) {
  const N = 260, width = 3.6;
  const positions = [], uvs = [], indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  let vAcc = 0;
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = road.curve.getPointAt(t);
    const tan = road.curve.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    if (prev) vAcc += p.distanceTo(prev);
    prev = p;
    for (let s = 0; s <= 2; s++) {
      const u = s / 2;
      const off = (u - 0.5) * width;
      const edge = Math.abs(u - 0.5) * 2;
      positions.push(p.x + side.x * off, ROAD_Y + 0.025 - edge * edge * 0.05, p.z + side.z * off);
      uvs.push(u, vAcc / 6);
    }
  }
  for (let i = 0; i < N; i++)
    for (let s = 0; s < 2; s++) {
      const a = i * 3 + s, b = a + 3;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const tex = new THREE.CanvasTexture(
    noiseCanvas(256, 512, (g, w, h) => {
      g.fillStyle = "#5a4634";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const v = 60 + Math.random() * 70;
        g.fillStyle = `rgba(${v + 20},${v},${v - 18},${Math.random() * 0.5})`;
        g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
      }
      // tyre ruts
      [0.32, 0.68].forEach((r) => {
        g.fillStyle = "rgba(30,22,15,0.45)";
        g.fillRect(r * w - 9, 0, 18, h);
        g.fillStyle = "rgba(20,15,10,0.35)";
        g.fillRect(r * w - 4, 0, 8, h);
      });
      // grassy edges
      const eg = g.createLinearGradient(0, 0, w, 0);
      eg.addColorStop(0, "rgba(40,50,22,0.95)");
      eg.addColorStop(0.1, "rgba(40,50,22,0)");
      eg.addColorStop(0.9, "rgba(40,50,22,0)");
      eg.addColorStop(1, "rgba(40,50,22,0.95)");
      g.fillStyle = eg;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = "rgba(20,15,10,0.25)";
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 18, 4 + Math.random() * 10, 0, 0, 7);
        g.fill();
      }
    })
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  SINGLE-PASS GLSL WATER (locked 60 FPS — no double scene render!)   */
/* ------------------------------------------------------------------ */
export function createWater(scene) {
  const geo = new THREE.PlaneGeometry(900, 900, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sunDirection: { value: new THREE.Vector3(0.3, 0.6, -0.7).normalize() },
      sunColor: { value: new THREE.Color(0xffc890) },
      waterColor: { value: new THREE.Color(0x0e1f1b) },
      skyTop: { value: new THREE.Color(0x070b20) },
      skyHorizon: { value: new THREE.Color(0x1c2550) },
      fogColor: { value: new THREE.Color(0x141c36) },
      fogDensity: { value: 0.012 },
      flashColor: { value: new THREE.Color(0xffffff) },
      flashAmt: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, fogDensity, flashAmt;
      uniform vec3 sunDirection, sunColor, waterColor, skyTop, skyHorizon, fogColor, flashColor;
      varying vec3 vWorldPos;

      float wave(vec2 p, vec2 dir, float freq, float speed) {
        return sin(dot(p, dir) * freq + time * speed);
      }

      vec3 getNormal(vec2 p) {
        float e = 0.25;
        float h = 0.0;
        vec2 d1 = normalize(vec2(0.8, 0.45));
        vec2 d2 = normalize(vec2(-0.45, 0.9));
        vec2 d3 = normalize(vec2(0.3, -0.95));
        vec2 d4 = normalize(vec2(-0.92, -0.35));

        float h0 =
          wave(p, d1, 0.35, 1.1) * 0.26 +
          wave(p, d2, 0.62, 1.55) * 0.16 +
          wave(p, d3, 1.15, 2.2) * 0.09 +
          wave(p, d4, 2.05, 2.9) * 0.045;
        float hx =
          wave(p + vec2(e, 0.0), d1, 0.35, 1.1) * 0.26 +
          wave(p + vec2(e, 0.0), d2, 0.62, 1.55) * 0.16 +
          wave(p + vec2(e, 0.0), d3, 1.15, 2.2) * 0.09 +
          wave(p + vec2(e, 0.0), d4, 2.05, 2.9) * 0.045;
        float hz =
          wave(p + vec2(0.0, e), d1, 0.35, 1.1) * 0.26 +
          wave(p + vec2(0.0, e), d2, 0.62, 1.55) * 0.16 +
          wave(p + vec2(0.0, e), d3, 1.15, 2.2) * 0.09 +
          wave(p + vec2(0.0, e), d4, 2.05, 2.9) * 0.045;

        return normalize(vec3((h0 - hx) * 1.4, 1.0, (h0 - hz) * 1.4));
      }

      void main() {
        vec3 n = getNormal(vWorldPos.xz);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(n, V), 0.0);

        // Schlick Fresnel
        float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.0);

        // Sky reflection blend
        vec3 R = reflect(-V, n);
        float skyT = pow(clamp(R.y, 0.0, 1.0), 0.65);
        vec3 skyRefl = mix(skyHorizon, skyTop, skyT);

        // Shimmering sun/moon specular highlight path
        vec3 L = normalize(sunDirection);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.0), 120.0) * 1.85;
        float broad = pow(max(dot(n, H), 0.0), 18.0) * 0.22;

        // Firework flash shimmer on the river
        float rip = 0.55 + 0.45 * sin(vWorldPos.x * 0.5 + time * 4.0) * cos(vWorldPos.z * 0.4 - time * 3.0);
        vec3 fwRefl = flashColor * flashAmt * fresnel * rip * 0.8;

        vec3 col = mix(waterColor, skyRefl, fresnel * 0.88);
        col += sunColor * (spec + broad) * smoothstep(-0.08, 0.2, L.y);
        col += fwRefl;

        // Exponential squared fog matching scene.fog
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
        col = mix(col, fogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(geo, mat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(-20, WATER_Y, -155);
  water.receiveShadow = false;
  scene.add(water);
  return water;
}

/* ------------------------------------------------------------------ */
/*  SKY DOME                                                           */
/* ------------------------------------------------------------------ */
export function createSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color() },
      horizonColor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 0.1, -1) },
      sunColor: { value: new THREE.Color(1, 0.7, 0.4) },
      sunAmt: { value: 1 },
      moonDir: { value: new THREE.Vector3(0.4, 0.5, -0.6).normalize() },
      moonAmt: { value: 0 },
      starsAmt: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor, horizonColor, sunColor, sunDir, moonDir;
      uniform float sunAmt, moonAmt, starsAmt, time;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(smoothstep(-0.02, 0.6, h), 0.7));
        col = mix(col, horizonColor*0.55, smoothstep(0.0, -0.25, h));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * (pow(sd, 6.0)*0.45 + pow(sd, 60.0)*0.6) * sunAmt;
        col += sunColor * smoothstep(0.9993, 0.9997, sd) * 6.0 * sunAmt;
        float md = max(dot(d, normalize(moonDir)), 0.0);
        float disk = smoothstep(0.99965, 0.99975, md);
        float crater = 0.85 + 0.15*sin(d.x*900.0)*sin(d.y*700.0);
        col += vec3(0.95,0.97,1.0) * disk * crater * 2.6 * moonAmt;
        col += vec3(0.35,0.45,0.7) * pow(md, 40.0) * 0.35 * moonAmt;
        vec3 sp = floor(d*420.0);
        float s = hash(sp);
        float tw = 0.6 + 0.4*sin(time*2.0 + s*90.0);
        float star = step(0.9978, s) * tw * smoothstep(0.02, 0.35, h);
        col += vec3(0.9,0.95,1.0) * star * starsAmt * 1.6;
        // sunlit evening clouds above the horizon
        float ch = max(h, 0.02);
        vec2 cuv = d.xz / (ch + 0.16) * 1.45 + vec2(time * 0.008, -time * 0.005);
        float c1 = sin(cuv.x * 1.7 + cos(cuv.y * 1.3)) * 0.5 + 0.5;
        float c2 = sin(cuv.x * 3.8 - cuv.y * 2.9 + 1.2) * 0.5 + 0.5;
        float cloud = smoothstep(0.56, 0.88, c1 * 0.65 + c2 * 0.35) * smoothstep(0.03, 0.16, h) * smoothstep(0.68, 0.18, h);
        vec3 cloudBase = mix(topColor * 0.9, horizonColor * 1.15, 0.65);
        vec3 cloudRim = mix(horizonColor, sunColor, 0.55) * (0.45 + 0.55 * pow(sd, 3.0));
        vec3 cloudCol = mix(cloudBase, cloudRim, 0.35 + 0.45 * c2);
        col = mix(col, cloudCol, cloud * 0.52);
        // milky haze + magical emerald/violet aurora ribbons at dusk/night
        float band = exp(-pow((d.x*0.6 + d.y*0.8 - 0.35)*3.0, 2.0));
        col += vec3(0.12,0.12,0.2) * band * starsAmt * 0.35 * smoothstep(0.0, 0.4, h);
        float aurWave = sin(d.x*6.0 + time*0.25) * 0.14 + sin(d.z*5.0 - time*0.18) * 0.1;
        float aurBand = exp(-pow((h - 0.32 + aurWave)*6.5, 2.0));
        float aurCurtain = 0.5 + 0.5 * sin(d.x*22.0 + d.z*14.0 + time*0.7);
        vec3 aurCol = mix(vec3(0.12, 0.85, 0.65), vec3(0.55, 0.3, 0.95), 0.5 + 0.5*sin(d.x*4.0 + time*0.2));
        col += aurCol * aurBand * aurCurtain * starsAmt * 0.32 * smoothstep(0.06, 0.25, h);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  VEGETATION TEXTURES                                                */
/* ------------------------------------------------------------------ */
function leafClusterTexture(rand) {
  const c = noiseCanvas(256, 256, (g, w, h) => {
    for (let i = 0; i < 230; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 100;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const hue = 80 + rand() * 35, sat = 30 + rand() * 30, lig = 14 + rand() * 24;
      g.save();
      g.translate(x, y);
      g.rotate(rand() * Math.PI * 2);
      g.fillStyle = `hsl(${hue},${sat}%,${lig}%)`;
      g.beginPath();
      g.ellipse(0, 0, 13 + rand() * 6, 5 + rand() * 2.5, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `hsla(${hue},${sat}%,${lig + 14}%,0.6)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-12, 0);
      g.lineTo(12, 0);
      g.stroke();
      g.restore();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function frondTexture(rand) {
  const c = noiseCanvas(64, 512, (g, w, h) => {
    g.strokeStyle = "#3b4a22";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(32, h);
    g.stroke();
    for (let y = 10; y < h - 6; y += 7) {
      const len = 30 * Math.sin((y / h) * Math.PI) + 4;
      [-1, 1].forEach((s) => {
        const hue = 75 + rand() * 25, lig = 18 + rand() * 16;
        g.fillStyle = `hsl(${hue},40%,${lig}%)`;
        g.save();
        g.translate(32, y);
        g.rotate(s * (0.9 + rand() * 0.2));
        g.beginPath();
        g.ellipse(0, -len / 2, 2.4, len / 2, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grassTexture(rand) {
  const c = noiseCanvas(128, 128, (g, w, h) => {
    for (let i = 0; i < 70; i++) {
      const x = 10 + rand() * 108;
      const hh = 50 + rand() * 75;
      const bend = (rand() - 0.5) * 30;
      g.strokeStyle = `hsl(${70 + rand() * 30},${35 + rand() * 20}%,${18 + rand() * 20}%)`;
      g.lineWidth = 1.5 + rand() * 2;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x + bend * 0.3, h - hh * 0.6, x + bend, h - hh);
      g.stroke();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/*  TREE TEMPLATES                                                     */
/* ------------------------------------------------------------------ */
function prep(g) {
  g.deleteAttribute("uv");
  const ni = g.index ? g : mergeVertices(g);
  return ni;
}

function mangroveTemplate(rand) {
  const wood = [];
  const H = 4.6 + rand() * 2.2;
  const bend = (rand() - 0.5) * 0.9;
  const trunk = new THREE.CylinderGeometry(0.09, 0.2, H, 8, 6, true);
  trunk.translate(0, H / 2 + 0.5, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const t = tp.getY(i) / (H + 0.5);
    tp.setX(i, tp.getX(i) + bend * t * t);
  }
  wood.push(prep(trunk));
  const top = new THREE.Vector3(bend, H + 0.5, 0);
  const clusters = [top.clone().add(new THREE.Vector3(0, 0.6, 0))];
  const up = new THREE.Vector3(0, 1, 0);
  const nb = 3;
  for (let b = 0; b < nb; b++) {
    const y = H * (0.55 + rand() * 0.35) + 0.5;
    const t = (y - 0.5) / H;
    const start = new THREE.Vector3(bend * t * t, y, 0);
    const ang = (b / nb) * Math.PI * 2 + rand() * 0.8;
    const dir = new THREE.Vector3(Math.cos(ang), 0.7 + rand() * 0.6, Math.sin(ang)).normalize();
    const len = 1.4 + rand() * 1.6;
    const br = new THREE.CylinderGeometry(0.035, 0.07, len, 5, 1, true);
    br.translate(0, len / 2, 0);
    br.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    br.translate(start.x, start.y, start.z);
    wood.push(prep(br));
    clusters.push(start.clone().addScaledVector(dir, len));
  }
  // stilt / prop roots
  const nr = 4;
  for (let r = 0; r < nr; r++) {
    const ang = (r / nr) * Math.PI * 2 + rand() * 0.5;
    const sy = 0.7 + rand() * 1.1;
    const reach = 0.9 + rand() * 0.9;
    const c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, sy, 0),
      new THREE.Vector3(Math.cos(ang) * reach * 0.55, sy + 0.25, Math.sin(ang) * reach * 0.55),
      new THREE.Vector3(Math.cos(ang) * reach, -0.4, Math.sin(ang) * reach)
    );
    wood.push(prep(new THREE.TubeGeometry(c, 4, 0.032 + rand() * 0.02, 3, false)));
  }
  const woodGeo = mergeGeometries(wood);
  woodGeo.computeVertexNormals();

  // foliage cards with spherical normals
  const cards = [];
  clusters.forEach((cc, ci) => {
    const n = ci === 0 ? 6 : 4;
    const rad = ci === 0 ? 1.4 : 1.1;
    for (let k = 0; k < n; k++) {
      const s = 1.8 + rand() * 0.9;
      const pl = new THREE.PlaneGeometry(s, s);
      const off = new THREE.Vector3((rand() - 0.5) * 2, (rand() - 0.35) * 1.2, (rand() - 0.5) * 2).multiplyScalar(rad);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI));
      pl.applyQuaternion(q);
      pl.translate(cc.x + off.x, cc.y + off.y, cc.z + off.z);
      const p = pl.attributes.position, nrm = pl.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3(p.getX(i) - cc.x, p.getY(i) - cc.y + 0.4, p.getZ(i) - cc.z).normalize();
        nrm.setXYZ(i, v.x, v.y, v.z);
      }
      cards.push(pl);
    }
  });
  const leafGeo = mergeGeometries(cards);
  return { woodGeo, leafGeo };
}

function nipaTemplate(rand) {
  const fronds = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const L = 2.6 + rand() * 1.6;
    const pl = new THREE.PlaneGeometry(0.6, L, 1, 3);
    pl.translate(0, L / 2, 0);
    const p = pl.attributes.position;
    const elev = 0.35 + rand() * 0.6; // radians from vertical
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      const t = y / L;
      // arc forward and droop at the tip
      const a = elev + t * t * 1.1;
      p.setXYZ(k, p.getX(k), Math.cos(elev) * y - Math.sin(a) * 0 - t * t * L * 0.35, Math.sin(a) * y * 0.9);
    }
    pl.computeVertexNormals();
    pl.rotateY((i / n) * Math.PI * 2 + rand() * 0.4);
    fronds.push(pl);
  }
  return mergeGeometries(fronds);
}

/* ------------------------------------------------------------------ */
/*  FOREST SCATTER                                                     */
/* ------------------------------------------------------------------ */
export function createForest(scene, road, heightFn, lowPower, clearings = []) {
  const rand = mulberry32(2027);
  const group = new THREE.Group();
  scene.add(group);

  const leafTex = leafClusterTexture(rand);
  const barkTex = new THREE.CanvasTexture(
    noiseCanvas(128, 128, (g, w, h) => {
      g.fillStyle = "#564436";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 180; i++) {
        const x = rand() * w;
        const lw = 1 + rand() * 3.5;
        g.fillStyle = rand() > 0.45 ? "rgba(32,22,15,0.45)" : "rgba(122,98,74,0.35)";
        g.fillRect(x, 0, lw, h);
      }
      for (let i = 0; i < 90; i++) {
        g.fillStyle = "rgba(42,30,22,0.28)";
        g.fillRect(rand() * w, rand() * h, 6 + rand() * 14, 1.5);
      }
    })
  );
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.colorSpace = THREE.SRGBColorSpace;
  const barkMat = new THREE.MeshLambertMaterial({ map: barkTex, color: 0x8b7664 });
  const leafMat = new THREE.MeshLambertMaterial({
    map: leafTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    color: 0xffffff,
  });

  const VARIANTS = 4;
  const total = lowPower ? 130 : 200;
  const templates = Array.from({ length: VARIANTS }, () => mangroveTemplate(rand));
  const placements = templates.map(() => []);

  const tmpM = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const pV = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const inClearing = (x, z, pad = 0) => {
    for (let i = 0; i < clearings.length; i++) {
      const c = clearings[i];
      const dx = x - c.x, dz = z - c.z;
      const r = c.r + pad;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };
  const blocked = (x, z, r) => road.distance(x, z) < r || inClearing(x, z);

  let tries = 0;
  let placed = 0;
  while (placed < total && tries < total * 14) {
    tries++;
    const sp = road.samples[Math.floor(rand() * road.samples.length)];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = 6 + Math.pow(rand(), 1.6) * 70;
    const x = sp.x + side * dist + (rand() - 0.5) * 10;
    const z = sp.z + (rand() - 0.5) * 12;
    if (blocked(x, z, 6.2)) continue;
    const h = heightFn(x, z);
    if (h < -1.2) continue;
    if (z > 45 && x > -30) continue; // keep village clear
    const sc = 0.78 + rand() * 0.75;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    s.set(sc, sc * (0.85 + rand() * 0.35), sc);
    pV.set(x, h, z);
    tmpM.compose(pV, q, s);
    placements[placed % VARIANTS].push(tmpM.clone());
    placed++;
  }

  const col = new THREE.Color();
  templates.forEach((t, vi) => {
    const list = placements[vi];
    const wood = new THREE.InstancedMesh(t.woodGeo, barkMat, list.length);
    const leaves = new THREE.InstancedMesh(t.leafGeo, leafMat, list.length);
    list.forEach((m, i) => {
      wood.setMatrixAt(i, m);
      leaves.setMatrixAt(i, m);
      col.setHSL(0.22 + rand() * 0.07, 0.25 + rand() * 0.2, 0.55 + rand() * 0.35);
      leaves.setColorAt(i, col);
    });
    wood.castShadow = false;
    leaves.castShadow = false;
    wood.receiveShadow = false;
    leaves.receiveShadow = false;
    group.add(wood, leaves);
  });

  // Golpata / nipa palms near water & road edges
  const nipaMat = new THREE.MeshLambertMaterial({
    map: frondTexture(rand),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const nipaGeo = nipaTemplate(rand);
  const nipaCount = lowPower ? 70 : 110;
  const nipa = new THREE.InstancedMesh(nipaGeo, nipaMat, nipaCount);
  let ni = 0;
  tries = 0;
  while (ni < nipaCount && tries < nipaCount * 16) {
    tries++;
    const sp = road.samples[Math.floor(rand() * road.samples.length)];
    const side = rand() < 0.5 ? -1 : 1;
    const x = sp.x + side * (4.8 + rand() * 30);
    const z = sp.z + (rand() - 0.5) * 8;
    if (blocked(x, z, 4.6)) continue;
    const h = heightFn(x, z);
    if (h < -0.7 || h > 1.3) continue;
    const sc = 0.72 + rand() * 0.68;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    s.set(sc, sc, sc);
    pV.set(x, Math.max(h, -0.2), z);
    tmpM.compose(pV, q, s);
    nipa.setMatrixAt(ni, tmpM);
    col.setHSL(0.2 + rand() * 0.06, 0.3, 0.6 + rand() * 0.4);
    nipa.setColorAt(ni, col);
    ni++;
  }
  nipa.count = ni;
  nipa.castShadow = false;
  group.add(nipa);

  // pneumatophores (breathing roots poking from the mud)
  const pnCount = lowPower ? 300 : 550;
  const pnGeo = new THREE.ConeGeometry(0.022, 0.34, 4, 1);
  pnGeo.translate(0, 0.17, 0);
  const pn = new THREE.InstancedMesh(pnGeo, new THREE.MeshLambertMaterial({ color: 0x4a3c30 }), pnCount);
  let pi = 0;
  tries = 0;
  while (pi < pnCount && tries < pnCount * 6) {
    tries++;
    const sp = road.samples[Math.floor(rand() * road.samples.length)];
    const x = sp.x + (rand() < 0.5 ? -1 : 1) * (3.4 + rand() * 40);
    const z = sp.z + (rand() - 0.5) * 6;
    if (blocked(x, z, 3.2)) continue;
    const h = heightFn(x, z);
    if (h < -0.35 || h > 0.75) continue;
    const sc = 0.6 + rand() * 1.1;
    q.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.3, 0, (rand() - 0.5) * 0.3));
    s.set(1, sc, 1);
    pV.set(x, h - 0.05, z);
    tmpM.compose(pV, q, s);
    pn.setMatrixAt(pi++, tmpM);
  }
  pn.count = pi;
  group.add(pn);

  // grass / reeds along road verges
  const grassMat = new THREE.MeshLambertMaterial({
    map: grassTexture(rand),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const g1 = new THREE.PlaneGeometry(1.2, 0.8);
  g1.translate(0, 0.4, 0);
  const g2 = g1.clone().rotateY(Math.PI / 2);
  const grassGeo = mergeGeometries([g1, g2]);
  const grassCount = lowPower ? 350 : 620;
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  let gi = 0;
  tries = 0;
  while (gi < grassCount && tries < grassCount * 6) {
    tries++;
    const sp = road.samples[Math.floor(rand() * road.samples.length)];
    const x = sp.x + (rand() < 0.5 ? -1 : 1) * (2.0 + rand() * 9);
    const z = sp.z + (rand() - 0.5) * 6;
    if (blocked(x, z, 1.9) || inClearing(x, z, -2.5)) continue;
    const h = heightFn(x, z);
    if (h < -0.1) continue;
    const sc = 0.6 + rand() * 0.9;
    q.setFromAxisAngle(yAxis, rand() * Math.PI);
    s.set(sc, sc * (0.8 + rand() * 0.6), sc);
    pV.set(x, h, z);
    tmpM.compose(pV, q, s);
    grass.setMatrixAt(gi, tmpM);
    col.setHSL(0.18 + rand() * 0.07, 0.3, 0.6 + rand() * 0.35);
    grass.setColorAt(gi, col);
    gi++;
  }
  grass.count = gi;
  grass.receiveShadow = false;
  group.add(grass);

  return group;
}

/* ------------------------------------------------------------------ */
/*  VILLAGE (start) + SIGNBOARD                                        */
/* ------------------------------------------------------------------ */
export function createVillage(scene, road, heightFn) {
  const group = new THREE.Group();
  const mudMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
  const thatchTex = new THREE.CanvasTexture(
    noiseCanvas(128, 128, (g, w, h) => {
      g.fillStyle = "#7a6232";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.strokeStyle = `hsla(${38 + Math.random() * 12},45%,${22 + Math.random() * 30}%,0.8)`;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 4, y + 8 + Math.random() * 10);
        g.stroke();
      }
    })
  );
  thatchTex.colorSpace = THREE.SRGBColorSpace;
  thatchTex.wrapS = thatchTex.wrapT = THREE.RepeatWrapping;
  thatchTex.repeat.set(3, 2);
  const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTex, roughness: 1 });
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 2.2 });

  const huts = [
    [10, 22, 0.4],
    [-11, 14, -0.3],
    [13, 4, 0.9],
    [-12, -4, 2.6],
  ];
  const lanternOrbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const lanternOrbMat = new THREE.MeshBasicMaterial({ color: 0xffc66e });
  huts.forEach(([x, z, ry], i) => {
    const hut = new THREE.Group();
    const w = 4.2, d = 3.4, hgt = 2.2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), mudMat);
    body.position.y = hgt / 2;
    body.castShadow = body.receiveShadow = true;
    hut.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.9, 4, 1), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1, 1.05);
    roof.position.y = hgt + 0.9;
    roof.castShadow = true;
    hut.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), windowMat);
    win.position.set(0.8, 1.3, d / 2 + 0.01);
    hut.add(win);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.5), new THREE.MeshStandardMaterial({ color: 0x3a2a1c }));
    door.position.set(-0.9, 0.75, d / 2 + 0.01);
    hut.add(door);
    hut.position.set(x, heightFn(x, z) - 0.05, z);
    hut.rotation.y = ry;
    if (i < 2) {
      const orb = new THREE.Mesh(lanternOrbGeo, lanternOrbMat);
      orb.position.set(0.8, 1.5, d / 2 + 0.35);
      hut.add(orb);
    }
    group.add(hut);
  });

  // Banana / coconut style trunks near village
  // Signboard
  const c = noiseCanvas(512, 200, (g, w, h) => {
    g.fillStyle = "#2f5132";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#e9e3c9";
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = "#f3eed8";
    g.textAlign = "center";
    g.font = "bold 64px 'Hind Siliguri', sans-serif";
    g.fillText("সুন্দরবন  →", w / 2, 92);
    g.font = "600 40px Georgia, serif";
    g.fillText("Sundarbans  ·  12 km", w / 2, 155);
  });
  const signTex = new THREE.CanvasTexture(c);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 0.05), [
    new THREE.MeshStandardMaterial({ color: 0x2f5132 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5132 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5132 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5132 }),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5132 }),
  ]);
  board.position.y = 1.9;
  board.castShadow = true;
  sign.add(board);
  [-0.75, 0.75].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 6), new THREE.MeshStandardMaterial({ color: 0x4a3626 }));
    post.position.set(x, 1.15, -0.05);
    post.castShadow = true;
    sign.add(post);
  });
  const t = road.curve.getUtoTmapping(0, 40);
  const sp = road.curve.getPointAt(t);
  const tan = road.curve.getTangentAt(t);
  const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
  sign.position.copy(sp).addScaledVector(side, 2.6);
  sign.position.y = ROAD_Y - 0.05;
  sign.lookAt(sp.x - tan.x * 10, sign.position.y, sp.z - tan.z * 10);
  group.add(sign);

  scene.add(group);
  return { group };
}

/* ------------------------------------------------------------------ */
/*  LIGHTING + SHONDHA EVENING TWILIGHT THEME (সন্ধ্যার থিম)           */
/* ------------------------------------------------------------------ */
const KEYS = [
  { p: 0.0,  elev: 6.0,  az: -20, top: 0x3b4d8a, hor: 0xff9a52, fog: 0xd47d54, key: 0xffad66, keyI: 2.5,  hemi: 0.85, stars: 0.08, moon: 0.2,  sunAmt: 1.0,  exp: 1.0,  fogD: 0.0095 },
  { p: 0.25, elev: 1.5,  az: -15, top: 0x2c2b66, hor: 0xf4684e, fog: 0x9e4b52, key: 0xff8a58, keyI: 1.85, hemi: 0.68, stars: 0.3,  moon: 0.45, sunAmt: 0.9,  exp: 1.02, fogD: 0.010 },
  { p: 0.5,  elev: -1.8, az: -10, top: 0x1e1d52, hor: 0xb8476e, fog: 0x5c3054, key: 0xf09278, keyI: 1.25, hemi: 0.56, stars: 0.7,  moon: 0.8,  sunAmt: 0.55, exp: 1.06, fogD: 0.0105 },
  { p: 0.78, elev: -4.0, az: -4,  top: 0x161846, hor: 0x7d3560, fog: 0x3b2349, key: 0xdba2b8, keyI: 1.0,  hemi: 0.48, stars: 0.95, moon: 1.0,  sunAmt: 0.28, exp: 1.08, fogD: 0.010 },
  { p: 1.0,  elev: -5.5, az: 0,   top: 0x13163e, hor: 0x6b2f5a, fog: 0x301e42, key: 0xe6b4c8, keyI: 0.95, hemi: 0.46, stars: 1.0,  moon: 1.0,  sunAmt: 0.18, exp: 1.1,  fogD: 0.0095 },
];

export function createLighting(scene) {
  const hemi = new THREE.HemisphereLight(0x9fb4ff, 0x2a2016, 0.75);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  const sc = key.shadow.camera;
  sc.left = -12;
  sc.right = 12;
  sc.top = 12;
  sc.bottom = -12;
  sc.near = 2;
  sc.far = 95;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target);

  // Single permanent shared dynamic accent light — zero shader recompilation mid-ride!
  const accentLight = new THREE.PointLight(0xffb56b, 0, 26, 1.8);
  accentLight.position.set(0, 5, 0);
  scene.add(accentLight);

  const moonDirBase = new THREE.Vector3(-0.45, 0.55, -0.7).normalize();
  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  const tmpTop = new THREE.Color();
  const tmpHor = new THREE.Color();
  const tmpFog = new THREE.Color();
  const tmpKey = new THREE.Color();
  const tmpWhite = new THREE.Color(0xffffff);
  const tmpGround = new THREE.Color(0x36241a).multiplyScalar(0.65);
  const tmpWaterDay = new THREE.Color(0x1f1d28);
  const tmpWaterNight = new THREE.Color(0x16132c);
  const tmpSunUpVec = new THREE.Vector3();
  const state = { sunDir: new THREE.Vector3(), keyDir: new THREE.Vector3(), night: 0 };
  const sampleOut = {
    elev: 0, az: 0, top: tmpTop, hor: tmpHor, fog: tmpFog, key: tmpKey,
    keyI: 0, hemi: 0, stars: 0, moon: 0, sunAmt: 0, exp: 1, fogD: 0.012,
  };

  function sample(p) {
    p = clamp(p, 0, 1);
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = smoothstep(a.p, b.p, p);
    sampleOut.elev = lerp(a.elev, b.elev, t);
    sampleOut.az = lerp(a.az, b.az, t);
    sampleOut.top.copy(tmpA.set(a.top)).lerp(tmpB.set(b.top), t);
    sampleOut.hor.copy(tmpA.set(a.hor)).lerp(tmpB.set(b.hor), t);
    sampleOut.fog.copy(tmpA.set(a.fog)).lerp(tmpB.set(b.fog), t);
    sampleOut.key.copy(tmpA.set(a.key)).lerp(tmpB.set(b.key), t);
    sampleOut.keyI = lerp(a.keyI, b.keyI, t);
    sampleOut.hemi = lerp(a.hemi, b.hemi, t);
    sampleOut.stars = lerp(a.stars, b.stars, t);
    sampleOut.moon = lerp(a.moon, b.moon, t);
    sampleOut.sunAmt = lerp(a.sunAmt, b.sunAmt, t);
    sampleOut.exp = lerp(a.exp, b.exp, t);
    sampleOut.fogD = lerp(a.fogD, b.fogD, t);
    return sampleOut;
  }

  function update(p, ctx) {
    const k = sample(p);
    const el = THREE.MathUtils.degToRad(k.elev), az = THREE.MathUtils.degToRad(k.az);
    state.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    // key light: from the sun while it is up, from the moon at night
    const sunUp = smoothstep(-3, 3, k.elev);
    tmpSunUpVec.set(state.sunDir.x, Math.max(state.sunDir.y, 0.12), state.sunDir.z);
    state.keyDir.copy(moonDirBase).lerp(tmpSunUpVec, sunUp).normalize();
    state.night = 1 - sunUp;

    key.color.copy(k.key);
    key.intensity = k.keyI;
    hemi.intensity = k.hemi * 1.18;
    hemi.color.copy(k.top).lerp(tmpWhite, 0.35);
    hemi.groundColor.copy(tmpGround);

    const focus = ctx.focus;
    key.position.copy(focus).addScaledVector(state.keyDir, 70);
    key.target.position.copy(focus);

    const u = ctx.sky.material.uniforms;
    u.topColor.value.copy(k.top);
    u.horizonColor.value.copy(k.hor);
    u.sunDir.value.copy(state.sunDir);
    u.sunAmt.value = k.sunAmt;
    u.moonDir.value.copy(moonDirBase);
    u.moonAmt.value = k.moon;
    u.starsAmt.value = k.stars;

    ctx.scene.fog.color.copy(k.fog);
    ctx.scene.fog.density = k.fogD;
    ctx.renderer.toneMappingExposure = k.exp;

    const wu = ctx.water.material.uniforms;
    wu.sunDirection.value.copy(sunUp > 0.5 ? state.sunDir : moonDirBase);
    wu.sunColor.value.copy(k.key);
    wu.waterColor.value.copy(tmpWaterDay).lerp(tmpWaterNight, state.night);
    wu.skyTop.value.copy(k.top);
    wu.skyHorizon.value.copy(k.hor);
    wu.fogColor.value.copy(k.fog);
    wu.fogDensity.value = k.fogD;
    return k;
  }

  return { hemi, key, accentLight, update, state };
}
