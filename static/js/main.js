import * as THREE from "three";
import { clamp, lerp, smoothstep, damp } from "./util.js";
import {
  ROAD_Y,
  WATER_Y,
  riverX,
  createRoad,
  makeHeightFn,
  createTerrain,
  createRoadMesh,
  createWater,
  createSky,
  createForest,
  createVillage,
  createLighting,
} from "./world.js";
import {
  createCyclist,
  createDeerHerd,
  createTiger,
  createBoat,
  createFireFalcon,
  createUnicorn,
  createHelicopter,
} from "./actors.js";
import {
  createFireflies,
  createFireflyFormation,
  createWishFlies,
  createFireworks,
  createSkyLanterns,
  createRiverLamps,
  createTrailFX,
  createShootingStars,
  createNoteDrop,
} from "./effects.js";
import { Soundscape } from "./sound.js";

/* ------------------------------------------------------------------ */
/*  URL PARAMS & PERSONALIZATION                                       */
/* ------------------------------------------------------------------ */
const params = new URLSearchParams(window.location.search);
const isSharedLink = params.has("to") || params.has("from");
if (isSharedLink) document.body.classList.add("shared-view");
let recipient = (params.get("to") || "Friend").trim().slice(0, 40) || "Friend";
let sender = (params.get("from") || "Someone Special").trim().slice(0, 40) || "Someone Special";

function syncNames() {
  document.querySelectorAll(".js-to").forEach((el) => (el.textContent = recipient));
  document.querySelectorAll(".js-from").forEach((el) => (el.textContent = sender));
  const inTo = document.getElementById("input-to");
  const inFrom = document.getElementById("input-from");
  if (inTo && !inTo.value) inTo.value = recipient;
  if (inFrom && !inFrom.value) inFrom.value = sender;
}
syncNames();

/* ------------------------------------------------------------------ */
/*  DOM REFERENCES (MINIMAL, ZERO CLUTTER)                             */
/* ------------------------------------------------------------------ */
const container = document.getElementById("canvas-container");
const introEl = document.getElementById("intro");
const loadingEl = document.getElementById("loading");
const btnBegin = document.getElementById("btn-begin");
const hudEl = document.getElementById("hud");
const journeyFill = document.getElementById("journey-fill");
const subtitleEl = document.getElementById("subtitle");
const subBnEl = document.getElementById("sub-bn");
const taskEl = document.getElementById("task");
const taskProgEl = document.getElementById("task-progress");
const taskBtnEl = document.getElementById("task-btn");
const countdownEl = document.getElementById("countdown");
const finaleEl = document.getElementById("finale");
const finaleMsgEl = document.getElementById("finale-msg");
const skyHintEl = document.getElementById("sky-hint");
const btnQuality = document.getElementById("btn-quality");
const btnSound = document.getElementById("btn-sound");
const btnHeli = document.getElementById("btn-heli");

/* ------------------------------------------------------------------ */
/*  RENDERER, SCENE, CAMERA (LOCKED 60 FPS + MOBILE RESPONSIVE)        */
/* ------------------------------------------------------------------ */
const lowPower =
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

const renderer = new THREE.WebGLRenderer({ antialias: !lowPower, powerPreference: "high-performance" });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setSize(window.innerWidth, window.innerHeight);
let highQuality = false;
function applyQualityMode() {
  const ratio = highQuality
    ? Math.min(window.devicePixelRatio, 1.5)
    : Math.min(window.devicePixelRatio, 1.2);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = highQuality;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (btnQuality) {
    btnQuality.title = highQuality ? "Mode: HD (tap for 60 FPS)" : "Mode: 60 FPS (tap for HD)";
    btnQuality.innerHTML = highQuality
      ? '<i class="bi bi-brightness-high"></i>'
      : '<i class="bi bi-speedometer2"></i>';
  }
  updatePointScales();
}
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd47d54, 0.0095);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1400);

/* ------------------------------------------------------------------ */
/*  ROAD, CLEARINGS & WORLD                                            */
/* ------------------------------------------------------------------ */
const road = createRoad();
const heightFn = makeHeightFn(road);

const UP = new THREE.Vector3(0, 1, 0);
function roadFrame(u, outPos = new THREE.Vector3(), outTan = new THREE.Vector3(), outRight = new THREE.Vector3()) {
  const uu = clamp(u, 0, 1);
  road.curve.getPointAt(uu, outPos);
  road.curve.getTangentAt(uu, outTan).normalize();
  outRight.crossVectors(outTan, UP).normalize();
  return { pos: outPos, tan: outTan, right: outRight };
}

const deerFrame = roadFrame(0.16);
const tigerFrame = roadFrame(0.45);
const uniFrame = roadFrame(0.60);

