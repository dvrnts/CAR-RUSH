// Ligação do celular (controle) com o servidor local. Sem DOM.
//
// Callbacks (todos opcionais):
//   onStatus('connecting' | 'online' | 'offline')
//   onPaired({ player })
//   onError({ reason, attemptsLeft?, retryAfterMs? })   reason: invalid | occupied | locked | display-gone | not-paired | full
//   onPong(latencyMs)
//   onLost()                  a conexão caiu depois de pareado
//   onState('menu' | 'race' | 'pause' | 'results')
// Reconecta sozinho enquanto a página estiver aberta; depois de uma queda é preciso parear de novo
// (a retomada sem digitar o código fica para a fase de robustez).

import { defaultWsUrl } from '../net/wsUrl.js';
import { nextRetryDelay } from '../net/reconnect.js';

export function createControllerLink({ url, onStatus, onPaired, onError, onPong, onLost, onState, WebSocketImpl } = {}) {
  const Socket = WebSocketImpl ?? globalThis.WebSocket;
  let socket = null;
  let attempt = 0;
  let retryTimer = 0;
  let paired = false;
  let pendingCode = null;
  let manualClose = false;
  let stopped = false;

  function sendNow(message) {
    if (!socket || socket.readyState !== 1) return false;
    socket.send(JSON.stringify(message));
    return true;
  }

  function connect() {
    if (stopped) return;
    onStatus?.('connecting');
    const current = new Socket(url ?? defaultWsUrl());
    socket = current;

    current.addEventListener('open', () => {
      attempt = 0;
      onStatus?.('online');
      if (pendingCode !== null) sendNow({ type: 'hello', code: pendingCode });
    });

    current.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'ok') {
        paired = true;
        pendingCode = null;
        onPaired?.({ player: Number(message.player) || 1 });
      } else if (message.type === 'error') {
        pendingCode = null;
        if (message.reason === 'display-gone') paired = false;
        onError?.({ reason: message.reason, attemptsLeft: message.attemptsLeft, retryAfterMs: message.retryAfterMs });
      } else if (message.type === 'pong' && typeof message.t === 'number') {
        onPong?.(Math.max(0, performance.now() - message.t));
      } else if (message.type === 'state' && ['menu', 'race', 'pause', 'results'].includes(message.state)) {
        onState?.(message.state);
      }
    });

    current.addEventListener('close', () => {
      if (current !== socket) return;
      socket = null;
      const wasPaired = paired;
      paired = false;
      onStatus?.('offline');
      if (wasPaired && !manualClose) onLost?.();
      manualClose = false;
      if (stopped) return;
      retryTimer = setTimeout(connect, wasPaired ? 0 : nextRetryDelay(attempt));
      attempt += 1;
    });

    current.addEventListener('error', () => {});
  }

  connect();

  return {
    // Pede o pareamento com o código de 2 dígitos. Se a conexão ainda não abriu, envia assim que abrir.
    pair(code) {
      pendingCode = code;
      sendNow({ type: 'hello', code });
    },
    ping() {
      return paired && sendNow({ type: 'ping', t: performance.now() });
    },
    input(controls) {
      return paired && sendNow({ type: 'input', ...controls });
    },
    nav(cmd) {
      return paired && sendNow({ type: 'nav', cmd });
    },
    // Sai da sala e volta a esperar um novo código.
    disconnect() {
      manualClose = true;
      pendingCode = null;
      socket?.close();
    },
    get paired() { return paired; },
    dispose() {
      stopped = true;
      clearTimeout(retryTimer);
      const current = socket;
      socket = null;
      current?.close();
    },
  };
}
