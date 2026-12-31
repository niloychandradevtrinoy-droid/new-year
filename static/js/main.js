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

// Put Bengali line ABOVE English so it reads clearly and naturally
subtitleEl.prepend(subBnEl);

/* ------------------------------------------------------------------ */
/*  RENDERER, SCENE, CAMERA                                            */
/* ------------------------------------------------------------------ */
const lowPower =
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

const renderer = new THREE.WebGLRenderer({ antialias: !lowPower, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc98a62, 0.011);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1400);

/* ------------------------------------------------------------------ */
/*  BUILD WORLD, ACTORS, EFFECTS                                       */
/* ------------------------------------------------------------------ */
const road = createRoad();
const heightFn = makeHeightFn(road);

createTerrain(scene, heightFn);
createRoadMesh(scene, road);
const water = createWater(scene);
const sky = createSky(scene);
createForest(scene, road, heightFn, lowPower);
const village = createVillage(scene, road, heightFn);
const lighting = createLighting(scene);

const cyclist = createCyclist(scene);
const sound = new Soundscape();

const UP = new THREE.Vector3(0, 1, 0);
function roadFrame(u) {
  const uu = clamp(u, 0, 1);
  const pos = road.curve.getPointAt(uu);
  const tan = road.curve.getTangentAt(uu).normalize();
  const right = new THREE.Vector3().crossVectors(tan, UP).normalize();
  return { pos, tan, right };
}

// 1. Spotted deer near u = 0.17
const deerFrame = roadFrame(0.17);
const deerPositions = [
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 4.4).addScaledVector(deerFrame.tan, 2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 6.4).addScaledVector(deerFrame.tan, -1.5),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 5.2).addScaledVector(deerFrame.tan, 5.0),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, -5.0).addScaledVector(deerFrame.tan, 3.2),
];
const deer = createDeerHerd(scene, deerPositions, heightFn);

// 2. Fire Falcon (আগুনের বাজপাখি)
const fireFalcon = createFireFalcon(scene);

// 3. Full Royal Bengal Tiger stalking from the left mangroves near u = 0.45
const tiger = createTiger(scene, roadFrame(0.45), heightFn);

// 4. Mythical Unicorn (মায়াবী ইউনিকর্ন) emerging near u = 0.57
const unicorn = createUnicorn(scene, roadFrame(0.57), heightFn);

// 5. Country boat on the river near the end
const boatObj = createBoat(scene);
const boat = boatObj.group;
const boatLight = boatObj.light;
const endFrame = roadFrame(0.995);
boat.position.set(riverX(endFrame.pos.z) + 4, WATER_Y + 0.08, endFrame.pos.z - 22);
boat.rotation.y = Math.PI * 0.45;

// Effects
const fireflies = createFireflies(scene, road, heightFn, lowPower ? 380 : 800);
const formation = createFireflyFormation(scene, lowPower ? 550 : 900);
const wishFlies = createWishFlies(scene);
const fireworks = createFireworks(scene, (p) => {
  sound.boom(p.distanceTo(camera.position));
});
const lanterns = createSkyLanterns(scene);
const riverLamps = createRiverLamps(scene);
const trailFX = createTrailFX(scene);
const shootingStars = createShootingStars(scene);

// Place firefly "2027" formation ahead of u = 0.77
const formFrame = roadFrame(0.77);
formation.position.copy(formFrame.pos).addScaledVector(formFrame.tan, 12);
formation.position.y = ROAD_Y + 1.8;
formation.lookAt(formFrame.pos.x, formation.position.y, formFrame.pos.z);

function updatePointScales() {
  const s = window.innerHeight * renderer.getPixelRatio() * 0.55;
  fireflies.material.uniforms.uScale.value = s;
  formation.material.uniforms.uScale.value = s;
  fireworks.material.uniforms.uScale.value = s;
}
updatePointScales();

