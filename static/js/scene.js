// Three.js 3D New Year 2027 Wonderland — Dolls, Surprises, Fireworks & Lanterns
(function () {
  const container = document.getElementById("canvas-container");

  // Scene, Camera, Renderer
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x060818, 0.018);

  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    300
  );
  camera.position.set(0, 7.5, 19);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // OrbitControls
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minDistance = 8;
  controls.maxDistance = 35;
  controls.target.set(0, 2, 0);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0x8899ff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff5d6, 1.1);
  dirLight.position.set(10, 18, 12);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  scene.add(dirLight);

  const partyLight1 = new THREE.PointLight(0xff4d8d, 1.5, 30);
  partyLight1.position.set(-7, 6, 5);
  scene.add(partyLight1);

  const partyLight2 = new THREE.PointLight(0x00f0ff, 1.5, 30);
  partyLight2.position.set(7, 6, 5);
  scene.add(partyLight2);

  // Starfield Sky
  const starGeo = new THREE.BufferGeometry();
  const starCount = 1200;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount * 3; i += 3) {
    starPos[i] = (Math.random() - 0.5) * 180;
    starPos[i + 1] = Math.random() * 80 + 5;
    starPos[i + 2] = (Math.random() - 0.5) * 180;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.35,
    transparent: true,
    opacity: 0.85,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // Circular Festive Stage
  const stageGroup = new THREE.Group();
  const stageGeo = new THREE.CylinderGeometry(11, 11.5, 0.8, 64);
  const stageMat = new THREE.MeshStandardMaterial({
    color: 0x161b3a,
    roughness: 0.35,
    metalness: 0.4,
  });
  const stage = new THREE.Mesh(stageGeo, stageMat);
  stage.position.y = -0.4;
  stage.receiveShadow = true;
  stageGroup.add(stage);

  // Glowing Gold Rim
  const rimGeo = new THREE.TorusGeometry(11.05, 0.14, 16, 100);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xffaa00,
    emissiveIntensity: 0.8,
    metalness: 0.8,
    roughness: 0.2,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.02;
  stageGroup.add(rim);
  scene.add(stageGroup);

  // 3D "2027" Glowing Centerpiece (Built from crisp 3D blocks so no external font is needed)
  const yearGroup = new THREE.Group();
  const digitMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xff9900,
    emissiveIntensity: 0.65,
    metalness: 0.7,
    roughness: 0.2,
  });

  // 5x7 pixel-art style 3D digits for "2027"
  const DIGITS = {
    "2": [
      [1, 1, 1, 1],
      [0, 0, 0, 1],
      [1, 1, 1, 1],
      [1, 0, 0, 0],
      [1, 1, 1, 1],
    ],
    "0": [
      [1, 1, 1, 1],
      [1, 0, 0, 1],
      [1, 0, 0, 1],
      [1, 0, 0, 1],
      [1, 1, 1, 1],
    ],
    "7": [
      [1, 1, 1, 1],
      [0, 0, 0, 1],
      [0, 0, 1, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
    ],
  };

  const yearStr = "2027";
  const cubeSize = 0.42;
  let offsetX = -((yearStr.length * 4 + (yearStr.length - 1)) * cubeSize) / 2;

  for (const ch of yearStr) {
    const grid = DIGITS[ch];
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c]) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(cubeSize * 0.92, cubeSize * 0.92, cubeSize * 0.92),
            digitMat
          );
          box.position.set(
            offsetX + c * cubeSize,
            (4 - r) * cubeSize + 3.6,
            -2.5
          );
          box.castShadow = true;
          yearGroup.add(box);
        }
      }
    }
    offsetX += 5 * cubeSize;
  }
  scene.add(yearGroup);

  // Helper to create cute eyes
  function addEyes(parent, y, z, spread = 0.22, color = 0x111111) {
    const eyeGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const eyeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.2 });
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * spread, y, z);
      parent.add(eye);
    });
  }

  // Interactive Dolls ("Putul") Collection
  const dolls = [];
  const clickableObjects = [];

  function registerDoll(group, name, basePos, phase, danceType) {
    group.position.copy(basePos);
    group.userData = {
      type: "doll",
      name,
      baseY: basePos.y,
      phase,
      danceType,
      jumpVel: 0,
      spinBoost: 0,
    };
    group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.userData.parentGroup = group;
      }
    });
    scene.add(group);
    dolls.push(group);
    clickableObjects.push(group);
  }

  // 1. Teddy Bear Doll
  (function createTeddy() {
    const g = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.7 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.65, 20, 20), fur);
    body.position.y = 0.65;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 20), fur);
    head.position.y = 1.55;
    g.add(head);

    [-0.38, 0.38].forEach((x) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), fur);
      ear.position.set(x, 1.98, 0);
      g.add(ear);
    });

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), snoutMat);
    snout.position.set(0, 1.48, 0.44);
    g.add(snout);

    addEyes(g, 1.65, 0.44, 0.18);

    // Red Bowtie
    const bow = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.16, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xff2a55 })
    );
    bow.position.set(0, 1.12, 0.45);
    g.add(bow);

    registerDoll(g, "Teddy Bear", new THREE.Vector3(-4.5, 0, 2.5), 0, "bounce");
  })();

  // 2. Snowman Doll
  (function createSnowman() {
    const g = new THREE.Group();
    const snow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 20, 20), snow);
    b1.position.y = 0.6;
    g.add(b1);

    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 20), snow);
    b2.position.y = 1.45;
    g.add(b2);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 20), snow);
    head.position.y = 2.1;
    g.add(head);

    addEyes(g, 2.16, 0.3, 0.12);

    // Carrot Nose
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.35, 12),
      new THREE.MeshStandardMaterial({ color: 0xff6600 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 2.08, 0.42);
    g.add(nose);

    // Top Hat
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x1a1a2e });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 20), hatMat);
    brim.position.y = 2.42;
    g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.38, 20), hatMat);
    top.position.y = 2.62;
    g.add(top);

    registerDoll(g, "Snowman", new THREE.Vector3(4.5, 0, 2.5), 1.2, "sway");
  })();

  // 3. Cute Robot Doll
  (function createRobot() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({
      color: 0x4cc9f0,
      metalness: 0.7,
      roughness: 0.25,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.7), metal);
    body.position.y = 0.7;
    g.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.65), metal);
    head.position.y = 1.6;
    g.add(head);

    // Glowing Visor
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.18, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x00ffaa, emissive: 0x00ffaa, emissiveIntensity: 0.9 })
    );
    visor.position.set(0, 1.62, 0.32);
    g.add(visor);

    // Antenna
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35), metal);
    ant.position.y = 2.1;
    g.add(ant);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 1 })
    );
    bulb.position.y = 2.3;
    g.add(bulb);

    registerDoll(g, "Robo-Putul", new THREE.Vector3(-2.2, 0, 4.8), 2.1, "spin");
  })();

  // 4. Penguin Doll
  (function createPenguin() {
    const g = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1b2f, roughness: 0.5 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 20), black);
    body.scale.set(1, 1.25, 0.95);
    body.position.y = 0.75;
    g.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 20), white);
    belly.scale.set(0.9, 1.1, 0.6);
    belly.position.set(0, 0.72, 0.25);
    g.add(belly);

    addEyes(g, 1.22, 0.45, 0.16, 0x000000);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.25, 12),
      new THREE.MeshStandardMaterial({ color: 0xff9f1c })
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.1, 0.58);
    g.add(beak);

    registerDoll(g, "Penguin", new THREE.Vector3(2.2, 0, 4.8), 3.0, "waddle");
  })();

  // 5. Nutcracker / Toy Soldier Doll
  (function createSoldier() {
    const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffcdb2, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.1, 20), red);
    body.position.y = 0.65;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 20), skin);
    head.position.y = 1.48;
    g.add(head);

    addEyes(g, 1.54, 0.32, 0.13);

    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.55, 20),
      new THREE.MeshStandardMaterial({ color: 0x1d3557 })
    );
    hat.position.y = 1.95;
    g.add(hat);

    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), gold);
    badge.position.set(0, 2.0, 0.34);
    g.add(badge);

    registerDoll(g, "Toy Soldier", new THREE.Vector3(-6.2, 0, -1.2), 4.0, "bounce");
  })();

  // 6. Festive Elf Doll
  (function createElf() {
    const g = new THREE.Group();
    const green = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.5 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffd6ba, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 20), green);
    body.position.y = 0.6;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 20), skin);
    head.position.y = 1.42;
    g.add(head);

    addEyes(g, 1.48, 0.32, 0.13);

    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.7, 20),
      new THREE.MeshStandardMaterial({ color: 0xff4d8d })
    );
    hat.position.y = 1.95;
    g.add(hat);

    registerDoll(g, "Party Elf", new THREE.Vector3(6.2, 0, -1.2), 5.1, "sway");
  })();

  // 7. Kawaii Floating Star Doll
  (function createStarDoll() {
    const g = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffea00,
      emissive: 0xffaa00,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), starMat);
    core.position.y = 1.6;
    g.add(core);
    addEyes(g, 1.65, 0.45, 0.16);
    registerDoll(g, "Starry Doll", new THREE.Vector3(0, 0.4, 6.2), 0.7, "spin");
  })();

  // Interactive Surprise Gift Boxes
  const gifts = [];
  const giftColors = [0xff4d8d, 0x00f0ff, 0x9b5de5, 0xf15bb5, 0x00bbf9];
  const giftPositions = [
    new THREE.Vector3(-3.5, 0, -3.5),
    new THREE.Vector3(3.5, 0, -3.5),
    new THREE.Vector3(0, 0, 2.2),
    new THREE.Vector3(-6.8, 0, 3.2),
    new THREE.Vector3(6.8, 0, 3.2),
  ];

  giftPositions.forEach((pos, idx) => {
    const g = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color: giftColors[idx % giftColors.length],
      roughness: 0.35,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      metalness: 0.6,
      roughness: 0.25,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), boxMat);
    base.position.y = 0.45;
    base.castShadow = true;
    g.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 1.2), ribbonMat);
    lid.position.y = 1.0;
    lid.castShadow = true;
    g.add(lid);

    g.position.copy(pos);
    g.userData = { type: "gift", lid, opened: false };
    g.traverse((c) => {
      if (c.isMesh) c.userData.parentGroup = g;
    });
    scene.add(g);
    gifts.push(g);
    clickableObjects.push(g);
  });

  // Falling Snow / Golden Confetti
  const snowCount = 500;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount * 3; i += 3) {
    snowPos[i] = (Math.random() - 0.5) * 35;
    snowPos[i + 1] = Math.random() * 22;
    snowPos[i + 2] = (Math.random() - 0.5) * 35;
  }
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xfff3b0,
    size: 0.18,
    transparent: true,
    opacity: 0.85,
  });
  const snowSystem = new THREE.Points(snowGeo, snowMat);
  scene.add(snowSystem);

  // Fireworks Particle System
  const fireworks = [];
  function launchFirework(x, y, z) {
    if (window.soundFX) window.soundFX.playFirework();
    const count = 80;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    const color = new THREE.Color().setHSL(Math.random(), 1, 0.6);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const speed = 0.08 + Math.random() * 0.14;
      velocities.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed
        )
      );
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: 0.28,
      transparent: true,
      opacity: 1,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    fireworks.push({ points, velocities, life: 1.0 });
  }

  // Sky Lanterns
  const lanterns = [];
  function spawnLanterns(num = 6) {
    for (let i = 0; i < num; i++) {
      const l = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.2, 0.55, 12),
        new THREE.MeshStandardMaterial({
          color: 0xff9e00,
          emissive: 0xff6d00,
          emissiveIntensity: 0.9,
        })
      );
      l.position.set(
        (Math.random() - 0.5) * 18,
        0.5 + Math.random() * 2,
        (Math.random() - 0.5) * 18
      );
      scene.add(l);
      lanterns.push({ mesh: l, speed: 0.02 + Math.random() * 0.02 });
    }
  }

  // Surprise Modal Trigger
  const surpriseModalEl = document.getElementById("surpriseModal");
  const surpriseModal = new bootstrap.Modal(surpriseModalEl);

  async function triggerSurprise(originPos) {
    if (window.soundFX) window.soundFX.playSurprise();
    launchFirework(originPos.x, originPos.y + 3, originPos.z);

    let data = {
      emoji: "🎁",
      title: "Happy New Year 2027!",
      message: "May your 2027 be filled with magic, laughter, and unforgettable moments!",
    };
    try {
      const res = await fetch("/api/surprise");
      if (res.ok) data = await res.json();
    } catch (_) {}

    document.getElementById("surprise-emoji").textContent = data.emoji;
    document.getElementById("surprise-title").textContent = data.title;
    document.getElementById("surprise-message").textContent = data.message;
    surpriseModal.show();
  }

  // Raycaster for Clicking Dolls & Gift Boxes
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".pointer-events-auto") || e.target.closest(".modal")) return;
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(clickableObjects, true);
    if (hits.length > 0) {
      const group = hits[0].object.userData.parentGroup;
      if (!group) return;

      const hint = document.getElementById("hint-badge");
      if (hint) hint.style.opacity = "0";

      if (group.userData.type === "doll") {
        group.userData.jumpVel = 0.22;
        group.userData.spinBoost = 0.25;
        if (window.soundFX) window.soundFX.playChime(440 + Math.random() * 300);
      } else if (group.userData.type === "gift") {
        group.userData.opened = true;
        triggerSurprise(group.position);
      }
    }
  });

  // UI Controls
  let danceParty = false;

  document.getElementById("btn-fireworks").addEventListener("click", () => {
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        launchFirework(
          (Math.random() - 0.5) * 14,
          6 + Math.random() * 6,
          (Math.random() - 0.5) * 10
        );
      }, i * 220);
    }
  });

  const btnDance = document.getElementById("btn-dance");
  btnDance.addEventListener("click", () => {
    danceParty = !danceParty;
    btnDance.classList.toggle("active", danceParty);
    if (danceParty && window.soundFX) window.soundFX.playSurprise();
  });

  document.getElementById("btn-surprise").addEventListener("click", () => {
    triggerSurprise(new THREE.Vector3(0, 2, 0));
  });

  document.getElementById("btn-lanterns").addEventListener("click", () => {
    spawnLanterns(8);
    if (window.soundFX) window.soundFX.playChime(660);
  });

  const btnSound = document.getElementById("btn-sound");
  btnSound.addEventListener("click", () => {
    const on = window.soundFX.toggle();
    btnSound.innerHTML = on
      ? '<i class="bi bi-volume-up-fill me-1"></i> Sound On'
      : '<i class="bi bi-volume-mute-fill me-1"></i> Sound Off';
  });

  // Personalize Modal Logic
  document.getElementById("btn-apply-names").addEventListener("click", () => {
    const toVal = document.getElementById("input-to").value.trim() || "Friend";
    const fromVal = document.getElementById("input-from").value.trim() || "Someone Special";
    document.getElementById("recipient-name").textContent = toVal;
    document.getElementById("sender-name").textContent = fromVal;

    const url = new URL(window.location.href);
    url.searchParams.set("to", toVal);
    url.searchParams.set("from", fromVal);
    document.getElementById("share-url").value = url.toString();
    document.getElementById("share-link-box").classList.remove("d-none");
  });

  document.getElementById("btn-copy-link").addEventListener("click", () => {
    const input = document.getElementById("share-url");
    input.select();
    navigator.clipboard?.writeText(input.value);
  });

  // Animation Loop
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const speedMult = danceParty ? 2.6 : 1.0;

    // Animate Dolls
    dolls.forEach((d) => {
      const ud = d.userData;
      if (ud.jumpVel > 0 || d.position.y > ud.baseY) {
        d.position.y += ud.jumpVel;
        ud.jumpVel -= 0.012;
        if (d.position.y <= ud.baseY) {
          d.position.y = ud.baseY;
          ud.jumpVel = 0;
        }
      } else {
        d.position.y = ud.baseY + Math.abs(Math.sin(t * 2.5 * speedMult + ud.phase)) * 0.25;
      }

      if (ud.danceType === "spin" || ud.spinBoost > 0.01) {
        d.rotation.y += 0.02 * speedMult + ud.spinBoost;
        ud.spinBoost *= 0.94;
      } else if (ud.danceType === "sway" || ud.danceType === "waddle") {
        d.rotation.z = Math.sin(t * 3 * speedMult + ud.phase) * 0.14;
      }
    });

    // Animate Gift Lids when opened
    gifts.forEach((g) => {
      if (g.userData.opened && g.userData.lid.position.y < 1.65) {
        g.userData.lid.position.y += 0.04;
        g.userData.lid.rotation.z += 0.05;
      }
    });

    // Gentle float on 2027
    yearGroup.position.y = Math.sin(t * 1.5) * 0.15;

    // Party Lights
    if (danceParty) {
      partyLight1.color.setHSL((t * 0.3) % 1, 1, 0.55);
      partyLight2.color.setHSL(((t * 0.3) + 0.5) % 1, 1, 0.55);
      if (Math.random() < 0.03) {
        launchFirework((Math.random() - 0.5) * 14, 7 + Math.random() * 5, (Math.random() - 0.5) * 10);
      }
    }

    // Snowfall
    const sPos = snowSystem.geometry.attributes.position.array;
    for (let i = 1; i < sPos.length; i += 3) {
      sPos[i] -= 0.03;
      if (sPos[i] < 0) sPos[i] = 22;
    }
    snowSystem.geometry.attributes.position.needsUpdate = true;

    // Fireworks
    for (let i = fireworks.length - 1; i >= 0; i--) {
      const fw = fireworks[i];
      const pos = fw.points.geometry.attributes.position.array;
      for (let j = 0; j < fw.velocities.length; j++) {
        pos[j * 3] += fw.velocities[j].x;
        pos[j * 3 + 1] += fw.velocities[j].y;
        pos[j * 3 + 2] += fw.velocities[j].z;
        fw.velocities[j].y -= 0.0025; // gravity
      }
      fw.points.geometry.attributes.position.needsUpdate = true;
      fw.life -= 0.015;
      fw.points.material.opacity = Math.max(0, fw.life);
      if (fw.life <= 0) {
        scene.remove(fw.points);
        fireworks.splice(i, 1);
      }
    }

    // Sky Lanterns
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i];
      l.mesh.position.y += l.speed;
      l.mesh.position.x += Math.sin(t + i) * 0.008;
      if (l.mesh.position.y > 28) {
        scene.remove(l.mesh);
        lanterns.splice(i, 1);
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animate();

  // Resize Handler
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Launch an initial welcome firework
  setTimeout(() => launchFirework(0, 7.5, -2), 600);
})();
