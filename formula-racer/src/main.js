import * as THREE from "../vendor/three/three.module.min.js";
import { createTrack } from "./track.js";
import { createRace, DEFAULT_SETUP, formatTime } from "./race.js";
import { placeCar } from "./car.js";

const $ = (selector) => document.querySelector(selector);
const canvas = $("#world");
const miniMapCanvas = $("#minimap");
const miniMapContext = miniMapCanvas.getContext("2d");
const STORAGE_KEYS = {
  setup: "asamh.formula-racer.setup.v1",
  driver: "asamh.formula-racer.driver.v1"
};
const controls = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  ers: false,
  drs: false
};
const setup = { ...DEFAULT_SETUP, ...readStoredSetup() };
const scene = new THREE.Scene();
scene.background = new THREE.Color("#080d13");
scene.fog = new THREE.FogExp2("#0a1119", .0008);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: window.devicePixelRatio < 1.8,
  powerPreference: "high-performance",
  alpha: false
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.52;
renderer.shadowMap.enabled = window.innerWidth > 760;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, .1, 1800);
const cameraTarget = new THREE.Vector3();
const menuTarget = new THREE.Vector3(0, 0, 0);
let game;
let race;
let currentSeed = readChallengeSeed();
let cameraMode = 0;
let countdownToken = 0;
let countdownTimer;
let toastTimer;
let minimapTick = 0;
let audioEngine;
let resultSaved = false;
let lastFrameTime = performance.now();

function addLighting() {
  const hemi = new THREE.HemisphereLight(0xa6c5d6, 0x10151c, 2.3);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb9d7ed, 2.4);
  moon.position.set(-110, 150, 70);
  moon.castShadow = true;
  moon.shadow.mapSize.set(window.innerWidth < 760 ? 1024 : 1536, window.innerWidth < 760 ? 1024 : 1536);
  moon.shadow.camera.left = -300;
  moon.shadow.camera.right = 300;
  moon.shadow.camera.top = 260;
  moon.shadow.camera.bottom = -260;
  moon.shadow.camera.near = 10;
  moon.shadow.camera.far = 420;
  moon.shadow.bias = -.00024;
  scene.add(moon);
  scene.add(new THREE.AmbientLight(0x7892a7, .72));
}

function addSky() {
  const positions = [];
  let state = 930157;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 430; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 400 + random() * 450;
    positions.push(Math.cos(angle) * radius, 105 + random() * 260, Math.sin(angle) * radius);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const stars = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: "#bfd7e2", size: 1.2, sizeAttenuation: true, transparent: true, opacity: .68 })
  );
  scene.add(stars);
}

function readStoredSetup() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEYS.setup) ?? "{}");
    return {
      frontWing: clamp(Number(value.frontWing) || DEFAULT_SETUP.frontWing, 1, 10),
      rearWing: clamp(Number(value.rearWing) || DEFAULT_SETUP.rearWing, 1, 10),
      brakeBias: clamp(Number(value.brakeBias) || DEFAULT_SETUP.brakeBias, 50, 70),
      tractionControl: value.tractionControl !== false,
      abs: value.abs !== false
    };
  } catch (error) {
    console.warn("Could not read the saved car setup:", error);
    return {};
  }
}

