// Página do controle (celular): pareamento vertical e botões básicos de corrida.
import { createControllerLink } from './link.js';

const pairScreen = document.querySelector('#pair-screen');
const connectedScreen = document.querySelector('#connected-screen');
const form = document.querySelector('#pair-form');
const codeInput = document.querySelector('#code-input');
const pairButton = document.querySelector('#pair-button');
const pairMessage = document.querySelector('#pair-message');
const linkState = document.querySelector('#link-state');
const leaveButton = document.querySelector('#leave-button');
const gasButton = document.querySelector('#gas-button');
const brakeButton = document.querySelector('#brake-button');
const stateLabel = document.querySelector('#controller-state');
const sensitivityLabel = document.querySelector('#sensitivity-label');
const powerButton = document.querySelector('#power-button');
const controlButtons = [...document.querySelectorAll('[data-control]')];
const tapButtons = [...document.querySelectorAll('[data-tap]')];
const navButtons = [...document.querySelectorAll('[data-nav]')];

let online = false;
let waitingReply = false;
let lockedUntil = 0;
let lockTimer = 0;
const held = { gas: false, brake: false, left: false, right: false, drift: false };
let inputTimer = 0;
let steeringSensitivity = 0.7;
let pausePulse = false;
let displayState = 'menu';

function sendNav(command) {
  if (!link.paired) return;
  navigator.vibrate?.(12);
  link.nav(command);
}

function sendInput() {
  link.input({
    throttle: Number(held.gas) - Number(held.brake),
    steer: (Number(held.right) - Number(held.left)) * steeringSensitivity,
    drift: held.drift,
    pause: pausePulse,
    reset: false,
  });
}

function releaseAll() {
  for (const action of Object.keys(held)) held[action] = false;
  for (const button of controlButtons) button.classList.remove('is-active');
  sendInput();
}

function setHeld(button, value) {
  const action = button.dataset.control;
  held[action] = value;
  button.classList.toggle('is-active', value);
  if (value) navigator.vibrate?.(12);
  sendInput();
}

for (const button of controlButtons) {
  button.addEventListener('pointerdown', (event) => {
    if (!link.paired) return;
    event.preventDefault();
    if (displayState !== 'race') {
      const command = button.dataset.control === 'brake' ? 'back'
        : button.dataset.control === 'left' ? 'left'
          : button.dataset.control === 'right' ? 'right' : 'confirm';
      sendNav(command);
      return;
    }
    button.setPointerCapture(event.pointerId);
    setHeld(button, true);
  });
  const release = () => setHeld(button, false);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

for (const button of navButtons) {
  button.addEventListener('pointerdown', (event) => {
    if (!link.paired || displayState === 'race') return;
    event.preventDefault();
    sendNav(button.dataset.nav);
  });
}

for (const button of tapButtons) {
  button.addEventListener('click', () => {
    if (!link.paired) return;
    if (button.dataset.tap === 'home') {
      sendNav(displayState === 'race' ? 'pause' : 'home');
      return;
    }
    navigator.vibrate?.(12);
    button.classList.add('is-active');
    pausePulse = true;
    sendInput();
    window.setTimeout(() => {
      button.classList.remove('is-active');
      pausePulse = false;
      sendInput();
    }, 140);
  });
}

document.querySelectorAll('[data-adjust]').forEach((button) => {
  button.addEventListener('click', () => {
    steeringSensitivity = Math.max(0.4, Math.min(1, steeringSensitivity + Number(button.dataset.adjust) * 0.1));
    sensitivityLabel.textContent = `DIREÇÃO · ${Math.round(steeringSensitivity * 100)}%`;
    navigator.vibrate?.(8);
    sendInput();
  });
});

// Batimento mantém a entrada remota fresca durante a condução.
inputTimer = window.setInterval(sendInput, 50);

function requestPlayOrientation() {
  const lockLandscape = () => {
    try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch { /* O navegador pode não permitir bloquear a orientação. */ }
  };
  try {
    const fullscreen = document.documentElement.requestFullscreen?.();
    if (fullscreen?.then) fullscreen.then(lockLandscape, lockLandscape);
    else lockLandscape();
  } catch {
    lockLandscape();
  }
}

function refreshButton() {
  pairButton.disabled = !online || waitingReply || Date.now() < lockedUntil;
}

// Mostra a contagem do bloqueio por excesso de tentativas.
function startLockCountdown() {
  clearInterval(lockTimer);
  const tick = () => {
    const seconds = Math.ceil((lockedUntil - Date.now()) / 1000);
    if (seconds <= 0) {
      clearInterval(lockTimer);
      pairMessage.textContent = '';
      refreshButton();
      return;
    }
    pairMessage.textContent = `Muitas tentativas. Aguarde ${seconds} s para tentar de novo.`;
    refreshButton();
  };
  tick();
  lockTimer = setInterval(tick, 500);
}

const link = createControllerLink({
  onStatus(status) {
    online = status === 'online';
    linkState.textContent = {
      connecting: 'Conectando ao servidor…',
      online: 'Servidor encontrado.',
      offline: 'Sem conexão com o servidor. Confira se o celular está no mesmo Wi-Fi do computador.',
    }[status];
    refreshButton();
  },
  onPaired() {
    waitingReply = false;
    pairMessage.textContent = '';
    pairScreen.hidden = true;
    connectedScreen.hidden = false;
    stateLabel.textContent = 'CONECTADO · P1';
    gasButton.focus();
  },
  onState(state) { displayState = state; },
  onError({ reason, attemptsLeft, retryAfterMs }) {
    waitingReply = false;
    if (reason === 'locked') {
      lockedUntil = Date.now() + (retryAfterMs ?? 30000);
      startLockCountdown();
      return;
    }
    if (reason === 'display-gone') {
      showPairScreen('O jogo foi fechado. Digite o novo código.');
      return;
    }
    const texts = {
      invalid: attemptsLeft === 1 ? 'Código incorreto. Resta 1 tentativa.' : `Código incorreto. Restam ${attemptsLeft ?? '?'} tentativas.`,
      occupied: 'Já existe um controle conectado neste jogo.',
      full: 'O servidor não tem salas livres.',
      'not-paired': 'Você ainda não está pareado.',
    };
    pairMessage.textContent = texts[reason] ?? 'Não foi possível conectar.';
    refreshButton();
    codeInput.select();
  },
  onPong() {},
  onLost() {
    stateLabel.textContent = 'SINAL PERDIDO';
    releaseAll();
    showPairScreen('A conexão caiu. Digite o código de novo.');
  },
});

function showPairScreen(message = '') {
  releaseAll();
  connectedScreen.hidden = true;
  pairScreen.hidden = false;
  waitingReply = false;
  pairMessage.textContent = message;
  codeInput.value = '';
  refreshButton();
}

codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 2);
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (pairButton.disabled) return;
  const code = codeInput.value;
  if (code.length !== 2) {
    pairMessage.textContent = 'Digite os 2 números do código.';
    codeInput.focus();
    return;
  }
  requestPlayOrientation();
  pairMessage.textContent = '';
  waitingReply = true;
  refreshButton();
  link.pair(code);
});

leaveButton.addEventListener('click', () => {
  link.disconnect();
  showPairScreen('');
});

powerButton.addEventListener('click', () => {
  if (window.confirm('Desconectar o controle desta corrida?')) {
    navigator.vibrate?.([12, 45, 12]);
    link.disconnect();
    showPairScreen('');
  }
});

window.addEventListener('blur', releaseAll);

window.addEventListener('pagehide', () => {
  clearInterval(inputTimer);
  releaseAll();
  link.dispose();
}, { once: true });
refreshButton();
