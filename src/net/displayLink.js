// Ligação do Display (tela do jogo) com o servidor local. Sem DOM: quem usa decide o que mostrar.
//
// Callbacks (todos opcionais):
//   onStatus('connecting' | 'online' | 'offline')
//   onRoom(code | null)               código de 2 dígitos da sala; null quando a conexão cai
//   onController({ connected, player })
//   onSignal({ player })              sinal (ping) vindo do celular
//   onInput(controls | null)            estado dos botões do celular
//   onNav({ cmd })                      comando pontual vindo do celular
// Reconecta sozinho com espera crescente. Um novo servidor/conexão gera um código novo.

import { defaultWsUrl } from './wsUrl.js';
import { nextRetryDelay } from './reconnect.js';

export function createDisplayLink({ url, onStatus, onRoom, onController, onSignal, onInput, onNav, WebSocketImpl } = {}) {
  const Socket = WebSocketImpl ?? globalThis.WebSocket;
  let socket = null;
  let attempt = 0;
  let retryTimer = 0;
  let stopped = false;
  let uiState = 'menu';

  function sendState() {
    if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'state', state: uiState }));
  }

  function connect() {
    if (stopped) return;
    onStatus?.('connecting');
    socket = new Socket(url ?? defaultWsUrl());
    const current = socket;

    current.addEventListener('open', () => {
      attempt = 0;
      current.send(JSON.stringify({ type: 'display' }));
    });

    current.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'room' && typeof message.code === 'string') {
        onStatus?.('online');
        onRoom?.(message.code);
        sendState();
      } else if (message.type === 'controller') {
        onController?.({ connected: Boolean(message.connected), player: Number(message.player) || 1 });
        if (message.connected) sendState();
      } else if (message.type === 'ping') {
        onSignal?.({ player: Number(message.player) || 1 });
      } else if (message.type === 'input') {
        onInput?.({ throttle: message.throttle, steer: message.steer, drift: message.drift, pause: message.pause, reset: message.reset });
      } else if (message.type === 'nav') {
        onNav?.({ cmd: message.cmd });
      }
    });

    current.addEventListener('close', () => {
      if (current !== socket) return;
      socket = null;
      onRoom?.(null);
      onController?.({ connected: false, player: 1 });
      onInput?.(null);
      onStatus?.('offline');
      if (stopped) return;
      retryTimer = setTimeout(connect, nextRetryDelay(attempt));
      attempt += 1;
    });

    // O evento 'close' sempre vem depois de um erro; o tratamento fica lá.
    current.addEventListener('error', () => {});
  }

  connect();

  return {
    setState(state) {
      if (['menu', 'race', 'pause', 'results'].includes(state)) {
        uiState = state;
        sendState();
      }
    },
    dispose() {
      stopped = true;
      clearTimeout(retryTimer);
      const current = socket;
      socket = null;
      current?.close();
    },
  };
}