function saveSetup() {
  Object.assign(setup, {
    frontWing: Number($("#front-wing").value),
    rearWing: Number($("#rear-wing").value),
    brakeBias: Number($("#brake-bias").value),
    tractionControl: $("#traction-toggle").getAttribute("aria-checked") === "true",
    abs: $("#abs-toggle").getAttribute("aria-checked") === "true"
  });
  try {
    localStorage.setItem(STORAGE_KEYS.setup, JSON.stringify(setup));
  } catch (error) {
    console.error("Could not save the car setup:", error);
    showToast("SETUP COULD NOT BE SAVED IN THIS BROWSER");
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function seedFromString(value) {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function readChallengeSeed() {
  const challenge = new URLSearchParams(location.search).get("challenge");
  if (!challenge) return randomSeed();
  const parsed = Number(challenge);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed >>> 0 : seedFromString(challenge);
}

function randomSeed() {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

function challengeCode(seed) {
  return `AS-${seed.toString(36).toUpperCase().padStart(6, "0").slice(-6)}`;
}

function setModal(id, open) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.toggle("is-hidden", !open);
  if (open) modal.querySelector("button, input")?.focus({ preventScroll: true });
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

function renderLeaderboard() {
  const list = $("#leaderboard-list");
  list.replaceChildren();
  const client = window.asamhSupabase;
  if (!client) {
    const empty = document.createElement("li");
    empty.className = "leaderboard-empty";
    empty.textContent = "LEADERBOARD UNAVAILABLE — CONNECT TO THE INTERNET.";
    list.append(empty);
    return;
  }
  list.setAttribute("aria-busy", "true");
  client
    .from("formula_racer_records")
    .select("driver_name, time_ms")
    .order("time_ms", { ascending: true })
    .limit(10)
    .then(({ data, error }) => {
      list.removeAttribute("aria-busy");
      list.replaceChildren();
      if (error) {
        console.error("Could not load the worldwide Formula Racer leaderboard:", error);
        const row = document.createElement("li");
        row.className = "leaderboard-empty";
        row.textContent = "COULD NOT LOAD WORLDWIDE TIMES — TRY AGAIN.";
        list.append(row);
        return;
      }
      if (!data?.length) {
        const row = document.createElement("li");
        row.className = "leaderboard-empty";
        row.textContent = "NO WORLDWIDE TIMES YET — FINISH A RACE TO SET ONE.";
        list.append(row);
        return;
      }
      appendLeaderboardRows(list, data);
    })
    .catch((error) => {
      list.removeAttribute("aria-busy");
      console.error("Could not load the worldwide Formula Racer leaderboard:", error);
      const row = document.createElement("li");
      row.className = "leaderboard-empty";
      row.textContent = "COULD NOT LOAD WORLDWIDE TIMES — TRY AGAIN.";
      list.replaceChildren(row);
    });
}

function appendLeaderboardRows(list, records) {
  records.forEach((record, index) => {
    const row = document.createElement("li");
    const position = document.createElement("span");
    const name = document.createElement("strong");
    const time = document.createElement("time");
    position.textContent = String(index + 1).padStart(2, "0");
    name.textContent = record.driver_name;
    time.textContent = formatTime(record.time_ms / 1000);
    row.append(position, name, time);
    list.append(row);
  });
}

async function saveRaceResult() {
  if (!race?.finished || resultSaved) return;
  const name = ($("#driver-name").value.trim() || "YOU").slice(0, 16);
  $("#driver-name").value = name;
  try {
    localStorage.setItem(STORAGE_KEYS.driver, name);
    const client = window.asamhSupabase;
    if (!client) throw new Error("Supabase authentication is unavailable.");
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) {
      showToast("SIGN IN TO SUBMIT A WORLDWIDE TIME");
      $("#finish-note").textContent = "SIGN IN IS REQUIRED TO SAVE A WORLDWIDE TIME";
      return;
    }
    const { data, error } = await client.rpc("submit_formula_racer_result", {
      p_time_ms: Math.round(race.finishTime * 1000),
      p_driver_name: name
    });
    if (error) throw error;
    resultSaved = true;
    const improved = data?.[0]?.updated === true;
    $("#finish-note").textContent = improved
      ? "NEW PERSONAL BEST — ADDED TO THE WORLDWIDE BOARD"
      : "PERSONAL BEST UNCHANGED — WORLDWIDE BOARD NOT UPDATED";
    $("#save-result span").textContent = improved ? "TIME SUBMITTED" : "PERSONAL BEST KEPT";
    if (improved) showToast("NEW WORLDWIDE PERSONAL BEST");
    else showToast("NO FASTER THAN YOUR BEST — BOARD UNCHANGED");
    await renderLeaderboard();
  } catch (error) {
    console.error("Could not save this race result:", error);
    showToast("TIME COULD NOT BE SUBMITTED — CHECK YOUR CONNECTION");
    $("#finish-note").textContent = "TIME COULD NOT BE SUBMITTED — TRY AGAIN";
  }
}

function restoreDriverName() {
  try {
    $("#driver-name").value = localStorage.getItem(STORAGE_KEYS.driver) || "YOU";
  } catch (error) {
    console.warn("Could not read the saved driver name:", error);
  }
}

function removeCarObjects(currentRace) {
  if (!currentRace) return;
  for (const driver of currentRace.roster) {
    scene.remove(driver.car);
    driver.car.traverse((object) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose();
      }
    });
  }
}

function createNewRace(seed) {
  removeCarObjects(race);
  currentSeed = seed >>> 0;
  race = createRace(THREE, scene, game.track, currentSeed);
  race.setup = { ...setup };
  for (const driver of race.roster) placeCar(driver.car, game.track, driver.distance, driver.lateral);
  resultSaved = false;
  $("#save-result span").textContent = "SAVE RESULT";
  $("#finish-note").textContent = "SUBMIT YOUR TIME TO THE WORLDWIDE BOARD";
}

function startQuickRace(seed = randomSeed()) {
  countdownToken += 1;
  clearTimeout(countdownTimer);
  setModal("setup-modal", false);
  setModal("friends-modal", false);
  setModal("leaderboard-modal", false);
  setModal("pause-modal", false);
  setModal("finish-modal", false);
  resetControls();
  createNewRace(seed);
  $("#menu-screen").classList.remove("is-visible");
  $("#race-hud").classList.remove("is-hidden");
  $("#world").classList.add("is-racing");
  document.querySelector(".world-tint").style.opacity = ".14";
  startCountdown();
}

async function startCountdown() {
  const overlay = $("#race-countdown");
  const lights = $("#start-lights");
  const number = $("#countdown-number");
  const token = ++countdownToken;
  overlay.classList.remove("is-hidden");
  lights.classList.remove("is-green");
  lights.querySelectorAll("i").forEach((light) => light.classList.remove("is-lit"));
  $("#race-message").textContent = "LIGHTS OUT SOON";
  for (let count = 3; count > 0; count -= 1) {
    if (token !== countdownToken) return;
    number.textContent = String(count);
    for (let index = 0; index < 5; index += 1) {
      if (token !== countdownToken) return;
      lights.querySelectorAll("i")[index].classList.add("is-lit");
      await delay(110);
    }
    await delay(430);
  }
  if (token !== countdownToken) return;
  number.textContent = "GO";
  lights.classList.add("is-green");
  $("#race-message").textContent = "RACE ON";
  race.started = true;
  await delay(580);
  if (token === countdownToken) overlay.classList.add("is-hidden");
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    countdownTimer = setTimeout(resolve, milliseconds);
  });
}

