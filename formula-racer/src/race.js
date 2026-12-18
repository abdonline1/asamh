import { createCar, placeCar, rollWheels } from "./car.js";

const DRIVERS = [
  { name: "KAI MORI", color: "#47d7e8" },
  { name: "MILA VOSS", color: "#e8ac55" },
  { name: "ELI NAVARRO", color: "#ce6eff" },
  { name: "YOU", color: "#d7ff54" },
  { name: "NOAH KIM", color: "#f45d71" },
  { name: "ZARA HOLT", color: "#e4e6ec" },
  { name: "LEO BELL", color: "#ff7d43" },
  { name: "IVY REED", color: "#58a6ff" }
];

export const DEFAULT_SETUP = {
  frontWing: 5,
  rearWing: 6,
  brakeBias: 58,
  tractionControl: true,
  abs: true
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createRace(THREE, scene, track, seed = 894217) {
  const random = createRandom(seed);
  const roster = DRIVERS.map((driver, index) => {
    const isPlayer = index === 3;
    const car = createCar(THREE, { ...driver, number: index + 1, player: isPlayer });
    scene.add(car);
    const gridDistance = -Math.floor(index / 2) * 10;
    return {
      ...driver,
      car,
      isPlayer,
      distance: gridDistance,
      lateral: (index % 2 ? 1 : -1) * (1.45 + Math.floor(index / 2) * 1.15),
      speed: 0,
      targetSpeed: 23.2 + random() * 5.2,
      pace: random() * Math.PI * 2,
      tire: 100,
      damage: 100,
      collisionCooldown: 0,
      finished: false
    };
  });
  const player = roster.find((driver) => driver.isPlayer);
  return {
    roster,
    player,
    elapsed: 0,
    started: false,
    finished: false,
    finishTime: 0,
    setup: { ...DEFAULT_SETUP },
    ers: 100,
    drs: false,
    collisionFlash: 0,
    getPosition() {
      const sorted = [...roster].sort((a, b) => b.distance - a.distance);
      return sorted.indexOf(player) + 1;
    },
    update(dt, input, setup) {
      if (!this.started || this.finished) return;
      dt = Math.min(dt, .05);
      this.elapsed += dt;
      this.collisionFlash = Math.max(0, this.collisionFlash - dt);

      const frontWing = Number(setup.frontWing);
      const rearWing = Number(setup.rearWing);
      const wingSum = frontWing + rearWing;
      const grip = (.86 + wingSum * .018) * (.68 + player.tire * .0032) * (player.damage * .003 + .7);
      const topSpeed = 34.2 - wingSum * .16 - (100 - player.damage) * .075;
      const onDrs = track.isDrsZone(player.distance) && player.speed > 12;
      this.drs = Boolean(input.drs && onDrs);
      const ersActive = Boolean(input.ers && this.ers > 1);
      const throttle = input.throttle ? 1 : 0;
      const braking = input.brake ? 1 : 0;
      const traction = setup.tractionControl ? .76 : 1;
      const brakeBiasScale = .9 + (clamp(Number(setup.brakeBias), 50, 70) - 50) * .01;
      const brakeScale = (setup.abs ? 1 : .86) * brakeBiasScale;
      const wingDrag = wingSum * .012;
      const ersPush = ersActive ? 5.2 : 0;
      const drsPush = this.drs ? 3.2 : 0;

      const playerTarget = topSpeed + ersPush + drsPush;
      player.speed += (throttle * (10.4 * traction) - braking * (23 * brakeScale) - (.027 + wingDrag) * player.speed) * dt;
      if (ersActive && throttle) {
        this.ers = Math.max(0, this.ers - 22 * dt);
        player.speed += ersPush * dt;
      } else {
        this.ers = Math.min(100, this.ers + 8.5 * dt);
      }
      if (this.drs) player.speed += drsPush * dt;

      const curvatureLimit = track.speedLimitAt
        ? track.speedLimitAt(player.distance, grip)
        : topSpeed;
      const effectiveLimit = Math.min(playerTarget, curvatureLimit);
      if (player.speed > effectiveLimit) player.speed = Math.max(effectiveLimit, player.speed - 12 * dt);
      player.speed = clamp(player.speed, 0, topSpeed + ersPush + drsPush);

      const steering = clamp(input.steer, -1, 1);
      const steeringRate = (1.2 + player.speed * .34) * clamp(grip, .72, 1.24);
      player.lateral += steering * steeringRate * dt;
      const edge = track.halfWidth - 1.35;
      if (Math.abs(player.lateral) > edge) {
        player.speed = Math.max(0, player.speed - 16 * dt);
        player.tire = Math.max(0, player.tire - .9 * dt);
        player.lateral = clamp(player.lateral, -edge - .7, edge + .7);
      }
      player.distance += player.speed * dt;
      rollWheels(player.car, player.speed * dt);
      placeCar(player.car, track, player.distance, player.lateral);

      for (const rival of roster) {
        if (rival.isPlayer || rival.finished) continue;
        const zoneBonus = track.isDrsZone(rival.distance) ? .65 : 0;
        const paceWave = Math.sin(this.elapsed * .58 + rival.pace) * 1.1 + Math.sin(this.elapsed * .21 + rival.pace * 1.7) * .45;
        const target = rival.targetSpeed + paceWave + zoneBonus;
        rival.speed += clamp(target - rival.speed, -3.2 * dt, 3.2 * dt);
        const rivalCurvatureLimit = track.speedLimitAt ? track.speedLimitAt(rival.distance, .98) : 33;
        rival.speed = Math.min(rival.speed, rivalCurvatureLimit);
        rival.distance += rival.speed * dt;
        rival.lateral = Math.sin(this.elapsed * .36 + rival.pace) * .85;
        placeCar(rival.car, track, rival.distance, rival.lateral);
      }

      this.playerTargetSpeed = topSpeed;
      this.playerGear = this.getGear(player.speed);
      this.playerRpm = this.getRpm(player.speed, this.playerGear);
      this.raceLap = Math.min(3, Math.floor(Math.max(0, player.distance) / track.length) + 1);
      this.speedKmh = Math.round(player.speed * 10);
      this.ersActive = ersActive;
      this.onDrs = onDrs;

      this.checkCollisions(track, dt, input, setup);
      if (player.distance >= track.length * 3) {
        this.finished = true;
        this.finishTime = this.elapsed;
        player.finished = true;
      }
    },
    getGear(speed) {
      if (speed < 1.5) return "N";
      return String(clamp(Math.floor(speed / 4.25) + 1, 1, 8));
    },
    getRpm(speed, gear) {
      if (gear === "N") return Math.round(speed * 330);
      const gearNumber = Number(gear);
      const withinGear = (speed / 4.25) % 1;
      return Math.round(6800 + withinGear * 2700 + gearNumber * 70);
    },
    checkCollisions(trackData, deltaTime, controls, carSetup) {
      if (player.collisionCooldown > 0) player.collisionCooldown -= deltaTime;
      for (const rival of roster) {
        if (rival.isPlayer) continue;
        const along = Math.abs(rival.distance - player.distance) % trackData.length;
        const wrappedAlong = Math.min(along, trackData.length - along);
        if (wrappedAlong < 5.5 && Math.abs(rival.lateral - player.lateral) < 2.35) {
          player.speed = Math.max(5, player.speed * .69);
          if (player.collisionCooldown <= 0) {
            player.damage = Math.max(18, player.damage - 8);
            player.tire = Math.max(0, player.tire - 2.4);
            player.collisionCooldown = 1.3;
            this.collisionFlash = .45;
          }
          const direction = player.lateral <= rival.lateral ? -1 : 1;
          player.lateral += direction * .22;
        }
      }
      const absWear = carSetup.abs ? 0 : .18;
      const wearRate = .13 + Math.abs(controls.steer) * .28 + (controls.brake ? .11 + absWear : 0);
      player.tire = Math.max(0, player.tire - wearRate * deltaTime);
    }
  };
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remainder.toFixed(3).padStart(6, "0")}`;
}
