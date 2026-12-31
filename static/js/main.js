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
/*  DOM REFERENCES                                                     */
/* ------------------------------------------------------------------ */
const container = document.getElementById("canvas-container");
const introEl = document.getElementById("intro");
const loadingEl = document.getElementById("loading");
const btnBegin = document.getElementById("btn-begin");
const hudEl = document.getElementById("hud");
const chapterNumEl = document.getElementById("chapter-num");
const chapterTitleEl = document.getElementById("chapter-title");
const clockEl = document.getElementById("clock");
const voicePill = document.getElementById("voice-pill");
const voiceLabel = document.getElementById("voice-label");
const journeyFill = document.getElementById("journey-fill");
const journeyBike = document.getElementById("journey-bike");
const msDots = Array.from(document.querySelectorAll(".ms-dot"));
const questsEl = document.getElementById("quests");
const questListEl = document.getElementById("quest-list");
const subtitleEl = document.getElementById("subtitle");
const subEnEl = document.getElementById("sub-en");
const subBnEl = document.getElementById("sub-bn");
const taskEl = document.getElementById("task");
const taskIconEl = document.getElementById("task-icon");
const taskTextEl = document.getElementById("task-text");
const taskProgEl = document.getElementById("task-progress");
const taskBtnEl = document.getElementById("task-btn");
const countdownEl = document.getElementById("countdown");
const finaleEl = document.getElementById("finale");
const finaleMsgEl = document.getElementById("finale-msg");
const skyHintEl = document.getElementById("sky-hint");
const btnQuality = document.getElementById("btn-quality");
const qualityLabel = document.getElementById("quality-label");

/* ------------------------------------------------------------------ */
/*  RENDERER, SCENE, CAMERA (LOCKED 60 FPS)                            */
/* ------------------------------------------------------------------ */
const lowPower =
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

const renderer = new THREE.WebGLRenderer({ antialias: !lowPower, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
let highQuality = false; // Default to ultra-smooth 60 FPS mode
function applyQualityMode() {
  const ratio = highQuality
    ? Math.min(window.devicePixelRatio, 1.25)
    : Math.min(window.devicePixelRatio, 1.0);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = highQuality;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (qualityLabel) qualityLabel.textContent = highQuality ? "HD" : "60 FPS";
  updatePointScales();
}
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc98a62, 0.011);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1400);

/* ------------------------------------------------------------------ */
/*  ROAD, CLEARINGS & WORLD                                            */
/* ------------------------------------------------------------------ */
const road = createRoad();
const heightFn = makeHeightFn(road);

const UP = new THREE.Vector3(0, 1, 0);
function roadFrame(u) {
  const uu = clamp(u, 0, 1);
  const pos = road.curve.getPointAt(uu);
  const tan = road.curve.getTangentAt(uu).normalize();
  const right = new THREE.Vector3().crossVectors(tan, UP).normalize();
  return { pos, tan, right };
}

// Compute creature anchor frames BEFORE forest scatter so sightlines are 100% clear!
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

// 1. Spotted deer right in the open deer clearing beside the trail
const deerPositions = [
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 2.5).addScaledVector(deerFrame.tan, 6.2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 3.8).addScaledVector(deerFrame.tan, 8.2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 2.2).addScaledVector(deerFrame.tan, 9.8),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 4.4).addScaledVector(deerFrame.tan, 6.6),
];
const deer = createDeerHerd(scene, deerPositions, heightFn);

// 2. Blazing Fire Falcon (আগুনের বাজপাখি)
const fireFalcon = createFireFalcon(scene);

// 3. Full Royal Bengal Tiger prowling out of the cleared left pocket
const tiger = createTiger(scene, tigerFrame, heightFn);

// 4. Mythical Unicorn emerging through the cleared right moonlit pocket
const unicorn = createUnicorn(scene, uniFrame, heightFn);

// 5. Country boat on the river near the end
const boatObj = createBoat(scene);
const boat = boatObj.group;
const boatLight = boatObj.light;
const endFrame = roadFrame(0.995);
boat.position.set(riverX(endFrame.pos.z) + 4, WATER_Y + 0.08, endFrame.pos.z - 22);
boat.rotation.y = Math.PI * 0.45;