function pauseRace() {
  if (!race || race.finished || !race.started) return;
  race.started = false;
  setModal("pause-modal", true);
}

function resumeRace() {
  setModal("pause-modal", false);
  if (race && !race.finished) race.started = true;
}

function returnToMenu() {
  countdownToken += 1;
  clearTimeout(countdownTimer);
  resetControls();
  setModal("pause-modal", false);
  setModal("finish-modal", false);
  $("#race-hud").classList.add("is-hidden");
  $("#race-countdown").classList.add("is-hidden");
  $("#menu-screen").classList.add("is-visible");
  document.querySelector(".world-tint").style.opacity = "";
  if (race) race.started = false;
}

function resetControls() {
  for (const key of Object.keys(controls)) controls[key] = false;
  for (const key of ["keyThrottle", "keyBrake", "keyLeft", "keyRight", "keyErs"]) controls[key] = false;
  document.querySelectorAll(".touch-controls button").forEach((button) => button.classList.remove("is-pressed"));
  $("#ers-button").classList.remove("is-active");
  $("#drs-toggle").classList.remove("is-active", "is-armed");
  $("#drs-toggle").setAttribute("aria-pressed", "false");
}

function cycleCamera() {
  cameraMode = (cameraMode + 1) % 3;
  const label = ["CHASE CAM", "COCKPIT CAM", "TRACKSIDE CAM"][cameraMode];
  showToast(label);
}

function inputSnapshot() {
  return {
    throttle: controls.throttle || controls.keyThrottle,
    brake: controls.brake || controls.keyBrake,
    steer: (controls.right || controls.keyRight ? 1 : 0) - (controls.left || controls.keyLeft ? 1 : 0),
    ers: controls.ers || controls.keyErs,
    drs: controls.drs
  };
}

