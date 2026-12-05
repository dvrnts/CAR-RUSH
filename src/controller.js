import './controller.css';
import { io } from 'socket.io-client';

const CONTROLLER_ID_KEY = 'carrush-controller-id';
const ROOM_CODE_KEY = 'carrush-controller-room';

const socket = io();
const codeInput = document.querySelector('#room-code');
const joinMessage = document.querySelector('#join-message');
const connectionLabel = document.querySelector('#connection-label');
const roomLabel = document.querySelector('#room-label');
const connectionDot = document.querySelector('#connection-dot');
const joinButton = document.querySelector('#join-form button');
const motionToggle = document.querySelector('#motion-toggle');
const motionCalibrate = document.querySelector('#motion-calibrate');
const motionStatus = document.querySelector('#motion-status');
const buttons = [...document.querySelectorAll('[data-control], [data-tap]')];
const held = { left: false, right: false, accelerate: false, brake: false, drift: false };
let pulse = { pause: false, reset: false };
let joined = false;
let displayConnected = false;
let motionEnabled = false;
let motionCenter = null;
let motionReading = null;
let motionSteer = 0;

function requestLandscape() {
  screen.orientation?.lock?.('landscape').catch(() => {});
}

function createClientId() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else bytes.forEach((_, index) => { bytes[index] = Math.floor(Math.random() * 256); });
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function getControllerId() {
  let id = localStorage.getItem(CONTROLLER_ID_KEY);
  if (!id) {
    id = createClientId();
    localStorage.setItem(CONTROLLER_ID_KEY, id);
  }
  return id;
}

const controllerId = getControllerId();
const savedCode = new URLSearchParams(window.location.search).get('code') || localStorage.getItem(ROOM_CODE_KEY) || '';
if (/^\d{6}$/.test(savedCode)) codeInput.value = savedCode;

function setStatus(message, kind = 'connecting') {
  connectionLabel.textContent = message;
  connectionDot.className = `connection-indicator is-${kind}`;
}

function canDrive() {
  return joined && socket.connected && displayConnected;
}

function refreshControls() {
  const enabled = canDrive();
  joinButton.disabled = joined;
  codeInput.disabled = joined;
  motionToggle.disabled = !enabled;
  motionCalibrate.disabled = !enabled || !motionEnabled;
  for (const button of buttons) {
    button.disabled = !enabled;
    button.classList.toggle('is-disabled', !enabled);
  }
}

function sendJoin() {
  const code = codeInput.value.trim();
  if (!/^\d{6}$/.test(code)) {
    joinMessage.textContent = 'O código precisa ter seis números.';
    return;
  }
  if (!socket.connected) {
    joinMessage.textContent = 'Aguardando conexão com o servidor local…';
    return;
  }
  if (joined) return;
  joined = false;
  displayConnected = false;
  refreshControls();
  joinMessage.textContent = 'Procurando o Display…';
  socket.timeout(5_000).emit('controller:join', { code, clientId: controllerId }, (error, result) => {
    if (error || !result?.ok) {
      joinMessage.textContent = result?.message ?? 'Não foi possível conectar. Tente novamente.';
      roomLabel.textContent = 'SEM SALA';
      setStatus('Desconectado', 'offline');
      return;
    }
    joined = true;
    displayConnected = Boolean(result.displayConnected);
    localStorage.setItem(ROOM_CODE_KEY, code);
    roomLabel.textContent = `SALA ${code}`;
    joinMessage.textContent = displayConnected ? 'Controle conectado. A corrida já pode começar.' : 'Aguardando o Display…';
    setStatus(displayConnected ? 'Conectado ao Display' : 'Reconectando ao Display…', displayConnected ? 'online' : 'connecting');
    releaseAll();
    refreshControls();
  });
}

document.querySelector('#join-form').addEventListener('submit', (event) => {
  event.preventDefault();
  requestLandscape();
  sendJoin();
});

codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 6);
});

function readControls() {
  const throttle = held.accelerate === held.brake ? 0 : held.accelerate ? 1 : -1;
  const buttonSteer = Number(held.right) - Number(held.left);
  return {
    steer: buttonSteer || motionSteer,
    throttle,
    drift: held.drift,
    pause: pulse.pause,
    reset: pulse.reset,
  };
}

function releaseAll() {
  for (const action of Object.keys(held)) held[action] = false;
  pulse = { pause: false, reset: false };
  motionSteer = 0;
  for (const button of buttons) button.classList.remove('is-active');
}

