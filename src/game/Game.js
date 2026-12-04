import * as THREE from 'three';
import { createTrack } from '../track/createTrack.js';
import { createKart } from '../kart/createKart.js';
import { updateKart } from '../kart/updateKart.js';
import { createKeyboardInput } from '../input/keyboard.js';
import { createRaceProgress } from '../track/RaceProgress.js';
import { createRival, getTrackPose } from '../ai/createRival.js';

export function createGame(container, onSpeedChange = () => {}, onRaceChange = () => {}, onPositionChange = () => {}, onPauseChange = () => {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fc9df');
  scene.fog = new THREE.Fog('#8fc9df', 95, 240);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight('#e2f6ff', '#35533e', 2.1));
  const sun = new THREE.DirectionalLight('#fff0d2', 3.2);
  sun.position.set(-30, 55, -20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  scene.add(sun);

  const track = createTrack(scene);
  const kart = createKart();
  scene.add(kart.group);
  kart.group.position.set(0, -0.01, -track.radiusZ);
  kart.group.rotation.y = Math.PI / 2;
  const race = createRaceProgress(track, kart.group.position);

  const rivalSetups = [
    { angle: Math.PI * 1.5 + 0.17, laneOffset: -1.1, bodyColor: '#347ac2', accentColor: '#f3cc47', helmetColor: '#f1cf55', maxSpeed: 20.5 },
    { angle: Math.PI * 1.5 + 0.39, laneOffset: 1.15, bodyColor: '#53a85c', accentColor: '#eff0e7', helmetColor: '#f08d46', maxSpeed: 19 },
    { angle: Math.PI * 1.5 + 0.62, laneOffset: -0.25, bodyColor: '#8756ba', accentColor: '#75d2d6', helmetColor: '#d7e9ff', maxSpeed: 18 },
  ];
  const rivals = rivalSetups.map((setup) => createRival(track, setup));
  for (const rival of rivals) scene.add(rival.kart.group);
  onRaceChange(race.snapshot());

  const input = createKeyboardInput();
  const clock = new THREE.Clock();
  const target = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3(0, 4.8, -9.2);
  const cameraUp = new THREE.Vector3(0, 1, 0);
  const cameraForward = new THREE.Vector3();
  const cameraLookTarget = new THREE.Vector3();
  let lastPlace = 0;
  const activeContacts = new Set();
  let started = false;
  let paused = true;
  let pauseWasDown = false;
  let currentMode = null;
  let frameId;
  let disposed = false;

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function snapCamera() {
    const yaw = kart.group.rotation.y;
    camera.position.copy(cameraOffset).applyAxisAngle(cameraUp, yaw).add(kart.group.position);
    cameraForward.set(0, 0, 1).applyAxisAngle(cameraUp, yaw);
    cameraLookTarget.copy(kart.group.position).addScaledVector(cameraForward, 5);
    cameraLookTarget.y += 0.9;
    camera.lookAt(cameraLookTarget);
  }

  function reset() {
    kart.group.position.set(0, -0.01, -track.radiusZ);
    kart.group.rotation.set(0, Math.PI / 2, 0);
    kart.speed = 0;
    kart.lateralSpeed = 0;
    kart.offRoadTime = 0;
    lastPlace = 0;
    activeContacts.clear();
    onRaceChange(race.reset(kart.group.position));
    for (const rival of rivals) {
      const pose = getTrackPose(track, rival.angle, rival.laneOffset);
      rival.kart.group.position.copy(pose.position);
      rival.kart.group.rotation.set(0, pose.yaw, 0);
      rival.kart.speed = 0;
      rival.kart.lateralSpeed = 0;
      rival.kart.offRoadTime = 0;
      rival.race.reset(rival.kart.group.position);
    }
    snapCamera();
  }

  function setPaused(value) {
    if (!started || paused === value) return;
    paused = value;
    onPauseChange({ started, paused, mode: currentMode });
  }

  function start(mode) {
    if (mode !== 'solo') return false;
    currentMode = mode;
    started = true;
    reset();
    paused = false;
    onPauseChange({ started, paused, mode: currentMode });
    return true;
  }

  function returnToMenu() {
    started = false;
    paused = true;
    currentMode = null;
    reset();
    onPauseChange({ started, paused, mode: null });
  }

  function restart() {
    if (!started) return;
    reset();
    setPaused(false);
  }

  function animate() {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const controls = input.read();
    if (started && controls.pause && !pauseWasDown) setPaused(!paused);
    pauseWasDown = controls.pause;

    if (started && !paused) {
    if (controls.reset) reset();
    if (race.snapshot().finished) kart.speed = 0;
    else updateKart(kart, controls, dt, track);
    if (kart.recovered) {
      kart.recovered = false;
      onRaceChange(race.reset(kart.group.position));
    }
    const allKarts = [kart, ...rivals.map((rival) => rival.kart)];
    for (const rival of rivals) {
      rival.update(dt, allKarts);
    }

    const contactsThisFrame = new Set();
    for (let i = 0; i < allKarts.length; i += 1) {
      for (let j = i + 1; j < allKarts.length; j += 1) {
        const first = allKarts[i];
        const second = allKarts[j];
        const dx = second.group.position.x - first.group.position.x;
        const dz = second.group.position.z - first.group.position.z;
        const distance = Math.hypot(dx, dz);
        const minimumDistance = 2.25;
        const contactId = `${i}:${j}`;
        if (distance >= minimumDistance) continue;

        const normalX = distance > 1e-5 ? dx / distance : (i % 2 ? -1 : 1);
        const normalZ = distance > 1e-5 ? dz / distance : 0;
        const overlap = minimumDistance - distance;
        first.group.position.x -= normalX * overlap * 0.5;
        first.group.position.z -= normalZ * overlap * 0.5;
        second.group.position.x += normalX * overlap * 0.5;
        second.group.position.z += normalZ * overlap * 0.5;
        if (!activeContacts.has(contactId)) {
          first.speed *= 0.92;
          second.speed *= 0.92;
          first.lateralSpeed -= normalX * 0.7;
          second.lateralSpeed += normalX * 0.7;
        }
        contactsThisFrame.add(contactId);
      }
    }
    activeContacts.clear();
    for (const contact of contactsThisFrame) activeContacts.add(contact);

    const raceUpdate = race.update(kart.group.position, kart.speed);
    if (raceUpdate.changed) onRaceChange(raceUpdate);
    for (const rival of rivals) rival.race.update(rival.kart.group.position, rival.kart.speed);

    const competitors = [
      { progress: race.snapshot().progressAngle },
      ...rivals.map((rival) => ({ progress: rival.race.snapshot().progressAngle })),
    ];
    competitors.sort((a, b) => b.progress - a.progress);
    const place = competitors.findIndex((competitor) => competitor.progress === race.snapshot().progressAngle) + 1;
    if (place !== lastPlace) {
      lastPlace = place;
      onPositionChange({ place, total: competitors.length });
    }

    target.copy(kart.group.position);
    const desiredPosition = cameraOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), kart.group.rotation.y).add(target);
    camera.position.lerp(desiredPosition, 1 - Math.exp(-4.5 * dt));
    cameraForward.set(0, 0, 1).applyAxisAngle(cameraUp, kart.group.rotation.y);
    cameraLookTarget.copy(target).addScaledVector(cameraForward, 5);
    cameraLookTarget.y += 0.9;
    camera.lookAt(cameraLookTarget);
    onSpeedChange(kart.speed);
    }
    renderer.render(scene, camera);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();
  snapCamera();
  animate();

  return {
    start,
    setPaused,
    togglePause() { setPaused(!paused); },
    returnToMenu,
    restart,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      input.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