function updateCamera(delta) {
  if (!race || $("#race-hud").classList.contains("is-hidden")) {
    const time = performance.now() * .000035;
    const desired = new THREE.Vector3(Math.cos(time) * 235, 82, Math.sin(time) * 220);
    camera.position.lerp(desired, 1 - Math.exp(-delta * .45));
    cameraTarget.lerp(menuTarget, 1 - Math.exp(-delta * 1.3));
    camera.lookAt(cameraTarget);
    return;
  }

  const player = race.player;
  const tangent = game.track.tangentAt(player.distance);
  const normal = game.track.normalAt(player.distance);
  let desiredPosition;
  let desiredTarget;
  if (cameraMode === 1) {
    const eye = player.car.localToWorld(new THREE.Vector3(0, 1.26, .18));
    desiredPosition = eye;
    desiredTarget = eye.clone().addScaledVector(tangent, 38).add(new THREE.Vector3(0, .6, 0));
  } else if (cameraMode === 2) {
    const point = game.track.pointAt(player.distance + 18);
    desiredPosition = point.addScaledVector(normal, 18).add(new THREE.Vector3(0, 7.5, 0));
    desiredTarget = player.car.position.clone().add(new THREE.Vector3(0, 1.2, 0));
  } else {
    desiredPosition = player.car.position.clone()
      .addScaledVector(tangent, -16)
      .addScaledVector(normal, player.lateral * .08)
      .add(new THREE.Vector3(0, 11.2 + player.speed * .025, 0));
    desiredTarget = player.car.position.clone()
      .addScaledVector(tangent, 22 + player.speed * .12)
      .add(new THREE.Vector3(0, 1.1, 0));
  }
  const smoothing = 1 - Math.exp(-delta * (cameraMode === 1 ? 8 : 3.8));
  camera.position.lerp(desiredPosition, smoothing);
  cameraTarget.lerp(desiredTarget, smoothing);
  camera.fov += ((cameraMode === 1 ? 72 : 54 + player.speed * .34) - camera.fov) * smoothing;
  camera.updateProjectionMatrix();
  camera.lookAt(cameraTarget);
}

function updateHud(delta) {
  if (!race || $("#race-hud").classList.contains("is-hidden")) return;
  const player = race.player;
  $("#player-position").textContent = String(race.getPosition()).padStart(2, "0");
  $("#current-lap").textContent = String(race.raceLap ?? 1).padStart(2, "0");
  $("#race-time").textContent = formatTime(race.elapsed);
  $("#speed-value").textContent = String(race.speedKmh ?? 0).padStart(3, "0");
  $("#gear-value").textContent = race.playerGear ?? "N";
  $("#rpm-value").textContent = String(race.playerRpm ?? 0).padStart(4, "0");
  $("#rpm-meter").style.width = `${clamp((race.playerRpm ?? 0) / 9800 * 100, 0, 100)}%`;
  $("#ers-meter").style.width = `${race.ers}%`;
  $("#ers-caption").textContent = `${Math.round(race.ers)}%${race.ersActive ? " / DEPLOY" : ""}`;
  $("#tire-meter").style.width = `${player.tire}%`;
  $("#damage-value").textContent = String(Math.round(player.damage));
  $("#ers-button").classList.toggle("is-active", Boolean(race.ersActive));
  $("#drs-status").textContent = race.drs ? "ACTIVE" : race.onDrs ? "READY" : "STANDBY";
  $("#drs-toggle").classList.toggle("is-active", Boolean(race.drs));
  $("#drs-toggle").classList.toggle("is-armed", Boolean(controls.drs && race.onDrs));
  $("#drs-toggle").setAttribute("aria-pressed", String(Boolean(controls.drs)));

  if (race.collisionFlash > 0) $("#race-message").textContent = "CONTACT — CHECK YOUR LINE";
  else if (Math.abs(player.lateral) > game.track.halfWidth - 1.35) $("#race-message").textContent = "OFF TRACK — GRIP REDUCED";
  else if (race.ersActive) $("#race-message").textContent = "ERS DEPLOYED";
  else if (race.drs) $("#race-message").textContent = "DRS OPEN";
  else $("#race-message").textContent = `LAP ${String(race.raceLap ?? 1).padStart(2, "0")} / HOLD THE LINE`;

  minimapTick += delta;
  if (minimapTick > .055) {
    game.track.drawMinimap(miniMapContext, player, race.roster.filter((driver) => !driver.isPlayer));
    minimapTick = 0;
  }
  if (race.finished && !$("#finish-modal").classList.contains("is-hidden")) return;
  if (race.finished) showFinish();
}

function showFinish() {
  countdownToken += 1;
  $("#race-countdown").classList.add("is-hidden");
  $("#finish-position").textContent = `P${race.getPosition()}`;
  $("#finish-time").textContent = formatTime(race.finishTime);
  restoreDriverName();
  setModal("finish-modal", true);
}