// Effects
const fireflies = createFireflies(scene, road, heightFn, lowPower ? 300 : 580);
const formation = createFireflyFormation(scene, lowPower ? 1500 : 2400, recipient);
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

// Re-render Bengali canvas textures once Google Fonts finish loading so glyphs stay crisp
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    noteDrop.setNames(recipient, sender);
    formation.setRecipient(recipient);
  });
}

// Place firefly "HAPPY NEW YEAR / 2027 / <RECIPIENT>" formation ahead of u = 0.77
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
applyQualityMode();

/* ------------------------------------------------------------------ */
/*  VOICE LINES (EXACT MATCH WITH VOICE_SCRIPT.md)                     */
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

// Silently check/preload any custom MP3s placed in static/audio/
sound.preloadVoices(VOICE_IDS);

/* ------------------------------------------------------------------ */
/*  QUEST LIST, MILESTONES & VOICE-SYNCED SUBTITLES                    */
/* ------------------------------------------------------------------ */
const QUESTS = [
  { id: "deer", label: "হরিণের দলকে বেল বাজিয়ে শুভেচ্ছা", done: false },
  { id: "tiger", label: "বাঘের সামনে দিয়ে শান্তভাবে চলা", done: false },
  { id: "flies", label: "৩টি মায়াবী জোনাকি ধরা", done: false },
  { id: "lamps", label: "নদীতে প্রদীপ ও আকাশে ফানুস", done: false },
  { id: "midnight", label: "মধ্যরাতে ২০২৭-কে বরণ", done: false },
];

function renderQuests(activeId) {
  questListEl.innerHTML = "";
  QUESTS.forEach((q) => {
    const li = document.createElement("li");
    if (q.done) li.classList.add("done");
    else if (q.id === activeId) li.classList.add("active");
    const icon = q.done ? "bi-check-circle-fill" : q.id === activeId ? "bi-record-circle" : "bi-circle";
    li.innerHTML = `<i class="bi ${icon}"></i><span style="font-family:var(--bn)">${q.label}</span>`;
    questListEl.appendChild(li);
  });
}
renderQuests(null);

function markMilestone(id, state = "active") {
  msDots.forEach((el) => {
    if (el.dataset.ms === id) {
      el.classList.remove("active", "reached");
      el.classList.add(state);
    }
  });
}

function updateVoicePill() {
  if (!story.started) {
    voicePill.classList.add("d-none");
    return;
  }
  if (sound.speaking) {
    voicePill.classList.remove("d-none");
    voiceLabel.textContent = "রাইডার কথা বলছে...";
  } else if (sound.hummingWanted && story.speed > 2) {
    voicePill.classList.remove("d-none");
    voiceLabel.textContent = "গুনগুনিয়ে গান গাইছে...";
  } else {
    voicePill.classList.add("d-none");
  }
}

let sceneSpeechSeq = 0;
let subFadeTimer = null;

function speakScene(id, bn, en = "") {
  const mySeq = ++sceneSpeechSeq;
  clearTimeout(subFadeTimer);

  story.voiceBusy = true;
  subtitleEl.classList.remove("out");
  subBnEl.textContent = bn || "";
  subEnEl.textContent = en || "";
  subtitleEl.classList.add("in");
  updateVoicePill();

  return sound
    .playVoiceLine(id, bn, {
      onStart: updateVoicePill,
      onEnd: () => {},
    })
    .then(() => {
      if (mySeq !== sceneSpeechSeq) return;
      // 700ms grace pause after voice finishes so scene & text NEVER cut off abruptly
      subFadeTimer = setTimeout(() => {
        if (mySeq !== sceneSpeechSeq) return;
        story.voiceBusy = false;
        subtitleEl.classList.remove("in");
        subtitleEl.classList.add("out");
        updateVoicePill();
      }, 700);
    });
}

