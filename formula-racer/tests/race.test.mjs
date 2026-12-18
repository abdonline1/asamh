import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "../vendor/three/three.module.min.js";
import { createRace, DEFAULT_SETUP } from "../src/race.js";

globalThis.document = {
  createElement() {
    return {
      width: 0,
      height: 0,
      getContext: () => ({ fillRect() {}, fillText() {} })
    };
  }
};
globalThis.window = { innerWidth: 1280 };

function makeTrack() {
  const length = 100;
  return {
    length,
    halfWidth: 10,
    pointAt(distance) {
      const angle = distance / length * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * 100, 0, Math.sin(angle) * 100);
    },
    tangentAt(distance) {
      const angle = distance / length * Math.PI * 2;
      return new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).normalize();
    },
    normalAt(distance) {
      const tangent = this.tangentAt(distance);
      return new THREE.Vector3(-tangent.z, 0, tangent.x);
    },
    isDrsZone: () => true,
    speedLimitAt: () => 36
  };
}

function makeRace(seed = 12345) {
  return createRace(THREE, { add() {} }, makeTrack(), seed);
}

test("grid has eight drivers and starts the player in fourth without contact", () => {
  const race = makeRace();
  assert.equal(race.roster.length, 8);
  assert.equal(race.getPosition(), 4);
  assert.equal(race.player.damage, 100);
});

test("DRS and ERS affect driving, and a race completes after three laps", () => {
  const race = makeRace();
  race.started = true;
  race.player.speed = 15;
  race.update(.05, { throttle: true, brake: false, steer: 0, ers: true, drs: true }, DEFAULT_SETUP);
  assert.equal(race.drs, true);
  assert.ok(race.ers < 100);

  let frames = 0;
  while (!race.finished && frames < 5000) {
    race.update(.05, { throttle: true, brake: false, steer: 0, ers: true, drs: true }, DEFAULT_SETUP);
    frames += 1;
  }

  assert.equal(race.finished, true);
  assert.equal(race.raceLap, 3);
  assert.ok(race.finishTime > 0);
  assert.ok(race.getPosition() >= 1 && race.getPosition() <= 8);
});

test("brake bias changes braking response", () => {
  const rearBiased = makeRace(8);
  const frontBiased = makeRace(8);
  rearBiased.player.speed = 20;
  frontBiased.player.speed = 20;
  rearBiased.started = true;
  frontBiased.started = true;
  rearBiased.update(.1, { throttle: false, brake: true, steer: 0, ers: false, drs: false }, { ...DEFAULT_SETUP, brakeBias: 50 });
  frontBiased.update(.1, { throttle: false, brake: true, steer: 0, ers: false, drs: false }, { ...DEFAULT_SETUP, brakeBias: 70 });
  assert.ok(frontBiased.player.speed < rearBiased.player.speed);
});