const clearings = [
  {
    x: deerFrame.pos.x + deerFrame.right.x * 3.2 + deerFrame.tan.x * 7,
    z: deerFrame.pos.z + deerFrame.right.z * 3.2 + deerFrame.tan.z * 7,
    r: 10,
  },
  {
    x: tigerFrame.pos.x - tigerFrame.right.x * 4.0 + tigerFrame.tan.x * 8,
    z: tigerFrame.pos.z - tigerFrame.right.z * 4.0 + tigerFrame.tan.z * 8,
    r: 10,
  },
  {
    x: uniFrame.pos.x + uniFrame.right.x * 4.0 + uniFrame.tan.x * 10,
    z: uniFrame.pos.z + uniFrame.right.z * 4.0 + uniFrame.tan.z * 10,
    r: 11,
  },
];

createTerrain(scene, heightFn);
createRoadMesh(scene, road);
const water = createWater(scene);
const sky = createSky(scene);
createForest(scene, road, heightFn, lowPower, clearings);
const village = createVillage(scene, road, heightFn);
const lighting = createLighting(scene);

const cyclist = createCyclist(scene);
const sound = new Soundscape();

// 1. Spotted deer right in the open clearing
const deerPositions = [
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 2.5).addScaledVector(deerFrame.tan, 6.2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 3.8).addScaledVector(deerFrame.tan, 8.2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 2.2).addScaledVector(deerFrame.tan, 9.8),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 4.4).addScaledVector(deerFrame.tan, 6.6),
];
const deer = createDeerHerd(scene, deerPositions, heightFn);

// 2. Blazing Fire Falcon
const fireFalcon = createFireFalcon(scene);

// 3. Full Royal Bengal Tiger
const tiger = createTiger(scene, tigerFrame, heightFn);

// 4. Mythical Unicorn
const unicorn = createUnicorn(scene, uniFrame, heightFn);

// 5. Country boat on the evening river
const boatObj = createBoat(scene);
const boat = boatObj.group;
const endFrame = roadFrame(0.995);
boat.position.set(riverX(endFrame.pos.z) + 4, WATER_Y + 0.08, endFrame.pos.z - 22);
boat.rotation.y = Math.PI * 0.45;

// Effects
const fireflies = createFireflies(scene, road, heightFn, lowPower ? 300 : 580);
const formation = createFireflyFormation(scene, lowPower ? 650 : 900, recipient);
const wishFlies = createWishFlies(scene);
const fireworks = createFireworks(scene, (p) => {
  sound.boom(p.distanceTo(camera.position));
});
const lanterns = createSkyLanterns(scene);
const riverLamps = createRiverLamps(scene);
const trailFX = createTrailFX(scene);
const shootingStars = createShootingStars(scene);
const helicopter = createHelicopter(scene);
const noteDrop = createNoteDrop(scene, recipient, sender);

// Re-render Bengali canvas textures once fonts finish loading
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    noteDrop.setNames(recipient, sender);
    formation.setRecipient(recipient);
  });
}

// Forest-clearing placement for firefly formation
const formFrame = roadFrame(0.77);
formation.position.copy(formFrame.pos).addScaledVector(formFrame.tan, 16);
formation.position.y = ROAD_Y + 3.8;
formation.lookAt(formFrame.pos.x, formation.position.y, formFrame.pos.z);

function callHelicopterDrop() {
  const focus = new THREE.Vector3(endFrame.pos.x - 10, 0, endFrame.pos.z - 12);
  sound.helicopterPass();
  helicopter.trigger(focus, (dropPos) => {
    noteDrop.dropFrom(dropPos, 1);
  });
}

function updatePointScales() {
  const s = window.innerHeight * renderer.getPixelRatio() * 0.55;
  fireflies.material.uniforms.uScale.value = s;
  formation.setScale(s);
  fireworks.material.uniforms.uScale.value = s;
}

/* ------------------------------------------------------------------ */
/*  RESPONSIVE CAMERA FOR PORTRAIT & LANDSCAPE PHONES                  */
/* ------------------------------------------------------------------ */
function updateResponsiveCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(h, 1);
  const isPortrait = aspect < 0.75;

  camera.aspect = aspect;
  camera.fov = aspect < 1 ? clamp(48 / Math.pow(aspect, 0.48), 54, 72) : 48;
  camera.updateProjectionMatrix();

  renderer.setSize(w, h);
  noteDrop.setCardScale(isPortrait ? 0.74 : 1.0);
  if (story.stage === "finale") {
    formation.scale.setScalar(isPortrait ? 0.66 : 1.05);
  } else {
    formation.scale.setScalar(isPortrait ? 0.68 : 1.0);
  }
  updatePointScales();
}

/* ------------------------------------------------------------------ */
/*  VOICE LINES & STORY STATE                                          */
/* ------------------------------------------------------------------ */
const VOICE_IDS = [
  "01_start",
  "02_deer",
  "03_deer_after",
  "04_falcon",
  "05_tiger",
  "06_tiger_after",
  "07_unicorn",
  "08_flies",
  "09_formation",
  "10_lamps",
  "11_countdown",
  "12_midnight",
];
sound.preloadVoices(VOICE_IDS);

const DONE = { deer: false, tiger: false, flies: false, lamps: false, midnight: false };