function updateMotionFromOrientation(event) {
  if (!motionEnabled) return;
  const angle = Number(screen.orientation?.angle ?? window.orientation ?? 0);
  const landscapeLayout = angle % 180 !== 0 || matchMedia('(orientation: portrait)').matches;
  const reading = landscapeLayout ? event.beta : event.gamma;
  if (typeof reading !== 'number' || !Number.isFinite(reading)) return;
  motionReading = reading;
  if (motionCenter === null) motionCenter = reading;
  const sign = angle === 270 || angle === -90 ? -1 : 1;
  const delta = (reading - motionCenter) * sign;
  const deadZone = 5;
  const fullTurn = 20;
  if (Math.abs(delta) <= deadZone) motionSteer = 0;
  else {
    const intensity = Math.min(1, (Math.abs(delta) - deadZone) / (fullTurn - deadZone));
    motionSteer = intensity >= 0.4 ? Math.sign(delta) : 0;
  }
  motionStatus.textContent = motionSteer < 0 ? 'Inclinação: esquerda' : motionSteer > 0 ? 'Inclinação: direita' : 'Inclinação centralizada';
}

async function toggleMotion() {
  requestLandscape();
  if (motionEnabled) {
    window.removeEventListener('deviceorientation', updateMotionFromOrientation);
    motionEnabled = false;
    motionCenter = null;
    motionSteer = 0;
    motionToggle.textContent = 'ATIVAR INCLINAÇÃO';
    motionStatus.textContent = 'Sensores desligados. Os botões continuam disponíveis.';
    refreshControls();
    return;
  }
  if (!window.isSecureContext) {
    motionStatus.textContent = 'O navegador exige HTTPS para liberar sensores nesta rede. Use os botões enquanto isso.';
    return;
  }
  if (!('DeviceOrientationEvent' in window)) {
    motionStatus.textContent = 'Este navegador não oferece sensor de orientação.';
    return;
  }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== 'granted') throw new Error('permission-denied');
    }
    motionEnabled = true;
    motionCenter = null;
    window.addEventListener('deviceorientation', updateMotionFromOrientation);
    motionToggle.textContent = 'DESATIVAR INCLINAÇÃO';
    motionStatus.textContent = 'Segure o celular reto e toque em Calibrar centro.';
    refreshControls();
  } catch {
    motionStatus.textContent = 'Permissão do sensor negada ou indisponível. Confira as permissões do navegador.';
  }
}

motionToggle.addEventListener('click', () => void toggleMotion());
motionCalibrate.addEventListener('click', () => {
  if (motionReading === null) {
    motionStatus.textContent = 'Aguardando leitura do sensor. Mova o celular e tente novamente.';
    return;
  }
  motionCenter = motionReading;
  motionSteer = 0;
  motionStatus.textContent = 'Centro calibrado. Incline para virar.';
});

for (const button of buttons) {
  button.addEventListener('pointerdown', (event) => {
    if (!canDrive()) return;
    event.preventDefault();
    const control = button.dataset.control;
    if (control) {
      const action = control === 'up' ? 'left' : control;
      held[action] = true;
      button.classList.add('is-active');
      button.setPointerCapture(event.pointerId);
    } else {
      pulse[button.dataset.tap] = true;
      button.classList.add('is-active');
    }
  });

  const release = (event) => {
    const control = button.dataset.control;
    if (control) {
      const action = control === 'up' ? 'left' : control;
      held[action] = false;
    } else if (button.dataset.tap) {
      // Tap commands stay queued until the next 50 ms network frame sends them.
    }
    button.classList.remove('is-active');
    if (event?.pointerId !== undefined && button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
  };

  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAll();
});
window.addEventListener('blur', releaseAll);
window.addEventListener('pagehide', () => {
  releaseAll();
  socket.disconnect();
}, { once: true });

setInterval(() => {
  if (!canDrive()) return;
  socket.emit('controller:input', readControls());
  pulse = { pause: false, reset: false };
}, 50);

document.addEventListener('pointerdown', requestLandscape, { once: true });

socket.on('connect', () => {
  setStatus('Conectado à rede local', 'online');
  if (/^\d{6}$/.test(codeInput.value)) sendJoin();
});
socket.on('disconnect', () => {
  joined = false;
  displayConnected = false;
  releaseAll();
  refreshControls();
  roomLabel.textContent = 'SEM SALA';
  setStatus('Reconectando ao servidor…', 'connecting');
  joinMessage.textContent = 'A conexão caiu. O controle vai tentar entrar novamente.';
});
socket.on('connect_error', () => setStatus('Servidor local indisponível', 'offline'));
socket.on('display:status', ({ connected }) => {
  displayConnected = Boolean(connected);
  setStatus(connected ? 'Conectado ao Display' : 'Aguardando o Display reconectar', connected ? 'online' : 'connecting');
  joinMessage.textContent = connected ? 'Controle conectado. A corrida já pode começar.' : 'Display temporariamente desconectado. Reconectando…';
  refreshControls();
});

refreshControls();
