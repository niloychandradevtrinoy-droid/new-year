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
  createTigerEyes,
  createBoat,
} from "./actors.js";
import {
  createFireflies,
  createFireflyFormation,
  createWishFlies,
  createFireworks,
  createSkyLanterns,
  createRiverLamps,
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

/* ------------------------------------------------------------------ */
/*  RENDERER, SCENE, CAMERA                                            */
/* ------------------------------------------------------------------ */
const lowPower =
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

const renderer = new THREE.WebGLRenderer({ antialias: !lowPower, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
const water = createWater(scene, lowPower);
const sky = createSky(scene);
createForest(scene, road, heightFn, lowPower);
createVillage(scene, road, heightFn);
const lighting = createLighting(scene);

const cyclist = createCyclist(scene);
const sound = new Soundscape();

// Helper to get point & side vector on road at normalized u (0..1)
const UP = new THREE.Vector3(0, 1, 0);
function roadFrame(u) {
  const uu = clamp(u, 0, 1);
  const pos = road.curve.getPointAt(uu);
  const tan = road.curve.getTangentAt(uu).normalize();
  const right = new THREE.Vector3().crossVectors(tan, UP).normalize();
  return { pos, tan, right };
}

// Spotted deer near u = 0.19
const deerFrame = roadFrame(0.19);
const deerPositions = [
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 4.5).addScaledVector(deerFrame.tan, 2),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 6.8).addScaledVector(deerFrame.tan, -1.5),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, 5.4).addScaledVector(deerFrame.tan, 5.5),
  deerFrame.pos.clone().addScaledVector(deerFrame.right, -5.2).addScaledVector(deerFrame.tan, 3.5),
];
const deer = createDeerHerd(scene, deerPositions, heightFn);

// Tiger eyes in the bushes near u = 0.42
const tigerFrame = roadFrame(0.42);
const tigerPos = tigerFrame.pos.clone().addScaledVector(tigerFrame.right, -4.6);
tigerPos.y = heightFn(tigerPos.x, tigerPos.z) + 0.95;
const tiger = createTigerEyes(scene, tigerPos);

// Country boat on the river near the end
const boat = createBoat(scene);
const endFrame = roadFrame(0.995);
boat.position.set(riverX(endFrame.pos.z) + 4, WATER_Y + 0.08, endFrame.pos.z - 22);
boat.rotation.y = Math.PI * 0.45;

// Effects
const fireflies = createFireflies(scene, road, heightFn, lowPower ? 350 : 750);
const formation = createFireflyFormation(scene, lowPower ? 550 : 900);
const wishFlies = createWishFlies(scene);
const fireworks = createFireworks(scene, (p) => {
  sound.boom(p.distanceTo(camera.position));
});
const lanterns = createSkyLanterns(scene);
const riverLamps = createRiverLamps(scene);

// Place firefly formation ahead of u = 0.65
const formFrame = roadFrame(0.67);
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
/*  QUEST LIST & SUBTITLES                                             */
/* ------------------------------------------------------------------ */
const QUESTS = [
  { id: "deer", label: "Greet the spotted deer", done: false },
  { id: "tiger", label: "Ride calmly past the shadow", done: false },
  { id: "flies", label: "Catch 3 wish-flies", done: false },
  { id: "lamps", label: "Float river lamps & fanush", done: false },
  { id: "midnight", label: "Welcome 2027 at midnight", done: false },
];

function renderQuests(activeId) {
  questListEl.innerHTML = "";
  QUESTS.forEach((q) => {
    const li = document.createElement("li");
    if (q.done) li.classList.add("done");
    else if (q.id === activeId) li.classList.add("active");
    const icon = q.done ? "bi-check-circle-fill" : q.id === activeId ? "bi-record-circle" : "bi-circle";
    li.innerHTML = `<i class="bi ${icon}"></i><span>${q.label}</span>`;
    questListEl.appendChild(li);
  });
}
renderQuests(null);

let subTimer = null;
function showSubtitle(en, bn = "", duration = 5500) {
  clearTimeout(subTimer);
  subtitleEl.classList.remove("out");
  subEnEl.innerHTML = "";
  subBnEl.innerHTML = "";
  [...en].forEach((ch, i) => {
    const span = document.createElement("span");
    span.className = "ch";
    span.textContent = ch;
    span.style.animationDelay = `${Math.min(i * 22, 1100)}ms`;
    subEnEl.appendChild(span);
  });
  if (bn) {
    [...bn].forEach((ch, i) => {
      const span = document.createElement("span");
      span.className = "ch";
      span.textContent = ch;
      span.style.animationDelay = `${300 + Math.min(i * 22, 1000)}ms`;
      subBnEl.appendChild(span);
    });
  }
  if (duration > 0) {
    subTimer = setTimeout(() => subtitleEl.classList.add("out"), duration);
  }
}