const story = {
  started: false,
  u: 0.005,
  speed: 0,
  targetSpeed: 13.0,
  stage: "intro", // intro | ride | task_deer | event_falcon | task_tiger | event_unicorn | task_flies | formation | task_lamps | countdown | finale
  stageTime: 0,
  taskCount: 0,
  formationMorph: 0,
  countdownVal: 6,
  fwTimer: 0,
  heliTimer: 16,
  freeSky: false,
  wishFetched: false,
  waveTimer: 0,
  lookTargetYaw: 0,
  lookTargetPitch: 0,
  voiceBusy: false,
  triggered: new Set(),
};

applyQualityMode();
updateResponsiveCamera();

let sceneSpeechSeq = 0;
let subFadeTimer = null;

function speakScene(id, bn) {
  const mySeq = ++sceneSpeechSeq;
  clearTimeout(subFadeTimer);

  story.voiceBusy = true;
  subtitleEl.classList.remove("out");
  subBnEl.textContent = bn || "";
  subtitleEl.classList.add("in");

  return sound.playVoiceLine(id, bn).then(() => {
    if (mySeq !== sceneSpeechSeq) return;
    subFadeTimer = setTimeout(() => {
      if (mySeq !== sceneSpeechSeq) return;
      story.voiceBusy = false;
      subtitleEl.classList.remove("in");
      subtitleEl.classList.add("out");
    }, 700);
  });
}

function showTask({ btnText, progress = 0, onBtn }) {
  taskProgEl.style.width = `${clamp(progress, 0, 100)}%`;
  if (btnText) {
    taskBtnEl.textContent = btnText;
    taskBtnEl.classList.remove("d-none");
    taskBtnEl.onclick = onBtn;
  } else {
    taskBtnEl.classList.add("d-none");
    taskBtnEl.onclick = null;
  }
  taskEl.classList.add("show");
}

function setTaskProgress(pct) {
  taskProgEl.style.width = `${clamp(pct, 0, 100)}%`;
}

function hideTask() {
  taskEl.classList.remove("show");
  taskBtnEl.onclick = null;
}

function fetchFinalWish() {
  if (story.wishFetched) return;
  story.wishFetched = true;
  fetch("/api/wish")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.message) finaleMsgEl.textContent = d.message;
    })
    .catch(() => {});
}

/* ------------------------------------------------------------------ */
/*  TASKS & CREATURE SHOWCASES                                         */
/* ------------------------------------------------------------------ */
const BN_NUMS = ["০", "১", "২", "৩"];

function startDeerTask() {
  story.stage = "task_deer";
  story.stageTime = 0;
  story.lookTargetYaw = -0.5;
  speakScene("02_deer", "আরে বাহ! চিত্রা হরিণের দল! একটু বেল বাজিয়ে ওদের শুভেচ্ছা জানাই!");
  showTask({ btnText: "বেল বাজাও 🔔", progress: 0, onBtn: finishDeerTask });
}

function finishDeerTask() {
  if (story.stage !== "task_deer") return;
  sound.bell();
  sound.rustle();
  deer.triggerRun((pos) => {
    const f = roadFrame(story.u);
    const away = new THREE.Vector3().subVectors(pos, f.pos);
    away.y = 0;
    return away.lengthSq() > 0.01 ? away.normalize() : f.right.clone();
  });
  story.waveTimer = 2.0;
  story.lookTargetYaw = 0;
  setTaskProgress(100);
  DONE.deer = true;
  setTimeout(hideTask, 350);
  speakScene("03_deer_after", "হাহা! ওরা বনের ভেতর দৌড়ে গেল! চলো, বন্ধুরা ডাকছে—তাড়াতাড়ি যাই!");
  story.stage = "ride";
  story.stageTime = 0;
}

function startFalconShowcase() {
  story.triggered.add("falcon");
  story.stage = "event_falcon";
  story.stageTime = 0;
  const f = roadFrame(story.u);
  fireFalcon.trigger(f.pos, f.tan, f.right);
  sound.falconCry();
  story.lookTargetPitch = 0.42;
  speakScene("04_falcon", "ওই দেখো! আকাশে আগুনের বাজপাখি! কী অদ্ভুত সুন্দর দৃশ্য!");
}

function startTigerTask() {
  story.stage = "task_tiger";
  story.stageTime = 0;
  story.taskCount = 0;
  story.lookTargetYaw = 0.52;
  tiger.state.target = 1;
  sound.growl();
  speakScene("05_tiger", "উফ! সামনেই রয়েল বেঙ্গল টাইগার! ভয় পেলে চলবে না, শান্তভাবে প্যাডেল চালাতে হবে!");
  showTask({ btnText: "প্যাডেল চালাও (০/৩) 🚲", progress: 0, onBtn: stepTigerTask });
}