/* ------------------------------------------------------------------ */
/*  TASK UI HELPERS                                                    */
/* ------------------------------------------------------------------ */
function showTask({ icon, text, btnText, progress = 0, onBtn }) {
  taskIconEl.innerHTML = `<i class="bi ${icon}"></i>`;
  taskTextEl.textContent = text;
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

/* ------------------------------------------------------------------ */
/*  STORY STATE MACHINE                                                */
/* ------------------------------------------------------------------ */
const CHAPTERS = [
  { p: 0.0, num: "অধ্যায় ১ · Chapter I", title: "সোনালি বিকেল" },
  { p: 0.27, num: "অধ্যায় ২ · Chapter II", title: "আগুনের বাজপাখি ও সন্ধ্যা" },
  { p: 0.42, num: "অধ্যায় ৩ · Chapter III", title: "রয়েল বেঙ্গল টাইগার" },
  { p: 0.56, num: "অধ্যায় ৪ · Chapter IV", title: "জ্যোৎস্নায় ইউনিকর্ন ও জোনাকি" },
  { p: 0.88, num: "অধ্যায় ৫ · Chapter V", title: "নদীর ঘাট ও ২০২৭" },
];

const story = {
  started: false,
  u: 0.005,
  speed: 0,
  targetSpeed: 13.0,
  chapterIdx: -1,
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

function setChapter(idx) {
  if (story.chapterIdx === idx) return;
  story.chapterIdx = idx;
  const ch = CHAPTERS[idx];
  chapterNumEl.textContent = ch.num;
  chapterTitleEl.textContent = ch.title;
}

function formatClock(p) {
  const mins = Math.min(1440, Math.floor(lerp(1065, 1440, clamp(p, 0, 1))));
  const hh = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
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

function completeQuest(id) {
  const q = QUESTS.find((x) => x.id === id);
  if (q) q.done = true;
  markMilestone(id, "reached");
  renderQuests(null);
}

/* ---------- Tasks & Dedicated Creature Showcases ---------- */
function startDeerTask() {
  story.stage = "task_deer";
  story.stageTime = 0;
  story.lookTargetYaw = -0.5;
  markMilestone("deer", "active");
  renderQuests("deer");
  speakScene(
    "02_deer",
    "আরে বাহ! চিত্রা হরিণের দল! একটু বেল বাজিয়ে ওদের শুভেচ্ছা জানাই!",
    "Look! A herd of spotted deer — ring the bell gently to greet them."
  );
  showTask({
    icon: "bi-bell-fill",
    text: "হরিণগুলোকে শুভেচ্ছা জানাতে সাইকেলের বেল বাজাও",
    btnText: "বেল বাজাও 🔔",
    progress: 0,
    onBtn: finishDeerTask,
  });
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
  completeQuest("deer");
  setTimeout(hideTask, 450);
  speakScene(
    "03_deer_after",
    "হাহা! ওরা বনের ভেতর দৌড়ে গেল! চলো, বন্ধুরা ডাকছে—তাড়াতাড়ি যাই!",
    "They bounded into the mangroves! Hurry up, friends are calling!"
  );
  story.stage = "ride";
  story.stageTime = 0;
}

function startFalconShowcase() {
  story.triggered.add("falcon");
  story.stage = "event_falcon";
  story.stageTime = 0;
  markMilestone("falcon", "active");
  const f = roadFrame(story.u);
  fireFalcon.trigger(f.pos, f.tan, f.right);
  sound.falconCry();
  story.lookTargetPitch = 0.42;
  speakScene(
    "04_falcon",
    "ওই দেখো! আকাশে আগুনের বাজপাখি! কী অদ্ভুত সুন্দর দৃশ্য!",
    "Look up! A blazing Fire Falcon swooping right down the trail!"
  );
}

function startTigerTask() {
  story.stage = "task_tiger";
  story.stageTime = 0;
  story.taskCount = 0;
  story.lookTargetYaw = 0.52;
  tiger.state.target = 1;
  sound.growl();
  markMilestone("tiger", "active");
  renderQuests("tiger");
  speakScene(
    "05_tiger",
    "উফ! সামনেই রয়েল বেঙ্গল টাইগার! ভয় পেলে চলবে না, শান্তভাবে প্যাডেল চালাতে হবে!",
    "The Royal Bengal Tiger steps onto the trail… Stay calm and pedal steadily!"
  );
  showTask({
    icon: "bi-eye-fill",
    text: "শান্তভাবে পার হতে ৩ বার 'প্যাডেল চালাও' বাটনে চাপো",
    btnText: "প্যাডেল চালাও 🚲",
    progress: 0,
    onBtn: stepTigerTask,
  });
}

function stepTigerTask() {
  if (story.stage !== "task_tiger") return;
  story.taskCount++;
  sound.chime(0.85 + story.taskCount * 0.12);
  setTaskProgress((story.taskCount / 3) * 100);
  story.speed = Math.max(story.speed, 4.5);
  if (story.taskCount >= 3) {
    tiger.state.target = 0;
    tiger.state.retreating = true;
    story.lookTargetYaw = 0;
    completeQuest("tiger");
    setTimeout(hideTask, 450);
    speakScene(
      "06_tiger_after",
      "বাঁচা গেল! সুন্দরবনের রাজা আমাদের শান্তিতে যেতে দিল! বন্ধুরা অপেক্ষা করছে, জোরে চালাও!",
      "Safe! The guardian of the Sundarbans let us pass. Let's ride faster!"
    );
    story.stage = "ride";
    story.stageTime = 0;
  }
}

function startUnicornShowcase() {
  story.triggered.add("unicorn");
  story.stage = "event_unicorn";
  story.stageTime = 0;
  story.lookTargetYaw = -0.58;
  markMilestone("unicorn", "active");
  unicorn.trigger();
  sound.unicornShimmer();
  speakScene(
    "07_unicorn",
    "এ আমি কী দেখছি! সুন্দরবনের জ্যোৎস্নায় এক মায়াবী ইউনিকর্ন!",
    "What a miracle — a luminous Unicorn in the moonlit Sundarbans!"
  );
}

function startFliesTask() {
  story.stage = "task_flies";
  story.stageTime = 0;
  story.taskCount = 0;
  markMilestone("flies", "active");
  renderQuests("flies");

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

  speakScene(
    "08_flies",
    "কী সুন্দর জোনাকি! ৩টি জোনাকি ধরে আলো জমাও, তারপর তাড়াতাড়ি ঘাটে যাই!",
    "Catch 3 glowing wish-flies to light the way to the riverbank!"
  );
  showTask({
    icon: "bi-brightness-high-fill",
    text: "৩টি উজ্জ্বল জোনাকিতে ট্যাপ করো (০ / ৩)",
    btnText: "জোনাকি ধরো ✨",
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
  const bnNums = ["০", "১", "২", "৩"];
  taskTextEl.textContent = `৩টি উজ্জ্বল জোনাকিতে ট্যাপ করো (${bnNums[story.taskCount]} / ৩)`;

  if (story.taskCount >= 3) {
    wishFlies.forEach((w) => {
      w.alive = false;
      w.dying = 1;
    });
    completeQuest("flies");
    setTimeout(hideTask, 450);
    formation.visible = true;
    story.formationMorph = 0;
    story.stage = "formation";
    story.stageTime = 0;
    speakScene(
      "09_formation",
      "বাহ! জোনাকিরা মিলে আকাশে হ্যাপি নিউ ইয়ার ২০২৭ লিখছে! চলো, ঘাট আর বেশি দূরে নয়!",
      `Look! The fireflies are wishing Happy New Year 2027, ${recipient}!`
    );
  }
}

function startLampsTask() {
  story.stage = "task_lamps";
  story.stageTime = 0;
  story.taskCount = 0;
  story.waveTimer = 2.4;
  markMilestone("lamps", "active");
  renderQuests("lamps");
  speakScene(
    "10_lamps",
    "পৌঁছে গেছি! বন্ধুরা সব অপেক্ষা করছে! নদীতে প্রদীপ ভাসাই আর ফানুস উড়াই!",
    "We made it to the riverbank! Float 3 lamps and release the sky lanterns!"
  );
  showTask({
    icon: "bi-fire",
    text: "নদীতে ৩টি প্রদীপ ভাসাও (০ / ৩)",
    btnText: "প্রদীপ ভাসাও 🪔",
    progress: 0,
    onBtn: stepLampsTask,
  });
}

function stepLampsTask() {
  if (story.stage !== "task_lamps") return;
  story.taskCount++;
  const f = roadFrame(story.u);
  const bnNums = ["০", "১", "২", "৩"];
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
      taskTextEl.textContent = `নদীতে ৩টি প্রদীপ ভাসাও (${bnNums[story.taskCount]} / ৩)`;
    } else {
      taskTextEl.textContent = "এবার ২০২৭-এর জন্য আকাশে ফানুস উড়িয়ে দাও!";
      taskBtnEl.textContent = "ফানুস ওড়াও 🏮";
    }
  } else {
    sound.chime(1.5);
    const origin = new THREE.Vector3(f.pos.x - 14, WATER_Y + 1.5, f.pos.z - 16);
    lanterns.release(origin, 28, 16);
    setTaskProgress(100);
    completeQuest("lamps");
    setTimeout(hideTask, 450);
    startCountdown();
  }
}

function startCountdown() {
  story.stage = "countdown";
  story.stageTime = 0;
  story.countdownVal = 6;
  markMilestone("midnight", "active");
  renderQuests("midnight");
  fetchFinalWish();
  speakScene(
    "11_countdown",
    "আর মাত্র কয়েক সেকেন্ড... নতুন বছর আসছে!",
    "Almost midnight… 2027 is here!"
  );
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
  completeQuest("midnight");
  countdownEl.innerHTML = "";

  const f = roadFrame(0.995);
  const rx = riverX(f.pos.z);
  const center = new THREE.Vector3(rx - 4, 34, f.pos.z - 52);

  // Move fireflies high over the river directly facing the finale camera
  formation.visible = true;
  formation.scale.setScalar(1.05);
  formation.position.set(rx + 4, 15.5, endFrame.pos.z - 22);
  formation.lookAt(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
  story.formationMorph = 1;

  // Immediate well-spaced shower of large upright Bengali notes + helicopter flyby!
  noteDrop.shower(new THREE.Vector3(endFrame.pos.x - 8, 9.5, endFrame.pos.z - 10), 10);
  setTimeout(() => {
    if (story.stage === "finale") callHelicopterDrop();
  }, 1200);

  sound.launch();
  fireworks.launch(new THREE.Vector3(center.x, 1, center.z), center, "text", "2027");
  setTimeout(() => launchShowBurst("willow"), 450);
  setTimeout(() => launchShowBurst("heart"), 950);
  setTimeout(() => launchShowBurst("ring"), 1450);

  speakScene(
    "12_midnight",
    "শুভ নববর্ষ ২০২৭! তোমার জীবন আলো, ভালোবাসা আর আনন্দে ভরে উঠুক!",
    `Happy New Year 2027, ${recipient}! May your life shine with light, love, and joy!`
  );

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
    let bestDist = 0.16;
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
/*  UI BUTTONS & PERSONALIZE MODAL                                     */
/* ------------------------------------------------------------------ */
btnBegin.addEventListener("click", () => {
  sound.init();
  story.started = true;
  story.stage = "ride";
  story.stageTime = 0;
  introEl.classList.add("gone");
  hudEl.classList.remove("hud-hidden");
  setChapter(0);
  speakScene(
    "01_start",
    "আহা, কী সুন্দর বিকেল! বন্ধুরা নদীর ঘাটে ডাকছে, রাত বারোটার আগেই তাড়াতাড়ি যেতে হবে!",
    "What a lovely evening! Friends are calling from the riverbank — let's ride before midnight!"
  );
});

const btnSound = document.getElementById("btn-sound");
btnSound.addEventListener("click", () => {
  sound.init();
  sound.setEnabled(!sound.enabled);
  btnSound.innerHTML = sound.enabled ? '<i class="bi bi-volume-up"></i>' : '<i class="bi bi-volume-mute"></i>';
  updateVoicePill();
});

btnQuality.addEventListener("click", () => {
  highQuality = !highQuality;
  applyQualityMode();
});

document.getElementById("btn-quests").addEventListener("click", () => {
  questsEl.classList.toggle("closed");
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

const btnHeli = document.getElementById("btn-heli");
if (btnHeli) {
  btnHeli.addEventListener("click", (e) => {
    e.stopPropagation();
    callHelicopterDrop();
  });
}

document.getElementById("btn-copy").addEventListener("click", () => {
  const el = document.getElementById("share-url");
  el.select();
  navigator.clipboard?.writeText(el.value);
});

/* ------------------------------------------------------------------ */
/*  CAMERA & MAIN ANIMATION LOOP                                       */
/* ------------------------------------------------------------------ */
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const tmpAway = new THREE.Vector3();
const clock = new THREE.Clock();

{
  const f = roadFrame(story.u);
  cyclist.root.position.copy(f.pos);
  cyclist.root.rotation.y = Math.atan2(-f.tan.z, f.tan.x);
  camPos.copy(f.pos).addScaledVector(f.tan, -7.5).addScaledVector(f.right, 2.2).add(new THREE.Vector3(0, 2.6, 0));
  camLook.copy(f.pos).addScaledVector(f.tan, 6).add(new THREE.Vector3(0, 1.3, 0));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

loadingEl.classList.add("d-none");
btnBegin.classList.remove("d-none");

function nextMilestoneU() {
  if (!QUESTS[0].done) return 0.15;
  if (!story.triggered.has("falcon")) return 0.29;
  if (!QUESTS[1].done) return 0.43;
  if (!story.triggered.has("unicorn")) return 0.58;
  if (!QUESTS[2].done) return 0.72;
  if (!QUESTS[3].done) return 0.985;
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

      // Never cut off a voice line! Slow to a scenic cruise until speech finishes.
      if (story.voiceBusy && distToNext < 0.025) {
        story.targetSpeed = 3.2;
      } else {
        story.targetSpeed = 13.0;
      }
      shouldHum = !story.voiceBusy && !sound.speaking;

      if (!story.voiceBusy) {
        if (story.u >= 0.15 && !QUESTS[0].done) {
          startDeerTask();
        } else if (story.u >= 0.29 && !story.triggered.has("falcon")) {
          startFalconShowcase();
        } else if (story.u >= 0.43 && !QUESTS[1].done) {
          startTigerTask();
        } else if (story.u >= 0.58 && !story.triggered.has("unicorn")) {
          startUnicornShowcase();
        } else if (story.u >= 0.72 && !QUESTS[2].done) {
          startFliesTask();
        } else if (story.u >= 0.985 && !QUESTS[3].done) {
          startLampsTask();
        }
      }
    } else if (story.stage === "task_deer") {
      story.targetSpeed = 0.4;
    } else if (story.stage === "event_falcon") {
      story.targetSpeed = 3.2;
      if (story.stageTime > 5.8 && !story.voiceBusy) {
        story.lookTargetPitch = 0;
        markMilestone("falcon", "reached");
        story.stage = "ride";
        story.stageTime = 0;
      }
    } else if (story.stage === "task_tiger") {
      story.targetSpeed = 0.5;
    } else if (story.stage === "event_unicorn") {
      story.targetSpeed = 1.8;
      if (story.stageTime > 6.2 && !story.voiceBusy) {
        story.lookTargetYaw = 0;
        markMilestone("unicorn", "reached");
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
    updateVoicePill();
  }

  // Advance cyclist along road
  story.speed = lerp(story.speed, story.targetSpeed, damp(3.2, dt));
  const dist = story.speed * dt;
  story.u = clamp(story.u + dist / road.length, 0, 0.995);

  const f = roadFrame(story.u);
  const fAhead = roadFrame(story.u + 0.014);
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

  // Chapter & HUD progress
  const p = story.stage === "finale" ? 1 : story.u;
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    if (p >= CHAPTERS[i].p) {
      setChapter(i);
      break;
    }
  }
  journeyFill.style.width = `${p * 100}%`;
  journeyBike.style.left = `${p * 100}%`;
  clockEl.textContent = story.stage === "finale" ? "00:00" : formatClock(p);

  // Toggle far-away point lights for locked 60 FPS
  const villageLit = story.u < 0.14;
  for (let i = 0; i < village.lights.length; i++) {
    village.lights[i].visible = villageLit;
  }
  boatLight.visible = story.u > 0.72;

  // Lighting & time-of-day
  lighting.update(p, { focus: f.pos, sky, scene, renderer, water });
  const night = lighting.state.night;
  cyclist.state.lightOn = smoothstep(0.2, 0.6, night);
  cyclist.update(dist, story.speed, dt);

  sky.material.uniforms.time.value = t;
  water.material.uniforms.time.value += dt * 0.85;
  water.material.uniforms.flashColor.value.copy(fireworks.flashInfo.color);
  water.material.uniforms.flashAmt.value = fireworks.flashInfo.intensity;

  // Update all wildlife & mythical creatures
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

  // Particle & sky effects
  fireflies.material.uniforms.uTime.value = t;
  fireflies.material.uniforms.uAmt.value = smoothstep(0.22, 0.7, night);

  if (formation.visible) {
    formation.setMorph(story.formationMorph, t);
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
  shootingStars.update(dt, f.pos, night);
  helicopter.update(dt, t);
  noteDrop.update(dt, t, camera);

  sound.setMix({
    night,
    speed: story.speed,
    nearWater: smoothstep(0.75, 0.98, story.u),
    music: story.stage === "finale" ? 0.1 : story.voiceBusy || sound.speaking ? 0.02 : 0.05,
  });

  // Dedicated showcase camera framing so every creature is 100% clearly visible!
  if (!story.started) {
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -5.5 + Math.sin(t * 0.25) * 1.5)
      .addScaledVector(f.right, 3.2 * Math.cos(t * 0.2))
      .add(new THREE.Vector3(0, 2.3, 0));
    desiredLook.copy(f.pos).add(new THREE.Vector3(0, 1.3, 0));
  } else if (story.stage === "task_deer") {
    // Frame cyclist + deer herd together on the open right verge
    desiredPos.copy(f.pos).addScaledVector(f.tan, -5.8).addScaledVector(f.right, -1.8).add(new THREE.Vector3(0, 2.35, 0));
    desiredLook.copy(f.pos).lerp(deer.centerPos, 0.62).add(new THREE.Vector3(0, 1.0, 0));
  } else if (story.stage === "event_falcon") {
    // Frame blazing Fire Falcon swooping low right down the road ahead of cyclist
    desiredPos.copy(f.pos).addScaledVector(f.tan, -7.2).addScaledVector(f.right, 1.6).add(new THREE.Vector3(0, 2.0, 0));
    desiredLook.copy(f.pos).addScaledVector(f.tan, 12).lerp(fireFalcon.group.position, 0.6);
  } else if (story.stage === "task_tiger") {
    // Dramatic right-rear over-the-shoulder shot straight past headlamp at the Royal Bengal Tiger
    desiredPos.copy(f.pos).addScaledVector(f.tan, -4.6).addScaledVector(f.right, 2.4).add(new THREE.Vector3(0, 1.95, 0));
    desiredLook.copy(tiger.group.position).add(new THREE.Vector3(0, 0.9, 0));
  } else if (story.stage === "event_unicorn") {
    // Clear showcase shot framing the luminous Unicorn cantering and rearing beside the trail
    desiredPos.copy(f.pos).addScaledVector(f.tan, -5.2).addScaledVector(f.right, -2.0).add(new THREE.Vector3(0, 2.25, 0));
    desiredLook.copy(unicorn.group.position).add(new THREE.Vector3(0, 1.35, 0));
  } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
    const rx = riverX(f.pos.z);
    desiredPos.set(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
    const lookY = story.stage === "finale" ? 18 : story.stage === "countdown" ? 11 : 2.8;
    desiredLook.set(rx - 4, lookY, f.pos.z - 36);
  } else if (story.stage === "formation") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -6.5).addScaledVector(f.right, 1.6).add(new THREE.Vector3(0, 2.2, 0));
    desiredLook.copy(formation.position).add(new THREE.Vector3(0, 1.2, 0));
  } else {
    const sway = Math.sin(t * 0.4) * 0.85;
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -6.2)
      .addScaledVector(f.right, 1.7 + sway)
      .add(new THREE.Vector3(0, 2.3, 0));
    desiredLook.copy(f.pos).addScaledVector(f.tan, 8).add(new THREE.Vector3(0, 1.3, 0));
  }

  camPos.lerp(desiredPos, damp(2.6, dt));
  camLook.lerp(desiredLook, damp(3.2, dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  renderer.render(scene, camera);
}

animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updatePointScales();
});