function updateMenuLabel() {
  const challenge = new URLSearchParams(location.search).get("challenge");
  if (challenge) {
    $("#session-label").textContent = `FRIEND CHALLENGE / ${challengeCode(currentSeed)}`;
    $("#challenge-code").textContent = challengeCode(currentSeed);
    showToast(`CHALLENGE ${challengeCode(currentSeed)} LOADED`);
  } else {
    $("#challenge-code").textContent = challengeCode(currentSeed);
  }
}

function initializeSetupInputs() {
  $("#front-wing").value = setup.frontWing;
  $("#rear-wing").value = setup.rearWing;
  $("#brake-bias").value = setup.brakeBias;
  $("#front-wing-value").textContent = String(setup.frontWing);
  $("#rear-wing-value").textContent = String(setup.rearWing);
  $("#brake-bias-value").textContent = `${setup.brakeBias}%`;
  setToggle($("#traction-toggle"), setup.tractionControl);
  setToggle($("#abs-toggle"), setup.abs);
}

function setToggle(button, enabled) {
  button.classList.toggle("is-on", enabled);
  button.setAttribute("aria-checked", String(enabled));
}

function setupEvents() {
  $("#quick-race").addEventListener("click", () => startQuickRace(randomSeed()));
  $("#open-setup").addEventListener("click", () => setModal("setup-modal", true));
  $("#open-friends").addEventListener("click", () => {
    $("#challenge-code").textContent = challengeCode(currentSeed);
    setModal("friends-modal", true);
  });
  $("#open-leaderboard").addEventListener("click", () => {
    void renderLeaderboard();
    setModal("leaderboard-modal", true);
  });

  for (const input of ["front-wing", "rear-wing", "brake-bias"]) {
    $(`#${input}`).addEventListener("input", (event) => {
      const value = event.currentTarget.value;
      $(`#${input}-value`).textContent = input === "brake-bias" ? `${value}%` : value;
    });
  }
  $("#traction-toggle").addEventListener("click", (event) => setToggle(event.currentTarget, event.currentTarget.getAttribute("aria-checked") !== "true"));
  $("#abs-toggle").addEventListener("click", (event) => setToggle(event.currentTarget, event.currentTarget.getAttribute("aria-checked") !== "true"));
  $("#save-setup").addEventListener("click", () => {
    saveSetup();
    startQuickRace(randomSeed());
  });
  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => setModal(button.dataset.close, false));
  });
  document.querySelectorAll(".modal-layer").forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal && modal.id !== "finish-modal" && modal.id !== "pause-modal") setModal(modal.id, false);
    });
  });
  $("#copy-challenge").addEventListener("click", async () => {
    const url = new URL(location.href);
    url.searchParams.set("challenge", String(currentSeed));
    const copied = await copyText(url.href);
    showToast(copied ? "CHALLENGE LINK COPIED" : "COULD NOT COPY LINK — CHECK BROWSER PERMISSIONS");
  });
  $("#camera-toggle").addEventListener("click", cycleCamera);
  $("#pause-race").addEventListener("click", pauseRace);
  $("#resume-race").addEventListener("click", resumeRace);
  $("#restart-race").addEventListener("click", () => startQuickRace(currentSeed));
  $("#back-to-menu").addEventListener("click", returnToMenu);
  $("#race-again").addEventListener("click", () => startQuickRace(currentSeed));
  $("#finish-to-menu").addEventListener("click", returnToMenu);
  $("#save-result").addEventListener("click", saveRaceResult);
  $("#drs-toggle").addEventListener("click", toggleDrs);
  $("#ers-button").addEventListener("pointerdown", (event) => {
    event.preventDefault();
    controls.ers = true;
    $("#ers-button").setPointerCapture?.(event.pointerId);
  });
  for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
    $("#ers-button").addEventListener(eventName, () => { controls.ers = false; });
  }
  $("#sound-toggle").addEventListener("click", () => {
    audioEngine ??= new EngineAudio();
    const enabled = audioEngine.toggle();
    $("#sound-toggle").setAttribute("aria-label", enabled ? "Mute engine sound" : "Enable engine sound");
    showToast(enabled ? "ENGINE SOUND ON" : "ENGINE SOUND OFF");
  });
  document.querySelectorAll("[data-control]").forEach((button) => {
    const key = button.dataset.control;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (key === "drs") return toggleDrs();
      controls[key] = true;
      button.classList.add("is-pressed");
      button.setPointerCapture?.(event.pointerId);
    });
    for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(eventName, () => {
        controls[key] = false;
        button.classList.remove("is-pressed");
      });
    }
  });
}