function stepTigerTask() {
  if (story.stage !== "task_tiger") return;
  story.taskCount++;
  sound.chime(0.85 + story.taskCount * 0.12);
  setTaskProgress((story.taskCount / 3) * 100);
  taskBtnEl.textContent = `প্যাডেল চালাও (${BN_NUMS[story.taskCount]}/৩) 🚲`;
  story.speed = Math.max(story.speed, 4.5);
  if (story.taskCount >= 3) {
    tiger.state.target = 0;
    tiger.state.retreating = true;
    story.lookTargetYaw = 0;
    DONE.tiger = true;
    setTimeout(hideTask, 350);
    speakScene("06_tiger_after", "বাঁচা গেল! সুন্দরবনের রাজা আমাদের শান্তিতে যেতে দিল! বন্ধুরা অপেক্ষা করছে, জোরে চালাও!");
    story.stage = "ride";
    story.stageTime = 0;
  }
}

function startUnicornShowcase() {
  story.triggered.add("unicorn");
  story.stage = "event_unicorn";
  story.stageTime = 0;
  story.lookTargetYaw = -0.58;
  unicorn.trigger();
  sound.unicornShimmer();
  speakScene("07_unicorn", "এ আমি কী দেখছি! সুন্দরবনের সন্ধ্যায় এক মায়াবী ইউনিকর্ন!");
}

function startFliesTask() {
  story.stage = "task_flies";
  story.stageTime = 0;
  story.taskCount = 0;

  const f = roadFrame(story.u);
  wishFlies.forEach((wf, i) => {
    const angle = (i - 2) * 0.45;
    const dist = 5.5 + (i % 2) * 2.0;
    wf.home
      .copy(f.pos)
      .addScaledVector(f.tan, dist * Math.cos(angle))
      .addScaledVector(f.right, dist * Math.sin(angle));
    wf.home.y = ROAD_Y + 1.4 + (i % 3) * 0.5;
    wf.sprite.position.copy(wf.home);
    wf.sprite.visible = true;
    wf.sprite.material.opacity = 1;
    wf.alive = true;
    wf.dying = 0;
  });

  speakScene("08_flies", "কী সুন্দর জোনাকি! ৩টি জোনাকি ধরে আলো জমাও, তারপর তাড়াতাড়ি ঘাটে যাই!");
  showTask({
    btnText: "জোনাকি ধরো (০/৩) ✨",
    progress: 0,
    onBtn: () => {
      const alive = wishFlies.find((w) => w.alive);
      if (alive) catchWishFly(alive);
    },
  });
}

function catchWishFly(wf) {
  if (!wf.alive || story.stage !== "task_flies") return;
  wf.alive = false;
  wf.dying = 1;
  story.taskCount++;
  sound.chime(1 + story.taskCount * 0.18);
  setTaskProgress((story.taskCount / 3) * 100);
  taskBtnEl.textContent = `জোনাকি ধরো (${BN_NUMS[story.taskCount]}/৩) ✨`;

  if (story.taskCount >= 3) {
    wishFlies.forEach((w) => {
      w.alive = false;
      w.dying = 1;
    });
    DONE.flies = true;
    setTimeout(hideTask, 350);
    formation.visible = true;
    story.formationMorph = 0;
    story.stage = "formation";
    story.stageTime = 0;
    speakScene("09_formation", "বাহ! জোনাকিরা মিলে আকাশে হ্যাপি নিউ ইয়ার ২০২৭ লিখছে! চলো, ঘাট আর বেশি দূরে নয়!");
  }
}

function startLampsTask() {
  story.stage = "task_lamps";
  story.stageTime = 0;
  story.taskCount = 0;
  story.waveTimer = 2.4;
  speakScene("10_lamps", "পৌঁছে গেছি! বন্ধুরা সব অপেক্ষা করছে! নদীতে প্রদীপ ভাসাই আর ফানুস উড়াই!");
  showTask({ btnText: "প্রদীপ ভাসাও (০/৩) 🪔", progress: 0, onBtn: stepLampsTask });
}

function stepLampsTask() {
  if (story.stage !== "task_lamps") return;
  story.taskCount++;
  const f = roadFrame(story.u);
  if (story.taskCount <= 3) {
    sound.chime(0.95 + story.taskCount * 0.12);
    const p = new THREE.Vector3(
      f.pos.x - 6 - story.taskCount * 2.2,
      WATER_Y + 0.03,
      f.pos.z - 4 + (story.taskCount - 2) * 2.4
    );
    riverLamps.spawn(p, new THREE.Vector3(-0.35, 0, -0.55));
    setTaskProgress((story.taskCount / 4) * 100);
    if (story.taskCount < 3) {
      taskBtnEl.textContent = `প্রদীপ ভাসাও (${BN_NUMS[story.taskCount]}/৩) 🪔`;
    } else {
      taskBtnEl.textContent = "ফানুস ওড়াও 🏮";
    }
  } else {
    sound.chime(1.5);
    const origin = new THREE.Vector3(f.pos.x - 14, WATER_Y + 1.5, f.pos.z - 16);
    lanterns.release(origin, 28, 16);
    setTaskProgress(100);
    DONE.lamps = true;
    setTimeout(hideTask, 350);
    startCountdown();
  }
}