/* ------------------------------------------------------------------ */
/*  TASK UI HELPERS                                                    */
/* ------------------------------------------------------------------ */
let activeTask = null;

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
  { p: 0.0, num: "Chapter I", title: "Golden Hour" },
  { p: 0.25, num: "Chapter II", title: "Dusk in the Mangroves" },
  { p: 0.48, num: "Chapter III", title: "Firefly Clearing" },
  { p: 0.72, num: "Chapter IV", title: "The Riverbank" },
  { p: 0.96, num: "Chapter V", title: "Midnight · 2027" },
];

const story = {
  started: false,
  u: 0.005, // normalized position along road (0..0.995)
  speed: 0, // m/s
  targetSpeed: 6.2,
  chapterIdx: -1,
  stage: "intro", // intro | ride | task_deer | task_tiger | task_flies | formation | task_lamps | countdown | finale
  stageTime: 0,
  taskCount: 0,
  formationMorph: 0,
  countdownVal: 6,
  fwTimer: 0,
  freeSky: false,
  wishFetched: false,
  shownSubs: new Set(),
};

function setChapter(idx) {
  if (story.chapterIdx === idx) return;
  story.chapterIdx = idx;
  const ch = CHAPTERS[idx];
  chapterNumEl.textContent = ch.num;
  chapterTitleEl.textContent = ch.title;
}