function toggleDrs() {
  controls.drs = !controls.drs;
  $("#drs-toggle").classList.toggle("is-armed", controls.drs);
  $("#drs-toggle").setAttribute("aria-pressed", String(controls.drs));
  if (race?.onDrs === false && controls.drs) showToast("DRS AVAILABLE IN THE MARKED STRAIGHTS");
}

async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (error) {
    console.warn("Clipboard API was unavailable; trying a selection fallback:", error);
  }
  const field = document.createElement("textarea");
  field.value = value;
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  try {
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  } catch (error) {
    field.remove();
    console.error("Could not copy the challenge link:", error);
    return false;
  }
}

function setupKeyboard() {
  document.addEventListener("keydown", (event) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "w" || key === "arrowup") controls.keyThrottle = true;
    if (key === "s" || key === "arrowdown" || key === " ") controls.keyBrake = true;
    if (key === "a" || key === "arrowleft") controls.keyLeft = true;
    if (key === "d" || key === "arrowright") controls.keyRight = true;
    if (key === "e" && !event.repeat) toggleDrs();
    if (key === "shift") controls.keyErs = true;
    if (key === "v" && !event.repeat && !$("#race-hud").classList.contains("is-hidden")) cycleCamera();
    if (key === "escape") {
      if (!$("#finish-modal").classList.contains("is-hidden")) return;
      if (!$("#pause-modal").classList.contains("is-hidden")) resumeRace();
      else pauseRace();
    }
  });
  document.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "w" || key === "arrowup") controls.keyThrottle = false;
    if (key === "s" || key === "arrowdown" || key === " ") controls.keyBrake = false;
    if (key === "a" || key === "arrowleft") controls.keyLeft = false;
    if (key === "d" || key === "arrowright") controls.keyRight = false;
    if (key === "shift") controls.keyErs = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseRace();
  });
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const delta = Math.min((now - lastFrameTime) / 1000, .05);
  lastFrameTime = now;
  if (race?.started && !race.finished) race.update(delta, inputSnapshot(), setup);
  updateCamera(delta);
  updateHud(delta);
  audioEngine?.update(race?.speedKmh ?? 0, Boolean(race?.started && !race?.finished));
  renderer.render(scene, camera);
}

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 760 ? 1.3 : 1.65));
  renderer.shadowMap.enabled = width > 760;
  renderer.setSize(width, height);
}

class EngineAudio {
  constructor() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) {
      this.context = null;
      return;
    }
    this.context = new Context();
    this.oscillator = this.context.createOscillator();
    this.filter = this.context.createBiquadFilter();
    this.gain = this.context.createGain();
    this.oscillator.type = "sawtooth";
    this.oscillator.frequency.value = 70;
    this.filter.type = "lowpass";
    this.filter.frequency.value = 360;
    this.gain.gain.value = 0;
    this.oscillator.connect(this.filter).connect(this.gain).connect(this.context.destination);
    this.oscillator.start();
    this.enabled = false;
  }
  toggle() {
    if (!this.context) {
      showToast("AUDIO IS NOT AVAILABLE IN THIS BROWSER");
      return false;
    }
    this.enabled = !this.enabled;
    if (this.context.state === "suspended") this.context.resume();
    return this.enabled;
  }
  update(speed, racing) {
    if (!this.context) return;
    const rpmTone = 55 + Math.min(290, speed * 1.7);
    this.oscillator.frequency.setTargetAtTime(rpmTone, this.context.currentTime, .07);
    const volume = this.enabled && racing ? .018 + Math.min(speed / 4200, .018) : 0;
    this.gain.gain.setTargetAtTime(volume, this.context.currentTime, .08);
  }
}

function initialize() {
  addLighting();
  addSky();
  game = { track: createTrack(THREE, scene) };
  race = createRace(THREE, scene, game.track, currentSeed);
  race.setup = { ...setup };
  for (const driver of race.roster) placeCar(driver.car, game.track, driver.distance, driver.lateral);
  camera.position.set(235, 82, 220);
  camera.lookAt(menuTarget);
  initializeSetupInputs();
  restoreDriverName();
  updateMenuLabel();
  setupEvents();
  setupKeyboard();
  window.addEventListener("resize", onResize, { passive: true });
  animate();
}

initialize();