function startCountdown() {
  story.stage = "countdown";
  story.stageTime = 0;
  story.countdownVal = 6;
  fetchFinalWish();
  speakScene("11_countdown", "আর মাত্র কয়েক সেকেন্ড... নতুন বছর আসছে!");
}

function launchShowBurst(type) {
  const f = roadFrame(0.995);
  const rx = riverX(f.pos.z);
  const from = new THREE.Vector3(rx + (Math.random() - 0.5) * 45, WATER_Y + 1, f.pos.z - 40 - Math.random() * 35);
  const to = from.clone();
  to.y = 26 + Math.random() * 20;
  to.x += (Math.random() - 0.5) * 12;
  sound.launch();
  fireworks.launch(from, to, type);
}

function startFinale() {
  story.stage = "finale";
  story.stageTime = 0;
  story.fwTimer = 0;
  story.heliTimer = 16;
  story.waveTimer = 5.0;
  DONE.midnight = true;
  countdownEl.innerHTML = "";

  const f = roadFrame(0.995);
  const rx = riverX(f.pos.z);
  const center = new THREE.Vector3(rx - 4, 34, f.pos.z - 52);

  // Responsive scale so HAPPY NEW YEAR / 2027 / <Name> fits cleanly on portrait phones too!
  const isPortrait = window.innerWidth / Math.max(window.innerHeight, 1) < 0.75;
  formation.visible = true;
  formation.scale.setScalar(isPortrait ? 0.66 : 1.05);
  formation.position.set(rx + 4, isPortrait ? 14.5 : 15.5, endFrame.pos.z - 22);
  formation.lookAt(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
  story.formationMorph = 1;

  noteDrop.shower(new THREE.Vector3(endFrame.pos.x - 8, 9.5, endFrame.pos.z - 10), 10);
  setTimeout(() => {
    if (story.stage === "finale") callHelicopterDrop();
  }, 1200);

  sound.launch();
  fireworks.launch(new THREE.Vector3(center.x, 1, center.z), center, "text", "2027");
  setTimeout(() => launchShowBurst("willow"), 450);
  setTimeout(() => launchShowBurst("heart"), 950);
  setTimeout(() => launchShowBurst("ring"), 1450);

  speakScene("12_midnight", "শুভ নববর্ষ ২০২৭! তোমার জীবন আলো, ভালোবাসা আর আনন্দে ভরে উঠুক!");

  setTimeout(() => {
    if (story.stage === "finale") finaleEl.classList.add("show");
  }, 3200);
}

/* ------------------------------------------------------------------ */
/*  POINTER & KEYBOARD INTERACTION                                     */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (!story.started) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;

  if (story.stage === "task_flies") {
    let best = null;
    let bestDist = 0.2;
    const proj = new THREE.Vector3();
    wishFlies.forEach((wf) => {
      if (!wf.alive) return;
      proj.copy(wf.sprite.position).project(camera);
      const d = Math.hypot(proj.x - ndc.x, proj.y - ndc.y);
      if (d < bestDist) {
        bestDist = d;
        best = wf;
      }
    });
    if (best) {
      catchWishFly(best);
      return;
    }
  }

  if (story.stage === "finale" && story.freeSky) {
    raycaster.setFromCamera(ndc, camera);
    const target = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 68);
    target.y = Math.max(target.y, 16);
    const from = new THREE.Vector3(target.x, WATER_Y + 0.5, target.z);
    const types = ["peony", "willow", "ring", "heart"];
    sound.launch();
    fireworks.launch(from, target, types[Math.floor(Math.random() * types.length)]);
  }
});

window.addEventListener("keydown", (e) => {
  if ((e.code === "Space" || e.code === "Enter") && story.started && !taskBtnEl.classList.contains("d-none") && taskBtnEl.onclick) {
    e.preventDefault();
    taskBtnEl.onclick();
  }
});

/* ------------------------------------------------------------------ */
/*  UI BUTTONS                                                         */
/* ------------------------------------------------------------------ */
btnBegin.addEventListener("click", () => {
  sound.init();
  story.started = true;
  story.stage = "ride";
  story.stageTime = 0;
  introEl.classList.add("gone");
  hudEl.classList.remove("hud-hidden");
  speakScene("01_start", "আহা, কী সুন্দর বিকেল! বন্ধুরা নদীর ঘাটে ডাকছে, রাত বারোটার আগেই তাড়াতাড়ি যেতে হবে!");
});

btnSound.addEventListener("click", () => {
  sound.init();
  sound.setEnabled(!sound.enabled);
  btnSound.innerHTML = sound.enabled ? '<i class="bi bi-volume-up"></i>' : '<i class="bi bi-volume-mute"></i>';
});

btnQuality.addEventListener("click", () => {
  highQuality = !highQuality;
  applyQualityMode();
});

document.getElementById("btn-close-finale").addEventListener("click", () => {
  finaleEl.classList.remove("show");
  document.body.classList.add("free");
  story.freeSky = true;
  skyHintEl.classList.add("show");
});

document.getElementById("btn-replay").addEventListener("click", () => {
  window.location.reload();
});

