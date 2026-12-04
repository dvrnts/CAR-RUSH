import './style.css';
import './menu-motion.css';
import { createGame } from './game/Game.js';

const mount = document.querySelector('#mount');
const gameHud = document.querySelector('#game-hud');
const mainMenu = document.querySelector('#main-menu');
const pauseMenu = document.querySelector('#pause-menu');
const speedLabel = document.querySelector('#speed');
const lapLabel = document.querySelector('#lap-label');
const gateLabel = document.querySelector('#gate-label');
const progressBar = document.querySelector('#race-progress');
const raceMessage = document.querySelector('#race-message');
const positionLabel = document.querySelector('#position-label');
const chosenModeLabel = document.querySelector('#chosen-mode-label');
const infoModeLabel = document.querySelector('#info-mode-label');
const infoTitle = document.querySelector('#info-title');
const infoCopy = document.querySelector('#info-copy');

const menuSteps = [...document.querySelectorAll('.menu-step')];
const modeDetails = {
  solo: {
    name: 'Corrida contra CPU',
    shortName: 'CORRIDA CONTRA CPU',
  },
  'duo-cpu': {
    name: 'P1 + P2 + CPU',
    shortName: 'P1 + P2 + CPU',
  },
  duel: {
    name: 'Duelo P1 vs P2',
    shortName: 'DUELO P1 VS P2',
  },
};

let selectedMode = 'solo';
// Duração da animação de saída do menu (deve acompanhar .menu-screen.is-leaving no CSS).
const MENU_LEAVE_MS = 450;
let menuLeaveTimer = 0;

// A entrada animada de cada tela é feita em CSS (:not([hidden])); aqui só alternamos o atributo.
function showStep(stepId) {
  for (const step of menuSteps) step.hidden = step.id !== stepId;
}

// Some com o menu com uma saída curta enquanto a câmera já voa para a largada.
function leaveMenu() {
  clearTimeout(menuLeaveTimer);
  mainMenu.classList.add('is-leaving');
  menuLeaveTimer = setTimeout(() => {
    mainMenu.hidden = true;
    mainMenu.classList.remove('is-leaving');
  }, MENU_LEAVE_MS);
}

function showMenu() {
  clearTimeout(menuLeaveTimer);
  mainMenu.classList.remove('is-leaving');
  mainMenu.hidden = false;
  showStep('mode-step');
}

function updateRaceHud(race) {
  lapLabel.innerHTML = race.finished ? 'FIM <small>✓</small>' : `${race.lap} <small>/ ${race.totalLaps}</small>`;
  gateLabel.textContent = `${race.passedCheckpoints} / ${race.totalCheckpoints} PONTOS`;
  progressBar.style.width = `${race.finished ? 100 : (race.passedCheckpoints / race.totalCheckpoints) * 100}%`;
  if (race.finished) {
    raceMessage.hidden = false;
    requestAnimationFrame(() => raceMessage.classList.add('is-visible'));
  } else {
    raceMessage.classList.remove('is-visible');
    raceMessage.hidden = true;
  }
}

function updatePauseUi(state) {
  gameHud.hidden = !state.started;
  pauseMenu.hidden = !state.started || !state.paused;
  if (state.started && state.paused) document.querySelector('#resume-button').focus();
}

const game = createGame(
  mount,
  (speed) => {
    speedLabel.textContent = String(Math.round(speed * 3.6)).padStart(3, '0');
  },
  updateRaceHud,
  (position) => {
    positionLabel.textContent = `${position.place}º`;
  },
  updatePauseUi,
);

document.querySelectorAll('.mode-option').forEach((button) => {
  button.addEventListener('click', () => {
    selectedMode = button.dataset.mode;
    chosenModeLabel.textContent = modeDetails[selectedMode].shortName;
    showStep('role-step');
  });
});

function showModeUnavailable() {
  infoModeLabel.textContent = modeDetails[selectedMode].shortName;
  infoTitle.textContent = 'Este modo vem a seguir';
  infoCopy.textContent = 'A seleção já está pronta. O multiplayer local, a segunda câmera e o pareamento dos jogadores ainda estão sendo implementados.';
  showStep('info-step');
}

document.querySelectorAll('[data-role]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.role === 'controller') {
      showStep('controller-step');
      return;
    }
    if (selectedMode !== 'solo') {
      showModeUnavailable();
      return;
    }
    leaveMenu();
    game.start(selectedMode);
  });
});

document.querySelectorAll('[data-back]').forEach((button) => {
  button.addEventListener('click', () => {
    showStep(button.dataset.back === 'mode' ? 'mode-step' : 'role-step');
  });
});

document.querySelector('#pause-button').addEventListener('click', () => game.togglePause());
document.querySelector('#resume-button').addEventListener('click', () => game.setPaused(false));
document.querySelector('#restart-button').addEventListener('click', () => game.restart());
document.querySelector('#menu-button').addEventListener('click', () => {
  pauseMenu.hidden = true;
  showMenu();
  game.returnToMenu();
});

window.addEventListener('pagehide', () => game.dispose(), { once: true });
