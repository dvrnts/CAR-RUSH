import * as THREE from 'three';

const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3();
const right = new THREE.Vector3();

export function updateKart(kart, controls, dt, track) {
  if (controls.throttle > 0) {
    if (kart.speed < 0) kart.speed = Math.min(0, kart.speed + 28 * dt);
    else kart.speed += 12 * dt;
  } else if (controls.throttle < 0) {
    if (kart.speed > 0) kart.speed = Math.max(0, kart.speed - 25 * dt);
    else kart.speed = Math.max(-kart.reverseSpeed, kart.speed - 10 * dt);
  } else {
    kart.speed *= Math.exp(-0.38 * dt);
  }

  kart.speed = THREE.MathUtils.clamp(kart.speed, -kart.reverseSpeed, kart.maxSpeed);
  const speedRatio = Math.min(Math.abs(kart.speed) / kart.maxSpeed, 1);
  const steering = controls.steer * (0.2 + speedRatio * 1.45) * (controls.drift ? 1.18 : 1) * Math.sign(kart.speed || 1);
  kart.group.rotation.y += steering * dt;

  const driftGrip = controls.drift ? 1.8 : 8.5;
  const targetLateralSpeed = controls.drift ? controls.steer * Math.abs(kart.speed) * 0.34 : 0;
  kart.lateralSpeed += (targetLateralSpeed - kart.lateralSpeed) * (1 - Math.exp(-driftGrip * dt));
  forward.copy(FORWARD).applyAxisAngle(UP, kart.group.rotation.y);
  right.copy(RIGHT).applyAxisAngle(UP, kart.group.rotation.y);
  kart.group.position.addScaledVector(forward, kart.speed * dt);
  kart.group.position.addScaledVector(right, kart.lateralSpeed * dt);

  const rx = kart.group.position.x / track.radiusX;
  const rz = kart.group.position.z / track.radiusZ;
  const radial = Math.sqrt(rx * rx + rz * rz);
  const edgeDistance = Math.abs(radial - 1);
  const roadMargin = track.halfWidth / Math.min(track.radiusX, track.radiusZ);
  const offRoad = edgeDistance > roadMargin;
  if (offRoad) {
    kart.speed *= Math.exp(-1.65 * dt);
    kart.lateralSpeed *= Math.exp(-3.5 * dt);
    kart.offRoadTime += dt;
  } else {
    kart.offRoadTime = 0;
  }

  const needsRecovery = kart.offRoadTime >= 2 || Math.abs(kart.group.position.x) > 80 || Math.abs(kart.group.position.z) > 60 || radial > 2.4;
  if (needsRecovery) {
    kart.group.position.set(0, -0.01, -track.radiusZ);
    kart.group.rotation.y = Math.PI / 2;
    kart.speed = 0;
    kart.lateralSpeed = 0;
    kart.offRoadTime = 0;
    kart.recovered = true;
  }
}
