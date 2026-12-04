import * as THREE from 'three';
import { createKart } from '../kart/createKart.js';
import { createRaceProgress } from '../track/RaceProgress.js';
import { updateKart } from '../kart/updateKart.js';

const UP = new THREE.Vector3(0, 1, 0);

export function getTrackPose(track, angle, laneOffset = 0) {
  const normal = new THREE.Vector3(
    Math.cos(angle) / track.radiusX,
    0,
    Math.sin(angle) / track.radiusZ,
  ).normalize();
  const position = new THREE.Vector3(
    Math.cos(angle) * track.radiusX,
    -0.01,
    Math.sin(angle) * track.radiusZ,
  ).addScaledVector(normal, laneOffset);
  const tangentX = -track.radiusX * Math.sin(angle);
  const tangentZ = track.radiusZ * Math.cos(angle);
  const yaw = Math.atan2(tangentX, tangentZ);
  return { position, yaw };
}

export function createRival(track, options) {
  const { angle, laneOffset, bodyColor, accentColor, helmetColor, maxSpeed } = options;
  const kart = createKart({ bodyColor, accentColor, helmetColor, driverColor: '#283e51' });
  kart.maxSpeed = maxSpeed;
  const spawn = getTrackPose(track, angle, laneOffset);
  kart.group.position.copy(spawn.position);
  kart.group.rotation.y = spawn.yaw;
  const race = createRaceProgress(track, kart.group.position);

  const target = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  let activeLaneOffset = laneOffset;
  let laneChangeCooldown = 0;

  function update(dt, traffic = []) {
    if (race.snapshot().finished) {
      kart.speed = 0;
      return;
    }

    const theta = Math.atan2(kart.group.position.z / track.radiusZ, kart.group.position.x / track.radiusX);
    const lookAhead = 0.23 + Math.min(kart.speed / kart.maxSpeed, 1) * 0.16;
    const aimAngle = theta + lookAhead;
    normal.set(Math.cos(aimAngle) / track.radiusX, 0, Math.sin(aimAngle) / track.radiusZ).normalize();
    forward.set(0, 0, 1).applyAxisAngle(UP, kart.group.rotation.y);
    right.set(1, 0, 0).applyAxisAngle(UP, kart.group.rotation.y);

    let blocked = false;
    for (const other of traffic) {
      if (other === kart) continue;
      const relativeX = other.group.position.x - kart.group.position.x;
      const relativeZ = other.group.position.z - kart.group.position.z;
      const ahead = relativeX * forward.x + relativeZ * forward.z;
      const beside = relativeX * right.x + relativeZ * right.z;
      if (ahead > 0.5 && ahead < 8 && Math.abs(beside) < 3.1) {
        blocked = true;
        break;
      }
    }

    laneChangeCooldown = Math.max(0, laneChangeCooldown - dt);
    let desiredLaneOffset = laneChangeCooldown > 0 ? activeLaneOffset : laneOffset;
    if (blocked && laneChangeCooldown === 0) {
      let bestClearance = -Infinity;
      for (const candidateLane of [-2.25, 0, 2.25]) {
        const candidateX = Math.cos(aimAngle) * track.radiusX + normal.x * candidateLane;
        const candidateZ = Math.sin(aimAngle) * track.radiusZ + normal.z * candidateLane;
        let clearance = Infinity;
        for (const other of traffic) {
          if (other === kart) continue;
          const dx = other.group.position.x - candidateX;
          const dz = other.group.position.z - candidateZ;
          clearance = Math.min(clearance, Math.hypot(dx, dz));
        }
        if (clearance > bestClearance) {
          bestClearance = clearance;
          desiredLaneOffset = candidateLane;
        }
      }
      laneChangeCooldown = 1.1;
    }
    activeLaneOffset += (desiredLaneOffset - activeLaneOffset) * (1 - Math.exp(-2.6 * dt));

    target.set(
      Math.cos(aimAngle) * track.radiusX,
      kart.group.position.y,
      Math.sin(aimAngle) * track.radiusZ,
    ).addScaledVector(normal, activeLaneOffset);

    const dx = target.x - kart.group.position.x;
    const dz = target.z - kart.group.position.z;
    const desiredYaw = Math.atan2(dx, dz);
    const yawError = Math.atan2(
      Math.sin(desiredYaw - kart.group.rotation.y),
      Math.cos(desiredYaw - kart.group.rotation.y),
    );
    const steer = THREE.MathUtils.clamp(yawError * 1.65, -1, 1);

    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const curvature = (track.radiusX * track.radiusZ) / Math.pow(
      track.radiusX ** 2 * sin ** 2 + track.radiusZ ** 2 * cos ** 2,
      1.5,
    );
    const curveFactor = THREE.MathUtils.clamp(curvature / (track.radiusX / (track.radiusZ ** 2)), 0, 1);
    const targetSpeed = kart.maxSpeed * (0.8 - curveFactor * 0.26);
    const throttle = kart.speed < targetSpeed - 1.2 ? 1 : kart.speed > targetSpeed + 1.8 ? -1 : 0;
    const controls = { throttle, steer, drift: Math.abs(yawError) > 0.65 && kart.speed > 11 };

    updateKart(kart, controls, dt, track);
    if (kart.recovered) {
      kart.recovered = false;
      race.reset(kart.group.position);
    }
  }

  return { kart, race, laneOffset, angle, update };
}