document.getElementById("btn-make-link").addEventListener("click", () => {
  const toVal = document.getElementById("input-to").value.trim().slice(0, 40) || "Friend";
  const fromVal = document.getElementById("input-from").value.trim().slice(0, 40) || "Someone Special";
  recipient = toVal;
  sender = fromVal;
  syncNames();
  noteDrop.setNames(recipient, sender);
  formation.setRecipient(recipient);
  const url = new URL(window.location.href);
  url.searchParams.set("to", recipient);
  url.searchParams.set("from", sender);
  document.getElementById("share-url").value = url.toString();
  document.getElementById("share-box").classList.remove("d-none");
  if (story.stage === "finale") {
    callHelicopterDrop();
  }
});

document.getElementById("btn-copy").addEventListener("click", () => {
  const el = document.getElementById("share-url");
  el.select();
  navigator.clipboard?.writeText(el.value);
});

if (btnHeli) {
  btnHeli.addEventListener("click", (e) => {
    e.stopPropagation();
    callHelicopterDrop();
  });
}

/* ------------------------------------------------------------------ */
/*  CAMERA & MAIN ANIMATION LOOP                                       */
/* ------------------------------------------------------------------ */
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const tmpAway = new THREE.Vector3();
const _rfPos = new THREE.Vector3();
const _rfTan = new THREE.Vector3();
const _rfRight = new THREE.Vector3();
const _rfAPos = new THREE.Vector3();
const _rfATan = new THREE.Vector3();
const _rfARight = new THREE.Vector3();
const _cAccentFalcon = new THREE.Color(0xff7d2a);
const _cAccentTiger = new THREE.Color(0xffb56b);
const _cAccentUni = new THREE.Color(0x7be0ff);
const _cAccentWarm = new THREE.Color(0xffa44a);
const clock = new THREE.Clock();