/* ------------------------------------------------------------------ */
/*  QUEST LIST, SUBTITLES (FIXED BENGALI SHAPING) & VOICE              */
/* ------------------------------------------------------------------ */
const QUESTS = [
  { id: "deer", label: "হরিণের দলকে বেল বাজিয়ে শুভেচ্ছা", done: false },
  { id: "tiger", label: "বাঘের ছায়া পেরিয়ে শান্তভাবে চলা", done: false },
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

function updateVoicePill() {
  if (!story.started) {
    voicePill.classList.add("d-none");
    return;
  }
  if (sound.speaking) {
    voicePill.classList.remove("d-none");
    voicePill.querySelector("i").className = "bi bi-chat-dots-fill me-1";
    voiceLabel.textContent = "রাইডার কথা বলছে...";
  } else if (sound.hummingWanted && story.speed > 2) {
    voicePill.classList.remove("d-none");
    voicePill.querySelector("i").className = "bi bi-music-note-beamed me-1";
    voiceLabel.textContent = "গুনগুনিয়ে গান গাইছে...";
  } else {
    voicePill.classList.add("d-none");
  }
}

let subTimer = null;
function showSubtitle(bn, en = "", duration = 6500, speak = false) {
  clearTimeout(subTimer);
  subtitleEl.classList.remove("out", "in");
  // Render Bengali as unbroken text so Unicode conjuncts (যুক্তবর্ণ) & vowel signs stay 100% crisp!
  subBnEl.textContent = bn || "";
  subEnEl.textContent = en || "";
  void subtitleEl.offsetWidth; // restart fade animation
  subtitleEl.classList.add("in");

  if (speak && bn) {
    sound.speakBangla(bn, {
      onStart: updateVoicePill,
      onEnd: updateVoicePill,
    });
  }

  if (duration > 0) {
    subTimer = setTimeout(() => {
      subtitleEl.classList.remove("in");
      subtitleEl.classList.add("out");
    }, duration);
  }
}

/* ------------------------------------------------------------------ */
/*  TASK UI HELPERS                                                    */
/* ------------------------------------------------------------------ */
function showTask({ icon, text, btnText, progress = 0, onBtn }) {
  taskIconEl.innerHTML = `<i class="bi ${icon}"></i>`;
  taskTextEl.textContent = text;
  taskTextEl.style.fontFamily = "var(--bn)";
  taskProgEl.style.width = `${clamp(progress, 0, 100)}%`;
  if (btnText) {
    taskBtnEl.textContent = btnText;
    taskBtnEl.style.fontFamily = "var(--bn)";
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
/*  STORY STATE MACHINE (SHORTER, LIVELIER, MORE MAGICAL)              */
/* ------------------------------------------------------------------ */
const CHAPTERS = [
  { p: 0.0, num: "অধ্যায় ১ · Chapter I", title: "সোনালি বিকেল" },
  { p: 0.27, num: "অধ্যায় ২ · Chapter II", title: "আগুনের বাজপাখি ও সন্ধ্যা" },
  { p: 0.54, num: "অধ্যায় ৩ · Chapter III", title: "জ্যোৎস্নায় ইউনিকর্ন ও জোনাকি" },
  { p: 0.84, num: "অধ্যায় ৪ · Chapter IV", title: "নদীর ঘাট ও ফানুস" },
  { p: 0.98, num: "অধ্যায় ৫ · Chapter V", title: "শুভ নববর্ষ ২০২৭" },
];

const story = {
  started: false,
  u: 0.005,
  speed: 0,
  targetSpeed: 13.5,
  chapterIdx: -1,
  stage: "intro", // intro | ride | task_deer | task_tiger | task_flies | formation | task_lamps | countdown | finale
  stageTime: 0,
  taskCount: 0,
  formationMorph: 0,
  countdownVal: 6,
  fwTimer: 0,
  freeSky: false,
  wishFetched: false,
  waveTimer: 0,
  lookTargetYaw: 0,
  lookTargetPitch: 0,
  triggered: new Set(),
};

function setChapter(idx) {
  if (story.chapterIdx === idx) return;
  story.chapterIdx = idx;
  const ch = CHAPTERS[idx];
  chapterNumEl.textContent = ch.num;
  chapterTitleEl.textContent = ch.title;
  chapterTitleEl.style.fontFamily = "var(--bn)";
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
  renderQuests(null);
}

/* ---------- Tasks & Magical Encounters ---------- */
function startDeerTask() {
  story.stage = "task_deer";
  story.stageTime = 0;
  story.lookTargetYaw = -0.55;
  renderQuests("deer");
  showSubtitle(
    "আরে বাহ! চিত্রা হরিণের দল! একটু বেল বাজিয়ে ওদের শুভেচ্ছা জানাই!",
    "Look! A herd of spotted deer — ring the bell gently to greet them.",
    7500,
    true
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
  story.waveTimer = 2.0;
  story.lookTargetYaw = 0;
  setTaskProgress(100);
  completeQuest("deer");
  setTimeout(hideTask, 450);
  showSubtitle(
    "হাহা! ওরা বনের ভেতর দৌড়ে গেল! চলো, বন্ধুরা ডাকছে—তাড়াতাড়ি যাই!",
    "They bounded into the mangroves! Hurry up, friends are calling!",
    5000,
    true
  );
  story.stage = "ride";
  story.stageTime = 0;
}

function triggerFireFalcon() {
  story.triggered.add("falcon");
  const f = roadFrame(story.u);
  fireFalcon.trigger(f.pos, f.tan, f.right);
  sound.falconCry();
  story.lookTargetPitch = 0.45;
  setTimeout(() => (story.lookTargetPitch = 0), 4200);
  showSubtitle(
    "ওই দেখো! আকাশে আগুনের বাজপাখি! কী অদ্ভুত সুন্দর দৃশ্য!",
    "Look up! A blazing Fire Falcon soaring above the Sundarbans!",
    5500,
    true
  );
}

function startTigerTask() {
  story.stage = "task_tiger";
  story.stageTime = 0;
  story.taskCount = 0;
  story.lookTargetYaw = 0.6;
  tiger.state.target = 1;
  sound.growl();
  renderQuests("tiger");
  showSubtitle(
    "উফ! ঝোপের ভেতর বাঘের চোখ! ভয় পেলে চলবে না, শান্তভাবে প্যাডেল চালাতে হবে!",
    "Golden tiger eyes in the bushes… Stay calm and pedal steadily!",
    7500,
    true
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
  story.speed = Math.max(story.speed, 6.5);
  if (story.taskCount >= 3) {
    tiger.state.target = 0;
    tiger.state.retreating = true;
    story.lookTargetYaw = 0;
    completeQuest("tiger");
    setTimeout(hideTask, 450);
    showSubtitle(
      "বাঁচা গেল! সুন্দরবনের রাজা আমাদের শান্তিতে যেতে দিল! বন্ধুরা অপেক্ষা করছে, জোরে চালাও!",
      "Safe! The guardian of the Sundarbans let us pass. Let's ride faster!",
      5500,
      true
    );
    story.stage = "ride";
    story.stageTime = 0;
  }
}

function triggerUnicornMoment() {
  story.triggered.add("unicorn");
  sound.unicornShimmer();
  story.lookTargetYaw = -0.65;
  setTimeout(() => (story.lookTargetYaw = 0), 4200);
  showSubtitle(
    "এ আমি কী দেখছি! সুন্দরবনের জ্যোৎস্নায় এক মায়াবী ইউনিকর্ন!",
    "What a miracle — a luminous Unicorn in the moonlit Sundarbans!",
    5500,
    true
  );
}

function startFliesTask() {
  story.stage = "task_flies";
  story.stageTime = 0;
  story.taskCount = 0;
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

  showSubtitle(
    "কী সুন্দর জোনাকি! ৩টি জোনাকি ধরে আলো জমাও, তারপর তাড়াতাড়ি ঘাটে যাই!",
    "Catch 3 glowing wish-flies to light the way to the riverbank!",
    7000,
    true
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
    showSubtitle(
      "বাহ! জোনাকিরা মিলে আকাশে ২০২৭ লিখছে! চলো, ঘাট আর বেশি দূরে নয়!",
      "Look! The fireflies are spelling 2027 in the dark!",
      5200,
      true
    );
  }
}

function startLampsTask() {
  story.stage = "task_lamps";
  story.stageTime = 0;
  story.taskCount = 0;
  story.waveTimer = 2.4;
  renderQuests("lamps");
  showSubtitle(
    "পৌঁছে গেছি! বন্ধুরা সব অপেক্ষা করছে! নদীতে প্রদীপ ভাসাই আর ফানুস উড়াই!",
    "We made it to the riverbank! Float 3 lamps and release the sky lanterns!",
    7500,
    true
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
  renderQuests("midnight");
  fetchFinalWish();
  showSubtitle(
    "আর মাত্র কয়েক সেকেন্ড... নতুন বছর আসছে!",
    "Almost midnight… 2027 is here!",
    4000,
    true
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
  story.waveTimer = 5.0;
  completeQuest("midnight");
  countdownEl.innerHTML = "";

  const f = roadFrame(0.995);
  const center = new THREE.Vector3(riverX(f.pos.z) - 4, 34, f.pos.z - 52);
  sound.launch();
  fireworks.launch(new THREE.Vector3(center.x, 1, center.z), center, "text", "2027");
  setTimeout(() => launchShowBurst("willow"), 450);
  setTimeout(() => launchShowBurst("heart"), 950);
  setTimeout(() => launchShowBurst("ring"), 1450);

  showSubtitle(
    "শুভ নববর্ষ ২০২৭! তোমার জীবন আলো, ভালোবাসা আর আনন্দে ভরে উঠুক!",
    "Happy New Year 2027! May your life shine with light, love, and joy!",
    7000,
    true
  );

  setTimeout(() => {
    if (story.stage === "finale") finaleEl.classList.add("show");
  }, 3000);
}

/* ------------------------------------------------------------------ */
/*  POINTER INTERACTION                                                */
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
const VOICE_LINES = [
  "আহা, কী সুন্দর বিকেল! বন্ধুরা নদীর ঘাটে ডাকছে, রাত বারোটার আগেই তাড়াতাড়ি যেতে হবে!",
  "আরে বাহ! চিত্রা হরিণের দল! একটু বেল বাজিয়ে ওদের শুভেচ্ছা জানাই!",
  "হাহা! ওরা বনের ভেতর দৌড়ে গেল! চলো, বন্ধুরা ডাকছে—তাড়াতাড়ি যাই!",
  "বন্ধুরা বারবার ডাকছে, তাড়াতাড়ি ঘাটে পৌঁছাতে হবে!",
  "ওই দেখো! আকাশে আগুনের বাজপাখি! কী অদ্ভুত সুন্দর দৃশ্য!",
  "উফ! ঝোপের ভেতর বাঘের চোখ! ভয় পেলে চলবে না, শান্তভাবে প্যাডেল চালাতে হবে!",
  "বাঁচা গেল! সুন্দরবনের রাজা আমাদের শান্তিতে যেতে দিল! বন্ধুরা অপেক্ষা করছে, জোরে চালাও!",
  "এ আমি কী দেখছি! সুন্দরবনের জ্যোৎস্নায় এক মায়াবী ইউনিকর্ন!",
  "কী সুন্দর জোনাকি! ৩টি জোনাকি ধরে আলো জমাও, তারপর তাড়াতাড়ি ঘাটে যাই!",
  "বাহ! জোনাকিরা মিলে আকাশে ২০২৭ লিখছে! চলো, ঘাট আর বেশি দূরে নয়!",
  "পৌঁছে গেছি! বন্ধুরা সব অপেক্ষা করছে! নদীতে প্রদীপ ভাসাই আর ফানুস উড়াই!",
  "আর মাত্র কয়েক সেকেন্ড... নতুন বছর আসছে!",
  "শুভ নববর্ষ ২০২৭! তোমার জীবন আলো, ভালোবাসা আর আনন্দে ভরে উঠুক!",
];

// Preload realistic Bengali audio clips in background for zero-delay playback
sound.preloadBangla(VOICE_LINES);

btnBegin.addEventListener("click", () => {
  sound.init();
  story.started = true;
  story.stage = "ride";
  story.stageTime = 0;
  introEl.classList.add("gone");
  hudEl.classList.remove("hud-hidden");
  setChapter(0);
  showSubtitle(
    "আহা, কী সুন্দর বিকেল! বন্ধুরা নদীর ঘাটে ডাকছে, রাত বারোটার আগেই তাড়াতাড়ি যেতে হবে!",
    "What a lovely evening! Friends are calling from the riverbank — let's ride before midnight!",
    6800,
    true
  );
});

const btnSound = document.getElementById("btn-sound");
btnSound.addEventListener("click", () => {
  sound.init();
  sound.setEnabled(!sound.enabled);
  btnSound.innerHTML = sound.enabled ? '<i class="bi bi-volume-up"></i>' : '<i class="bi bi-volume-mute"></i>';
  updateVoicePill();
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
  const url = new URL(window.location.href);
  url.searchParams.set("to", recipient);
  url.searchParams.set("from", sender);
  document.getElementById("share-url").value = url.toString();
  document.getElementById("share-box").classList.remove("d-none");
});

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

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  let shouldHum = false;

  if (story.started) {
    story.stageTime += dt;
    if (story.waveTimer > 0) story.waveTimer = Math.max(0, story.waveTimer - dt);

    if (story.stage === "ride") {
      story.targetSpeed = 14.0;
      shouldHum = !sound.speaking;

      if (story.u >= 0.15 && !QUESTS[0].done) {
        startDeerTask();
      } else if (story.u >= 0.22 && !story.triggered.has("hurry")) {
        story.triggered.add("hurry");
        showSubtitle(
          "বন্ধুরা বারবার ডাকছে, তাড়াতাড়ি ঘাটে পৌঁছাতে হবে!",
          "Friends keep calling — gotta reach the riverbank soon!",
          4600,
          true
        );
      } else if (story.u >= 0.28 && !story.triggered.has("falcon")) {
        triggerFireFalcon();
      } else if (story.u >= 0.43 && !QUESTS[1].done) {
        startTigerTask();
      } else if (story.u >= 0.56 && !story.triggered.has("unicorn")) {
        triggerUnicornMoment();
      } else if (story.u >= 0.71 && !QUESTS[2].done) {
        startFliesTask();
      } else if (story.u >= 0.985 && !QUESTS[3].done) {
        startLampsTask();
      }
    } else if (story.stage === "task_deer") {
      story.targetSpeed = 0.7;
    } else if (story.stage === "task_tiger") {
      story.targetSpeed = 1.6;
    } else if (story.stage === "task_flies") {
      story.targetSpeed = 0.5;
    } else if (story.stage === "formation") {
      story.targetSpeed = 4.2;
      story.formationMorph = clamp(story.formationMorph + dt * 0.36, 0, 1);
      if (story.stageTime > 4.6) {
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
    }
  } else {
    story.targetSpeed = 0;
  }

  // Toggle gentle human humming while cruising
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
    const away = new THREE.Vector3().subVectors(pos, f.pos);
    away.y = 0;
    return away.lengthSq() > 0.01 ? away.normalize() : new THREE.Vector3(1, 0, 0);
  });
  fireFalcon.update(dt, t);
  tiger.update(dt, t, f.pos, story.stage);
  unicorn.update(dt, t, f.pos);

  boat.position.z = endFrame.pos.z - 22 + Math.sin(t * 0.12) * 8;
  boat.position.y = WATER_Y + 0.08 + Math.sin(t * 1.4) * 0.05;
  boat.rotation.z = Math.sin(t * 1.1) * 0.03;

  // Update particle & sky effects
  fireflies.material.uniforms.uTime.value = t;
  fireflies.material.uniforms.uAmt.value = smoothstep(0.22, 0.7, night);

  if (formation.visible) {
    formation.material.uniforms.uTime.value = t;
    formation.material.uniforms.uMorph.value = story.formationMorph;
    formation.material.uniforms.uAmt.value = smoothstep(0.0, 0.2, story.formationMorph);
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

  sound.setMix({
    night,
    speed: story.speed,
    nearWater: smoothstep(0.75, 0.98, story.u),
    music: story.stage === "finale" ? 0.1 : sound.speaking ? 0.025 : 0.05,
  });

  // Cinematic camera choreography
  if (!story.started) {
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -5.5 + Math.sin(t * 0.25) * 1.5)
      .addScaledVector(f.right, 3.2 * Math.cos(t * 0.2))
      .add(new THREE.Vector3(0, 2.3, 0));
    desiredLook.copy(f.pos).add(new THREE.Vector3(0, 1.3, 0));
  } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
    const rx = riverX(f.pos.z);
    desiredPos.set(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
    const lookY = story.stage === "finale" ? 18 : story.stage === "countdown" ? 11 : 2.8;
    desiredLook.set(rx - 4, lookY, f.pos.z - 36);
  } else if (story.stage === "formation") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -6.5).addScaledVector(f.right, 1.6).add(new THREE.Vector3(0, 2.2, 0));
    desiredLook.copy(formation.position).add(new THREE.Vector3(0, 1.2, 0));
  } else if (fireFalcon.state.active) {
    // Tilt slightly upward so the blazing Fire Falcon is dramatically framed!
    desiredPos.copy(f.pos).addScaledVector(f.tan, -6.8).addScaledVector(f.right, 2.0).add(new THREE.Vector3(0, 2.1, 0));
    desiredLook.copy(f.pos).addScaledVector(f.tan, 10).lerp(fireFalcon.group.position, 0.45);
  } else {
    const sway = Math.sin(t * 0.4) * 0.9;
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -6.2)
      .addScaledVector(f.right, 1.7 + sway)
      .add(new THREE.Vector3(0, 2.3, 0));
    desiredLook.copy(f.pos).addScaledVector(f.tan, 8).add(new THREE.Vector3(0, 1.3, 0));
  }

  camPos.lerp(desiredPos, damp(2.4, dt));
  camLook.lerp(desiredLook, damp(3.0, dt));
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
