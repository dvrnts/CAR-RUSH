import * as THREE from 'three';
import { createTrack } from '../track/createTrack.js';
import { createKart } from '../kart/createKart.js';
import { updateKart } from '../kart/updateKart.js';
import { createInput } from '../input/createInput.js';
import { createRaceProgress } from '../track/RaceProgress.js';
import { createRival, getTrackPose } from '../ai/createRival.js';

// Câmera de corrida (perseguição) e câmera de vitrine do menu (mais "telefoto").
const GAME_FOV = 62;
const ATTRACT_FOV = 44;
// Duração do voo da câmera de vitrine até a câmera de perseguição, em segundos.
const FLY_IN_SECONDS = 1.6;
// Largada: 3 segundos de contagem e um instante de "GO" com os controles já liberados.
const COUNTDOWN_SECONDS = 3;
const GO_SECONDS = 0.8;
const IDLE_CONTROLS = { throttle: 0, steer: 0, drift: false };

export function createGame(container, onSpeedChange = () => {}, onRaceChange = () => {}, onPositionChange = () => {}, onPauseChange = () => {}, onCountdownChange = () => {}, onFinish = () => {}, remoteInput = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fc9df');
  scene.fog = new THREE.Fog('#8fc9df', 95, 240);

  const camera = new THREE.PerspectiveCamera(ATTRACT_FOV, 1, 0.1, 400);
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
  // No menu o kart do jogador fica escondido; só os rivais correm ao fundo.
  kart.group.visible = false;
  const race = createRaceProgress(track, kart.group.position);

  const rivalSetups = [
    { angle: Math.PI * 1.5 + 0.17, laneOffset: -1.1, bodyColor: '#347ac2', accentColor: '#f3cc47', helmetColor: '#f1cf55', maxSpeed: 20.5 },
    { angle: Math.PI * 1.5 + 0.39, laneOffset: 1.15, bodyColor: '#53a85c', accentColor: '#eff0e7', helmetColor: '#f08d46', maxSpeed: 19 },
    { angle: Math.PI * 1.5 + 0.62, laneOffset: -0.25, bodyColor: '#8756ba', accentColor: '#75d2d6', helmetColor: '#d7e9ff', maxSpeed: 18 },
  ];
  const rivals = rivalSetups.map((setup) => createRival(track, setup));
  const rivalKarts = rivals.map((rival) => rival.kart);
  for (const rival of rivals) scene.add(rival.kart.group);
  onRaceChange(race.snapshot());

  const input = createInput(remoteInput);
  const clock = new THREE.Clock();
  const target = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3(0, 4.8, -9.2);
  const cameraUp = new THREE.Vector3(0, 1, 0);
  const cameraForward = new THREE.Vector3();
  const cameraLookTarget = new THREE.Vector3();
  // Ponto para onde a câmera olha de fato neste quadro (suavizado nas transições).
  const cameraAim = new THREE.Vector3();
  const chasePosition = new THREE.Vector3();
  const orbitPosition = new THREE.Vector3();
  const orbitSubject = new THREE.Vector3();
  const orbitLook = new THREE.Vector3();
  const cameraSide = new THREE.Vector3();
  // Quem prefere menos movimento vê a vitrine parada: câmera fixa e rivais na largada.
  const reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let orbitTime = 0;
  let flyIn = 0;
  let countdown = 0;
  let goTimer = 0;
  let lastCountdownLabel = null;
  let raceTime = 0;
  let finishReported = false;
  let resetWasDown = false;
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
    cameraAim.copy(cameraLookTarget);
    camera.lookAt(cameraLookTarget);
  }

  // Executa uma ação que normalmente reposiciona a câmera (reset) mantendo a pose atual,
  // para que a câmera de vitrine e a de corrida se encontrem por interpolação, sem corte seco.
  function preserveCamera(action) {
    const savedPosition = camera.position.clone();
    const savedAim = cameraAim.clone();
    action();
    camera.position.copy(savedPosition);
    cameraAim.copy(savedAim);
    camera.lookAt(cameraAim);
  }

  function easeFov(targetFov, rate, dt) {
    const diff = targetFov - camera.fov;
    if (diff === 0) return;
    camera.fov = Math.abs(diff) < 0.01 ? targetFov : camera.fov + diff * (1 - Math.exp(-rate * dt));
    camera.updateProjectionMatrix();
  }

  // Modo vitrine: usa a mesma simulação dos rivais (sem física própria) e uma câmera orbital
  // que enquadra os karts do lado direito da tela, longe do painel do menu.
  function updateAttract(dt) {
    if (!reducedMotion) {
      orbitTime += dt;
      for (const rival of rivals) {
        rival.update(dt, rivalKarts);
        rival.race.update(rival.kart.group.position, rival.kart.speed);
        // A vitrine não termina: ao concluir as voltas, o progresso recomeça.
        if (rival.race.snapshot().finished) rival.race.reset(rival.kart.group.position);
      }
    }

    const angle = 0.6 + orbitTime * 0.09;
    orbitPosition.set(
      Math.cos(angle) * (track.radiusX + 30),
      14 + Math.sin(orbitTime * 0.23) * 2.5,
      Math.sin(angle) * (track.radiusZ + 26),
    );
    const ease = 1 - Math.exp(-2.2 * dt);
    camera.position.lerp(orbitPosition, ease);
    easeFov(ATTRACT_FOV, 2.2, dt);

    orbitSubject.set(0, 0, 0);
    for (const rivalKart of rivalKarts) orbitSubject.add(rivalKart.group.position);
    orbitSubject.multiplyScalar(1 / rivalKarts.length);

    cameraForward.subVectors(orbitSubject, camera.position);
    cameraForward.y = 0;
    const distance = cameraForward.length() || 1;
    cameraForward.divideScalar(distance);
    // Lado direito da visão; mirar um pouco à esquerda do grupo o empurra para a direita da tela.
    cameraSide.crossVectors(cameraForward, cameraUp);
    const halfWidth = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const shift = camera.aspect > 1.2 ? halfWidth * 0.26 : 0;
    orbitLook.copy(orbitSubject).addScaledVector(cameraSide, -shift);
    orbitLook.y = 1;
    cameraAim.lerp(orbitLook, ease);
    camera.lookAt(cameraAim);
  }

  function reset() {
    kart.group.position.set(0, -0.01, -track.radiusZ);
    kart.group.rotation.set(0, Math.PI / 2, 0);
    kart.speed = 0;
    kart.lateralSpeed = 0;
    kart.offRoadTime = 0;
    lastPlace = 0;
    raceTime = 0;
    finishReported = false;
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

  // Reposiciona todos na grade e inicia a contagem; controles e rivais ficam parados até o "GO".
  function beginRace() {
    reset();
    countdown = COUNTDOWN_SECONDS;
    goTimer = 0;
    lastCountdownLabel = String(COUNTDOWN_SECONDS);
    onCountdownChange(lastCountdownLabel);
  }

  function tickCountdown(dt) {
    if (countdown > 0) {
      countdown = Math.max(0, countdown - dt);
      if (countdown === 0) goTimer = GO_SECONDS;
    } else {
      goTimer = Math.max(0, goTimer - dt);
    }
    const label = countdown > 0 ? String(Math.ceil(countdown)) : goTimer > 0 ? 'GO' : null;
    if (label !== lastCountdownLabel) {
      lastCountdownLabel = label;
      onCountdownChange(label);
    }
  }

  function setPaused(value) {
    if (!started || paused === value) return;
    // Depois da chegada o resultado já está na tela; não há o que pausar.
    if (finishReported && value) return;
    paused = value;
    onPauseChange({ started, paused, mode: currentMode });
  }

  function start(mode) {
    if (mode !== 'solo') return false;
    currentMode = mode;
    started = true;
    preserveCamera(beginRace);
    kart.group.visible = true;
    flyIn = reducedMotion ? 0 : FLY_IN_SECONDS;
    paused = false;
    onPauseChange({ started, paused, mode: currentMode });
    return true;
  }

  function returnToMenu() {
    started = false;
    paused = true;
    currentMode = null;
    flyIn = 0;
    countdown = 0;
    goTimer = 0;
    if (lastCountdownLabel !== null) {
      lastCountdownLabel = null;
      onCountdownChange(null);
    }
    preserveCamera(reset);
    kart.group.visible = false;
    onPauseChange({ started, paused, mode: null });
  }

  function restart() {
    if (!started) return;
    beginRace();
    setPaused(false);
  }

  function animate() {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const controls = input.read();
    if (started && !finishReported && controls.pause && !pauseWasDown) setPaused(!paused);
    pauseWasDown = controls.pause;

    if (!started) updateAttract(dt);

    if (started && !paused) {
    if (controls.reset && !resetWasDown) beginRace();
    resetWasDown = controls.reset;
    if (countdown > 0 || goTimer > 0) tickCountdown(dt);
    const racing = countdown === 0;
    if (race.snapshot().finished) kart.speed = 0;
    else updateKart(kart, racing ? controls : IDLE_CONTROLS, dt, track);
    if (racing && !race.snapshot().finished) raceTime += dt;
    if (kart.recovered) {
      kart.recovered = false;
      onRaceChange(race.reset(kart.group.position));
    }
    const allKarts = [kart, ...rivals.map((rival) => rival.kart)];
    if (racing) {
      for (const rival of rivals) {
        rival.update(dt, allKarts);
      }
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

    if (race.snapshot().finished && !finishReported) {
      finishReported = true;
      // Quem já cruzou a linha antes do jogador ficou à frente; os demais ainda estão em prova.
      const finishedAhead = rivals.filter((rival) => rival.race.snapshot().finished).length;
      onFinish({ place: finishedAhead + 1, total: rivals.length + 1, time: raceTime, laps: race.snapshot().totalLaps });
    }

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
    chasePosition.copy(cameraOffset).applyAxisAngle(cameraUp, kart.group.rotation.y).add(target);
    camera.position.lerp(chasePosition, 1 - Math.exp(-4.5 * dt));
    cameraForward.set(0, 0, 1).applyAxisAngle(cameraUp, kart.group.rotation.y);
    cameraLookTarget.copy(target).addScaledVector(cameraForward, 5);
    cameraLookTarget.y += 0.9;
    easeFov(GAME_FOV, 3, dt);
    if (flyIn > 0) {
      // Voo vindo da vitrine: o ponto de mira também é suavizado para não haver corte.
      flyIn = Math.max(0, flyIn - dt);
      cameraAim.lerp(cameraLookTarget, 1 - Math.exp(-5 * dt));
      camera.lookAt(cameraAim);
    } else {
      cameraAim.copy(cameraLookTarget);
      camera.lookAt(cameraLookTarget);
    }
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