{
  const f = roadFrame(story.u);
  cyclist.root.position.copy(f.pos);
  cyclist.root.rotation.y = Math.atan2(-f.tan.z, f.tan.x);
  camPos.copy(f.pos).addScaledVector(f.tan, -7.5).addScaledVector(f.right, 2.2);
  camPos.y += 2.6;
  camLook.copy(f.pos).addScaledVector(f.tan, 6);
  camLook.y += 1.3;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// Pre-compile all WebGL shaders BEFORE user starts so ZERO mid-ride stalls occur!
fireFalcon.group.visible = true;
helicopter.group.visible = true;
formation.visible = true;
if (wishFlies[0]) wishFlies[0].sprite.visible = true;
renderer.compile(scene, camera);
fireFalcon.group.visible = false;
helicopter.group.visible = false;
formation.visible = false;
if (wishFlies[0]) wishFlies[0].sprite.visible = false;

loadingEl.classList.add("d-none");
btnBegin.classList.remove("d-none");

function nextMilestoneU() {
  if (!DONE.deer) return 0.15;
  if (!story.triggered.has("falcon")) return 0.29;
  if (!DONE.tiger) return 0.43;
  if (!story.triggered.has("unicorn")) return 0.58;
  if (!DONE.flies) return 0.72;
  if (!DONE.lamps) return 0.985;
  return 1.0;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  let shouldHum = false;

  if (story.started) {
    story.stageTime += dt;
    if (story.waveTimer > 0) story.waveTimer = Math.max(0, story.waveTimer - dt);

    if (story.stage === "ride") {
      const nextU = nextMilestoneU();
      const distToNext = nextU - story.u;

      if (story.voiceBusy && distToNext < 0.025) {
        story.targetSpeed = 3.2;
      } else {
        story.targetSpeed = 13.0;
      }
      shouldHum = !story.voiceBusy && !sound.speaking;

      if (!story.voiceBusy) {
        if (story.u >= 0.15 && !DONE.deer) {
          startDeerTask();
        } else if (story.u >= 0.29 && !story.triggered.has("falcon")) {
          startFalconShowcase();
        } else if (story.u >= 0.43 && !DONE.tiger) {
          startTigerTask();
        } else if (story.u >= 0.58 && !story.triggered.has("unicorn")) {
          startUnicornShowcase();
        } else if (story.u >= 0.72 && !DONE.flies) {
          startFliesTask();
        } else if (story.u >= 0.985 && !DONE.lamps) {
          startLampsTask();
        }
      }
    } else if (story.stage === "task_deer") {
      story.targetSpeed = 0.4;
    } else if (story.stage === "event_falcon") {
      story.targetSpeed = 3.2;
      if (story.stageTime > 5.8 && !story.voiceBusy) {
        story.lookTargetPitch = 0;
        story.stage = "ride";
        story.stageTime = 0;
      }
    } else if (story.stage === "task_tiger") {
      story.targetSpeed = 0.5;
    } else if (story.stage === "event_unicorn") {
      story.targetSpeed = 1.8;
      if (story.stageTime > 6.2 && !story.voiceBusy) {
        story.lookTargetYaw = 0;
        story.stage = "ride";
        story.stageTime = 0;
      }
    } else if (story.stage === "task_flies") {
      story.targetSpeed = 0.4;
    } else if (story.stage === "formation") {
      story.targetSpeed = 3.6;
      story.formationMorph = clamp(story.formationMorph + dt * 0.34, 0, 1);
      if (story.stageTime > 4.5 && !story.voiceBusy) {
        story.stage = "ride";
        story.stageTime = 0;
      }
    } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
      story.targetSpeed = 0;
    }

    if (story.stage === "countdown") {
      const nextVal = Math.max(0, 5 - Math.floor(story.stageTime));
      if (nextVal < story.countdownVal) {
        story.countdownVal = nextVal;
        if (nextVal > 0) {
          countdownEl.innerHTML = `<span class="n">${nextVal}</span>`;
          sound.tick(false);
        } else {
          sound.tick(true);
          startFinale();
        }
      }
    }

    if (story.stage === "finale") {
      story.fwTimer -= dt;
      if (story.fwTimer <= 0) {
        story.fwTimer = 1.2 + Math.random() * 1.4;
        const types = ["peony", "willow", "ring", "heart"];
        launchShowBurst(types[Math.floor(Math.random() * types.length)]);
      }
      story.heliTimer -= dt;
      if (story.heliTimer <= 0) {
        story.heliTimer = 16;
        if (!helicopter.state.active) callHelicopterDrop();
      }
    }
  } else {
    story.targetSpeed = 0;
  }

  if (sound.hummingWanted !== shouldHum) {
    sound.setHumming(shouldHum);
  }

  story.speed = lerp(story.speed, story.targetSpeed, damp(3.2, dt));
  const dist = story.speed * dt;
  story.u = clamp(story.u + dist / road.length, 0, 0.995);

  const f = roadFrame(story.u, _rfPos, _rfTan, _rfRight);
  const fAhead = roadFrame(story.u + 0.014, _rfAPos, _rfATan, _rfARight);
  cyclist.root.position.copy(f.pos);
  cyclist.root.rotation.y = Math.atan2(-f.tan.z, f.tan.x);

  const crossY = f.tan.x * fAhead.tan.z - f.tan.z * fAhead.tan.x;
  const targetLean = clamp(crossY * 1.6, -0.22, 0.22) * clamp(story.speed / 8, 0, 1);
  cyclist.lean.rotation.x = lerp(cyclist.lean.rotation.x, targetLean, damp(4.5, dt));
  cyclist.state.steer = clamp(-crossY * 2.5, -0.35, 0.35);
  cyclist.state.lookYaw = story.lookTargetYaw;
  cyclist.state.lookPitch = story.lookTargetPitch;
  cyclist.state.wave = lerp(cyclist.state.wave, story.waveTimer > 0 ? 1 : 0, damp(6, dt));
  cyclist.state.humming = lerp(cyclist.state.humming, shouldHum ? 1 : 0, damp(4, dt));

  const p = story.stage === "finale" ? 1 : story.u;
  journeyFill.style.width = `${p * 100}%`;

  // Drive ONE permanent shared accentLight by priority (zero shader recompilation!)
  const al = lighting.accentLight;
  if (fireworks.flashInfo.intensity > 0.04) {
    al.position.copy(fireworks.flashInfo.pos);
    al.color.copy(fireworks.flashInfo.color);
    al.distance = 120;
    al.intensity = fireworks.flashInfo.intensity * 650;
  } else if (fireFalcon.state.active) {
    al.position.copy(fireFalcon.group.position);
    al.color.copy(_cAccentFalcon);
    al.distance = 30;
    al.intensity = 16;
  } else if (tiger.state.lightAmt > 0.02) {
    al.position.set(tiger.group.position.x + 1.1, tiger.group.position.y + 2.2, tiger.group.position.z + 1.0);
    al.color.copy(_cAccentTiger);
    al.distance = 20;
    al.intensity = tiger.state.lightAmt * 18;
  } else if (unicorn.state.lightAmt > 0.02) {
    al.position.set(unicorn.group.position.x, unicorn.group.position.y + 2.2, unicorn.group.position.z);
    al.color.copy(_cAccentUni);
    al.distance = 24;
    al.intensity = unicorn.state.lightAmt * 15;
  } else if (story.u < 0.14) {
    al.position.set(10, 2.2, 18);
    al.color.copy(_cAccentWarm);
    al.distance = 22;
    al.intensity = 7;
  } else if (story.u > 0.72) {
    al.position.set(boat.position.x + 1.0, boat.position.y + 1.4, boat.position.z);
    al.color.copy(_cAccentWarm);
    al.distance = 20;
    al.intensity = 8;
  } else {
    al.intensity = 0;
  }

  lighting.update(p, { focus: f.pos, sky, scene, renderer, water });
  const dusk = smoothstep(0.22, 0.62, p);
  cyclist.state.lightOn = smoothstep(0.18, 0.55, dusk);
  cyclist.update(dist, story.speed, dt);

  sky.material.uniforms.time.value = t;
  water.material.uniforms.time.value += dt * 0.85;
  water.material.uniforms.flashColor.value.copy(fireworks.flashInfo.color);
  water.material.uniforms.flashAmt.value = fireworks.flashInfo.intensity;

  deer.update(dt, t, f.pos, (pos) => {
    tmpAway.subVectors(pos, f.pos);
    tmpAway.y = 0;
    return tmpAway.lengthSq() > 0.01 ? tmpAway.normalize() : f.right;
  });
  fireFalcon.update(dt, t);
  tiger.update(dt, t, f.pos, story.stage);
  unicorn.update(dt, t, f.pos);

  boat.position.z = endFrame.pos.z - 22 + Math.sin(t * 0.12) * 8;
  boat.position.y = WATER_Y + 0.08 + Math.sin(t * 1.4) * 0.05;
  boat.rotation.z = Math.sin(t * 1.1) * 0.03;

  fireflies.material.uniforms.uTime.value = t;
  fireflies.material.uniforms.uAmt.value = smoothstep(0.18, 0.62, dusk);

  if (formation.visible) {
    formation.setMorph(story.formationMorph, t, camera);
  }

  wishFlies.forEach((wf) => {
    if (!wf.sprite.visible) return;
    if (wf.alive) {
      wf.sprite.position.x = wf.home.x + Math.sin(t * 1.5 + wf.phase) * 0.55;
      wf.sprite.position.y = wf.home.y + Math.sin(t * 2.1 + wf.phase) * 0.35;
      wf.sprite.position.z = wf.home.z + Math.cos(t * 1.3 + wf.phase) * 0.55;
      wf.sprite.scale.setScalar(0.85 + Math.sin(t * 4 + wf.phase) * 0.18);
    } else if (wf.dying > 0) {
      wf.dying = Math.max(0, wf.dying - dt * 2.5);
      wf.sprite.position.y += dt * 2.2;
      wf.sprite.material.opacity = wf.dying;
      wf.sprite.scale.setScalar(0.85 + (1 - wf.dying) * 1.5);
      if (wf.dying <= 0) wf.sprite.visible = false;
    }
  });

  fireworks.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  fireworks.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  fireworks.update(dt);
  lanterns.update(dt, t);
  riverLamps.update(dt, t);
  trailFX.update(dt, t, f.pos, story.speed, shouldHum);
  shootingStars.update(dt, f.pos, dusk);
  helicopter.update(dt, t);
  noteDrop.update(dt, t, camera);

  sound.setMix({
    night: dusk,
    speed: story.speed,
    nearWater: smoothstep(0.75, 0.98, story.u),
    music: story.stage === "finale" ? 0.1 : story.voiceBusy || sound.speaking ? 0.02 : 0.05,
  });

  // Cinematic camera choreography (zero per-frame allocations!)
  if (!story.started) {
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -5.5 + Math.sin(t * 0.25) * 1.5)
      .addScaledVector(f.right, 3.2 * Math.cos(t * 0.2));
    desiredPos.y += 2.3;
    desiredLook.copy(f.pos);
    desiredLook.y += 1.3;
  } else if (story.stage === "task_deer") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -5.8).addScaledVector(f.right, -1.8);
    desiredPos.y += 2.35;
    desiredLook.copy(f.pos).lerp(deer.centerPos, 0.62);
    desiredLook.y += 1.0;
  } else if (story.stage === "event_falcon") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -7.2).addScaledVector(f.right, 1.6);
    desiredPos.y += 2.0;
    desiredLook.copy(f.pos).addScaledVector(f.tan, 12).lerp(fireFalcon.group.position, 0.6);
  } else if (story.stage === "task_tiger") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -4.6).addScaledVector(f.right, 2.4);
    desiredPos.y += 1.95;
    desiredLook.copy(tiger.group.position);
    desiredLook.y += 0.9;
  } else if (story.stage === "event_unicorn") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -5.2).addScaledVector(f.right, -2.0);
    desiredPos.y += 2.25;
    desiredLook.copy(unicorn.group.position);
    desiredLook.y += 1.35;
  } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
    const rx = riverX(f.pos.z);
    desiredPos.set(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
    const lookY = story.stage === "finale" ? 18 : story.stage === "countdown" ? 11 : 2.8;
    desiredLook.set(rx - 4, lookY, f.pos.z - 36);
  } else if (story.stage === "formation") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -6.5).addScaledVector(f.right, 1.6);
    desiredPos.y += 2.2;
    desiredLook.copy(formation.position);
    desiredLook.y += 1.2;
  } else {
    const sway = Math.sin(t * 0.4) * 0.85;
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -6.2)
      .addScaledVector(f.right, 1.7 + sway);
    desiredPos.y += 2.3;
    desiredLook.copy(f.pos).addScaledVector(f.tan, 8);
    desiredLook.y += 1.3;
  }

  camPos.lerp(desiredPos, damp(2.6, dt));
  camLook.lerp(desiredLook, damp(3.2, dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  renderer.render(scene, camera);
}

animate();

window.addEventListener("resize", updateResponsiveCamera);
window.addEventListener("orientationchange", () => setTimeout(updateResponsiveCamera, 120));
