import { io } from 'socket.io-client';

const DISPLAY_ID_KEY = 'carrush-display-id';
const NEUTRAL_CONTROLS = Object.freeze({ steer: 0, throttle: 0, drift: false, pause: false, reset: false });

function createClientId() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else bytes.forEach((_, index) => { bytes[index] = Math.floor(Math.random() * 256); });
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function getDisplayId() {
  let id = localStorage.getItem(DISPLAY_ID_KEY);
  if (!id) {
    id = createClientId();
    localStorage.setItem(DISPLAY_ID_KEY, id);
  }
  return id;
}

export function createDisplayConnection() {
  const socket = io();
  const listeners = new Set();
  let controls = NEUTRAL_CONTROLS;
  let roomRetryTimer = 0;
  let state = { connected: false, roomReady: false, code: '', controllerConnected: false, controllerUrls: [], message: 'Conectando ao servidor local…' };

  function publish(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener(state);
  }

  function createRoom() {
    clearTimeout(roomRetryTimer);
    socket.timeout(5_000).emit('display:room', { clientId: getDisplayId() }, (error, result) => {
      if (error || !result?.ok) {
        publish({ connected: socket.connected, roomReady: false, message: result?.message ?? 'Não foi possível criar a sala. Tentando novamente…' });
        if (socket.connected) roomRetryTimer = setTimeout(createRoom, 2_000);
        return;
      }
      publish({
        connected: true,
        roomReady: true,
        code: result.code,
        controllerUrls: result.controllerUrls,
        controllerConnected: result.controllerConnected,
        message: 'Aguardando celular',
      });
    });
  }

  socket.on('connect', () => {
    controls = NEUTRAL_CONTROLS;
    publish({ connected: true, message: 'Conectado ao servidor local' });
    createRoom();
  });
  socket.on('disconnect', () => {
    clearTimeout(roomRetryTimer);
    controls = NEUTRAL_CONTROLS;
    publish({ connected: false, roomReady: false, controllerConnected: false, message: 'Conexão com o servidor perdida. Reconectando…' });
  });
  socket.on('connect_error', () => publish({ connected: false, message: 'Não foi possível acessar o servidor local.' }));
  socket.on('controller:status', ({ connected }) => {
    controls = NEUTRAL_CONTROLS;
    publish({ controllerConnected: Boolean(connected), message: connected ? 'Celular conectado' : 'Aguardando celular' });
  });
  socket.on('controller:input', (nextControls) => {
    controls = nextControls;
  });

  return {
    read: () => controls,
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    dispose() {
      clearTimeout(roomRetryTimer);
      controls = NEUTRAL_CONTROLS;
      listeners.clear();
      socket.disconnect();
    },
  };
}