function formatClock(p) {
  // 17:30 (1050 min) -> 24:00 (1440 min)
  const mins = Math.min(1440, Math.floor(lerp(1050, 1440, clamp(p, 0, 1))));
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

/* ---------- Trigger Tasks ---------- */
function startDeerTask() {
  story.stage = "task_deer";
  story.stageTime = 0;
  activeTask = "deer";
  renderQuests("deer");
  showSubtitle(
    "A herd of spotted deer rests by the trail. Ring your bell softly to greet them.",
    "পথের ধারে চিত্রা হরিণের দল। আলতো করে বেল বাজিয়ে ওদের শুভেচ্ছা জানাও।",
    7000
  );
  showTask({
    icon: "bi-bell-fill",
    text: "Ring the bicycle bell to greet the deer",
    btnText: "Ring Bell",
    progress: 0,
    onBtn: finishDeerTask,
  });
}

function finishDeerTask() {
  if (story.stage !== "task_deer") return;
  sound.bell();
  sound.rustle();
  setTaskProgress(100);
  completeQuest("deer");
  activeTask = null;
  setTimeout(hideTask, 500);
  showSubtitle(
    "They bound back into the mangroves, wishing you a safe journey.",
    "ওরা সুন্দরবনের গভীরে মিলিয়ে গেল—তোমার যাত্রা শুভ হোক।",
    4500
  );
  story.stage = "ride";
  story.stageTime = 0;
}

function startTigerTask() {
  story.stage = "task_tiger";
  story.stageTime = 0;
  story.taskCount = 0;
  activeTask = "tiger";
  tiger.state.target = 1;
  sound.growl();
  renderQuests("tiger");
  showSubtitle(
    "Two golden eyes watch from the dark bushes… Don't panic. Pedal calmly forward.",
    "অন্ধকার ঝোপের ভেতর থেকে দুটি সোনালি চোখ তাকিয়ে আছে… ভয় পেয়ো না, শান্তভাবে প্যাডেল চালাও।",
    7500
  );
  showTask({
    icon: "bi-eye-fill",
    text: "Tap 'Pedal Calmly' 3 times to ride past the shadow",
    btnText: "Pedal Calmly",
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
    completeQuest("tiger");
    activeTask = null;
    setTimeout(hideTask, 500);
    showSubtitle(
      "The guardian of the Sundarbans lets you pass in peace.",
      "সুন্দরবনের প্রহরী তোমাকে শান্তিতে যেতে দিল।",
      4500
    );
    story.stage = "ride";
    story.stageTime = 0;
  }
}

function startFliesTask() {
  story.stage = "task_flies";
  story.stageTime = 0;
  story.taskCount = 0;
  activeTask = "flies";
  renderQuests("flies");

  const f = roadFrame(story.u);
  wishFlies.forEach((wf, i) => {
    const angle = (i - 2) * 0.45;
    const dist = 5.5 + (i % 2) * 2.2;
    wf.home
      .copy(f.pos)
      .addScaledVector(f.tan, dist * Math.cos(angle))
      .addScaledVector(f.right, dist * Math.sin(angle));
    wf.home.y = ROAD_Y + 1.4 + (i % 3) * 0.55;
    wf.sprite.position.copy(wf.home);
    wf.sprite.visible = true;
    wf.sprite.material.opacity = 1;
    wf.alive = true;
    wf.dying = 0;
  });

  showSubtitle(
    "The night wakes up with wish-flies. Tap 3 glowing orbs to gather their light.",
    "রাতের বন জোনাকিতে ভরে উঠেছে। ৩টি উজ্জ্বল জোনাকিতে ট্যাপ করে আলো জমাও।",
    7500
  );
  showTask({
    icon: "bi-brightness-high-fill",
    text: "Tap 3 glowing wish-flies in the forest (0 / 3)",
    btnText: "Catch One",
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
  taskTextEl.textContent = `Tap 3 glowing wish-flies in the forest (${story.taskCount} / 3)`;

  if (story.taskCount >= 3) {
    wishFlies.forEach((w) => {
      w.alive = false;
      w.dying = 1;
    });
    completeQuest("flies");
    activeTask = null;
    setTimeout(hideTask, 500);
    // Reveal the firefly "2027" formation ahead!
    formation.visible = true;
    story.formationMorph = 0;
    story.stage = "formation";
    story.stageTime = 0;
    showSubtitle(
      "Look ahead — the forest is writing a message in the dark.",
      "সামনে তাকাও—অন্ধকারের বুকে বন এক নতুন বছরের বার্তা লিখছে।",
      6000
    );
  }
}

function startLampsTask() {
  story.stage = "task_lamps";
  story.stageTime = 0;
  story.taskCount = 0;
  activeTask = "lamps";
  renderQuests("lamps");
  showSubtitle(
    "You have reached the riverbank. Float 3 lamps on the water and release the sky lanterns.",
    "তুমি নদীর ঘাটে পৌঁছে গেছো। জলে ৩টি প্রদীপ ভাসাও আর আকাশে ফানুস উড়িয়ে দাও।",
    8000
  );
  showTask({
    icon: "bi-fire",
    text: "Float river lamps (0 / 3)",
    btnText: "Float Lamp",
    progress: 0,
    onBtn: stepLampsTask,
  });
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
      taskTextEl.textContent = `Float river lamps (${story.taskCount} / 3)`;
    } else {
      taskTextEl.textContent = "Now release the sky lanterns (Fanush) for 2027!";
      taskBtnEl.textContent = "Release Fanush";
    }
  } else {
    sound.chime(1.5);
    const origin = new THREE.Vector3(f.pos.x - 14, WATER_Y + 1.5, f.pos.z - 16);
    lanterns.release(origin, 28, 16);
    setTaskProgress(100);
    completeQuest("lamps");
    activeTask = null;
    setTimeout(hideTask, 500);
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
    "Almost midnight. Listen to the river…",
    "প্রায় মধ্যরাত। নদীর শব্দ শোনো…",
    4000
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
  completeQuest("midnight");
  countdownEl.innerHTML = "";
  subtitleEl.classList.add("out");

  // Big midnight salute: "2027" text burst + heart + peony
  const f = roadFrame(0.995);
  const center = new THREE.Vector3(riverX(f.pos.z) - 4, 34, f.pos.z - 52);
  sound.launch();
  fireworks.launch(new THREE.Vector3(center.x, 1, center.z), center, "text", "2027");
  setTimeout(() => launchShowBurst("willow"), 450);
  setTimeout(() => launchShowBurst("heart"), 950);
  setTimeout(() => launchShowBurst("ring"), 1450);

  setTimeout(() => {
    if (story.stage === "finale") finaleEl.classList.add("show");
  }, 2800);
}

/* ------------------------------------------------------------------ */
/*  POINTER INTERACTION (WISH-FLIES & TAP SKY FOR FIREWORKS)           */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (!story.started) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;

  // Catch wish-flies by generous screen-space proximity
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

  // Free sky firework launching during finale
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

// Keyboard shortcut (Space / Enter triggers active task button)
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
  showSubtitle(
    "31 December 2026. One last bicycle ride through the Sundarbans before midnight.",
    "৩১ ডিসেম্বর ২০২৬। মধ্যরাতের আগে সুন্দরবনের পথে বছরের শেষ সাইকেল যাত্রা।",
    6500
  );
});

const btnSound = document.getElementById("btn-sound");
btnSound.addEventListener("click", () => {
  sound.init();
  sound.setEnabled(!sound.enabled);
  btnSound.innerHTML = sound.enabled ? '<i class="bi bi-volume-up"></i>' : '<i class="bi bi-volume-mute"></i>';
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

// Initialize cyclist & camera at start
{
  const f = roadFrame(story.u);
  cyclist.root.position.copy(f.pos);
  cyclist.root.rotation.y = Math.atan2(-f.tan.z, f.tan.x);
  camPos.copy(f.pos).addScaledVector(f.tan, -7.5).addScaledVector(f.right, 2.2).add(new THREE.Vector3(0, 2.6, 0));
  camLook.copy(f.pos).addScaledVector(f.tan, 6).add(new THREE.Vector3(0, 1.3, 0));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// World ready — reveal Begin button
loadingEl.classList.add("d-none");
btnBegin.classList.remove("d-none");

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  // Story progression
  if (story.started) {
    story.stageTime += dt;

    if (story.stage === "ride") {
      story.targetSpeed = 11.5;
      // Trigger story events along the road
      if (story.u >= 0.175 && !QUESTS[0].done) {
        startDeerTask();
      } else if (story.u >= 0.395 && !QUESTS[1].done) {
        startTigerTask();
      } else if (story.u >= 0.61 && !QUESTS[2].done) {
        startFliesTask();
      } else if (story.u >= 0.985 && !QUESTS[3].done) {
        startLampsTask();
      }
      // Atmospheric mid-ride subtitles
      if (story.u > 0.27 && !story.shownSubs.has("dusk")) {
        story.shownSubs.add("dusk");
        showSubtitle(
          "The last sun of 2026 slips behind the sundari trees. Your headlamp flickers on.",
          "২০২৬-এর শেষ সূর্য সুন্দরী গাছের আড়ালে ডুবে গেল। সাইকেলের আলো জ্বলে উঠেছে।",
          6000
        );
      }
      if (story.u > 0.78 && !story.shownSubs.has("river")) {
        story.shownSubs.add("river");
        showSubtitle(
          "The air turns cool. Ahead, the wide river of the Sundarbans awaits midnight.",
          "বাতাস ঠান্ডা হয়ে আসছে। সামনে সুন্দরবনের প্রশস্ত নদী মধ্যরাতের অপেক্ষায়।",
          6000
        );
      }
    } else if (story.stage === "task_deer") {
      story.targetSpeed = 0.6;
    } else if (story.stage === "task_tiger") {
      story.targetSpeed = 1.4;
    } else if (story.stage === "task_flies") {
      story.targetSpeed = 0.4;
    } else if (story.stage === "formation") {
      story.targetSpeed = 3.2;
      story.formationMorph = clamp(story.formationMorph + dt * 0.28, 0, 1);
      if (story.stageTime > 6.5) {
        story.stage = "ride";
        story.stageTime = 0;
      }
    } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
      story.targetSpeed = 0;
    }

    // Countdown tick logic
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

    // Continuous celebration fireworks during finale
    if (story.stage === "finale") {
      story.fwTimer -= dt;
      if (story.fwTimer <= 0) {
        story.fwTimer = 1.3 + Math.random() * 1.6;
        const types = ["peony", "willow", "ring", "heart"];
        launchShowBurst(types[Math.floor(Math.random() * types.length)]);
      }
    }
  } else {
    story.targetSpeed = 0;
  }

  // Advance cyclist along road
  story.speed = lerp(story.speed, story.targetSpeed, damp(2.8, dt));
  const dist = story.speed * dt;
  story.u = clamp(story.u + dist / road.length, 0, 0.995);

  const f = roadFrame(story.u);
  const fAhead = roadFrame(story.u + 0.012);
  cyclist.root.position.copy(f.pos);
  const targetYaw = Math.atan2(-f.tan.z, f.tan.x);
  cyclist.root.rotation.y = targetYaw;

  // Subtle lean into curves
  const crossY = f.tan.x * fAhead.tan.z - f.tan.z * fAhead.tan.x;
  const targetLean = clamp(crossY * 1.4, -0.2, 0.2) * clamp(story.speed / 8, 0, 1);
  cyclist.lean.rotation.x = lerp(cyclist.lean.rotation.x, targetLean, damp(4, dt));
  cyclist.state.steer = clamp(-crossY * 2.5, -0.35, 0.35);

  // Update chapter & HUD progress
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

  // Update lighting & time-of-day
  lighting.update(p, { focus: f.pos, sky, scene, renderer, water });
  const night = lighting.state.night;
  cyclist.state.lightOn = smoothstep(0.2, 0.65, night);
  cyclist.update(dist, story.speed, dt);

  // Update sky & water shaders
  sky.material.uniforms.time.value = t;
  water.material.uniforms.time.value += dt * 0.45;

  // Update deer, tiger, boat
  deer.update(dt, t, f.pos, (pos) => {
    const away = new THREE.Vector3().subVectors(pos, f.pos);
    away.y = 0;
    return away.lengthSq() > 0.01 ? away.normalize() : new THREE.Vector3(1, 0, 0);
  });
  tiger.update(dt, t, f.pos);
  boat.position.z = endFrame.pos.z - 22 + Math.sin(t * 0.12) * 8;
  boat.position.y = WATER_Y + 0.08 + Math.sin(t * 1.4) * 0.05;
  boat.rotation.z = Math.sin(t * 1.1) * 0.03;

  // Update effects
  fireflies.material.uniforms.uTime.value = t;
  fireflies.material.uniforms.uAmt.value = smoothstep(0.25, 0.75, night);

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
      const sc = 0.85 + Math.sin(t * 4 + wf.phase) * 0.18;
      wf.sprite.scale.setScalar(sc);
    } else if (wf.dying > 0) {
      wf.dying = Math.max(0, wf.dying - dt * 2.5);
      wf.sprite.position.y += dt * 2.2;
      wf.sprite.material.opacity = wf.dying;
      wf.sprite.scale.setScalar(0.85 + (1 - wf.dying) * 1.5);
      if (wf.dying <= 0) wf.sprite.visible = false;
    }
  });

  // Align firework text orientation to camera right/up
  fireworks.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  fireworks.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  fireworks.update(dt);
  lanterns.update(dt, t);
  riverLamps.update(dt, t);

  // Sound mix
  sound.setMix({
    night,
    speed: story.speed,
    nearWater: smoothstep(0.75, 0.98, story.u),
    music: story.stage === "finale" ? 0.11 : 0.055,
  });

  // Cinematic camera choreography
  if (!story.started) {
    // Gentle orbit around cyclist at sunset before starting
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -5.5 + Math.sin(t * 0.25) * 1.5)
      .addScaledVector(f.right, 3.2 * Math.cos(t * 0.2))
      .add(new THREE.Vector3(0, 2.3, 0));
    desiredLook.copy(f.pos).add(new THREE.Vector3(0, 1.3, 0));
  } else if (story.stage === "task_lamps" || story.stage === "countdown" || story.stage === "finale") {
    // Wide scenic view over cyclist, river, lanterns & fireworks sky
    const rx = riverX(f.pos.z);
    desiredPos.set(f.pos.x + 6.5, ROAD_Y + 3.2, f.pos.z + 7.5);
    const lookY = story.stage === "finale" ? 18 : story.stage === "countdown" ? 11 : 2.8;
    desiredLook.set(rx - 4, lookY, f.pos.z - 36);
  } else if (story.stage === "formation") {
    desiredPos.copy(f.pos).addScaledVector(f.tan, -6.5).addScaledVector(f.right, 1.6).add(new THREE.Vector3(0, 2.2, 0));
    desiredLook.copy(formation.position).add(new THREE.Vector3(0, 1.2, 0));
  } else {
    // Smooth cinematic follow-cam behind cyclist
    const sway = Math.sin(t * 0.35) * 0.9;
    desiredPos
      .copy(f.pos)
      .addScaledVector(f.tan, -6.4)
      .addScaledVector(f.right, 1.7 + sway)
      .add(new THREE.Vector3(0, 2.35, 0));
    desiredLook.copy(f.pos).addScaledVector(f.tan, 8).add(new THREE.Vector3(0, 1.3, 0));
  }

  camPos.lerp(desiredPos, damp(2.2, dt));
  camLook.lerp(desiredLook, damp(2.8, dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  renderer.render(scene, camera);
}

animate();

/* ------------------------------------------------------------------ */
/*  RESIZE                                                             */
/* ------------------------------------------------------------------ */
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updatePointScales();
});
