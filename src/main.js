import './style.css';
import '../menu-motion.css';
import '../race-flow.css';
import './ui/link-panel.css';
import { createGame } from './game/Game.js';
import { createDisplayLink } from './net/displayLink.js';
import { loadControllerUrl } from './net/lanInfo.js';
import { createLinkPanel } from './ui/linkPanel.js';
import { createRemoteInput } from './input/remote.js';
import { createMenuNav } from './ui/menuNav.js';

const mount = document.querySelector('#mount');
const gameHud = document.querySelector('#game-hud');
const mainMenu = document.querySelector('#main-menu');
const pauseMenu = document.querySelector('#pause-menu');
const speedLabel = document.querySelector('#speed');
const lapLabel = document.querySelector('#lap-label');
const gateLabel = document.querySelector('#gate-label');
const progressBar = document.querySelector('#race-progress');
const countdownEl = document.querySelector('#countdown');
const countdownLabel = document.querySelector('#countdown-label');
const resultsMenu = document.querySelector('#results-menu');
const resultsPlace = document.querySelector('#results-place');
const resultsTime = document.querySelector('#results-time');
const resultsLaps = document.querySelector('#results-laps');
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
let screenState = 'menu';
let displayLink = null;
// Duração da animação de saída do menu (deve acompanhar .menu-screen.is-leaving no CSS).
const MENU_LEAVE_MS = 450;
let menuLeaveTimer = 0;
// Pequena pausa entre cruzar a linha de chegada e abrir o resultado, para a chegada "respirar".
const RESULTS_DELAY_MS = 900;
let resultsTimer = 0;

// A entrada animada de cada tela é feita em CSS (:not([hidden])); aqui só alternamos o atributo.
function showStep(stepId) {
  for (const step of menuSteps) step.hidden = step.id !== stepId;
  setScreenState('menu');
  menuNav?.focusFirst();
}

function setScreenState(state) {
  screenState = state;
  displayLink?.setState(state);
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
  menuNav?.focusFirst();
}

function updateRaceHud(race) {
  lapLabel.innerHTML = race.finished ? 'FIM <small>✓</small>' : `${race.lap} <small>/ ${race.totalLaps}</small>`;
  gateLabel.textContent = `${race.passedCheckpoints} / ${race.totalCheckpoints} PONTOS`;
  progressBar.style.width = `${race.finished ? 100 : (race.passedCheckpoints / race.totalCheckpoints) * 100}%`;
  // Qualquer reinício ou volta ao menu passa por aqui com finished=false e fecha o resultado.
  if (!race.finished) hideResults();
}

function formatRaceTime(seconds) {
  const centiseconds = Math.round(seconds * 100);
  const minutes = Math.floor(centiseconds / 6000);
  const rest = ((centiseconds % 6000) / 100).toFixed(2);
  return `${minutes}:${rest.padStart(5, '0')}`;
}

function showResults(result) {
  clearTimeout(resultsTimer);
  resultsTimer = setTimeout(() => {
    resultsPlace.textContent = `${result.place}º`;
    resultsTime.textContent = formatRaceTime(result.time);
    resultsLaps.textContent = String(result.laps);
    resultsMenu.hidden = false;
    setScreenState('results');
    menuNav?.focusFirst();
  }, RESULTS_DELAY_MS);
}

function hideResults() {
  clearTimeout(resultsTimer);
  const wasShowingResults = !resultsMenu.hidden;
  resultsMenu.hidden = true;
  if (wasShowingResults && screenState === 'results') setScreenState('race');
}

// Reinicia a animação do número a cada mudança (remove, força o layout e readiciona a classe).
function showCountdown(label) {
  if (label === null) {
    countdownEl.hidden = true;
    countdownEl.classList.remove('is-pop', 'is-go');
    return;
  }
  countdownLabel.textContent = label;
  countdownEl.hidden = false;
  countdownEl.classList.toggle('is-go', label === 'GO');
  countdownEl.classList.remove('is-pop');
  void countdownEl.offsetWidth;
  countdownEl.classList.add('is-pop');
}

function updatePauseUi(state) {
  gameHud.hidden = !state.started;
  pauseMenu.hidden = !state.started || !state.paused;
  setScreenState(state.started ? (state.paused ? 'pause' : 'race') : 'menu');
  if (state.started && state.paused) menuNav?.focusFirst();
}

const remoteInput = createRemoteInput();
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
  showCountdown,
  showResults,
  remoteInput,
);

const menuNav = createMenuNav({
  mainMenu,
  pauseMenu,
  resultsMenu,
  onPause: () => game.togglePause(),
  onHome: () => {
    if (screenState === 'menu') showStep('mode-step');
    else backToMenu();
  },
});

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
function backToMenu() {
  pauseMenu.hidden = true;
  hideResults();
  showMenu();
  game.returnToMenu();
}
document.querySelector('#menu-button').addEventListener('click', backToMenu);
document.querySelector('#results-menu-button').addEventListener('click', backToMenu);
document.querySelector('#results-again').addEventListener('click', () => game.restart());
menuNav.focusFirst();

// Pareamento do celular: o servidor local dá um código de 2 dígitos a este Display.
const linkPanel = createLinkPanel(document.querySelector('#link-panel'));
displayLink = createDisplayLink({
  onStatus: linkPanel.setStatus,
  onRoom: linkPanel.setCode,
  onController: linkPanel.setController,
  onSignal: linkPanel.signal,
  onInput: remoteInput.set,
  onNav: ({ cmd }) => menuNav.handle(cmd),
});
displayLink.setState(screenState);
loadControllerUrl().then(linkPanel.setUrl);

window.addEventListener('pagehide', () => {
  game.dispose();
  menuNav.dispose();
  displayLink.dispose();
}, { once: true });
