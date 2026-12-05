// Camada de mensagens do controle: liga Displays e celulares através das salas.
//
// Protocolo (JSON em mensagens de texto do WebSocket, caminho /ws):
//   Display  -> servidor: { type: 'display' }
//   servidor -> Display : { type: 'room', code }            código de 2 dígitos da sala
//                         { type: 'controller', connected, player }
//                         { type: 'ping', player }          sinal do celular (teste de ponta a ponta)
//                         { type: 'input', controls }        controles de corrida
//                         { type: 'nav', cmd }               navegação de telas
//                         { type: 'state', state }           tela atual do Display
//   Celular  -> servidor: { type: 'hello', code }           pedido de pareamento
//                         { type: 'ping', t }               só depois de pareado
//   servidor -> celular : { type: 'ok', player }
//                         { type: 'error', reason, attemptsLeft?, retryAfterMs? }
//                         { type: 'pong', t }
//                         { type: 'input', throttle, steer, drift, pause, reset }
//                         { type: 'state', state }
// Mensagens desconhecidas ou malformadas são ignoradas (e contadas; muitas derrubam a conexão).

import { acceptWebSocket } from './ws.js';
import { listLanAddresses } from './network.js';

export const WS_PATH = '/ws';
const MAX_BAD_MESSAGES = 20;
const NAV_COMMANDS = new Set(['up', 'down', 'left', 'right', 'confirm', 'back', 'pause', 'home']);
const UI_STATES = new Set(['menu', 'race', 'pause', 'results']);

function pathnameOf(req) {
  return String(req.url ?? '').split('?')[0];
}

// Navegadores mandam o cabeçalho Origin ao abrir WebSocket. Aceitamos só a mesma origem,
// para que outra página aberta no computador não consiga falar com o servidor local.
// Clientes sem Origin (ferramentas, testes) passam.
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

export function createControlServer({ rooms, wsLimits } = {}) {
  function isControlPath(req) {
    return pathnameOf(req) === WS_PATH;
  }

  // Responde /api/info (endereços da rede, para o Display montar o endereço do controle).
  // Devolve true se tratou o pedido.
  function handleRequest(req, res) {
    if (pathnameOf(req) !== '/api/info') return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return true;
    }
    const body = JSON.stringify({
      addresses: listLanAddresses(),
      port: req.socket.localPort,
      secure: Boolean(req.socket.encrypted),
    });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }

  function handleUpgrade(req, socket, head) {
    if (!isSameOrigin(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }

    const clientKey = req.socket.remoteAddress ?? 'desconhecido';
    const session = { role: null, code: null, room: null, badMessages: 0 };
    let connection = null;
    // O que as salas guardam: só o que precisam para enviar e fechar.
    const handle = {
      send: (message) => connection?.send(message),
      close: (code, reason) => connection?.close(code, reason),
    };

    const reject = () => {
      session.badMessages += 1;
      if (session.badMessages > MAX_BAD_MESSAGES) connection?.close(1008, 'invalid messages');
    };

    function onDisplay() {
      if (session.role) return;
      const code = rooms.openRoom(handle);
      if (code === null) {
        handle.send({ type: 'error', reason: 'full' });
        handle.close(1013, 'no free rooms');
        return;
      }
      session.role = 'display';
      session.code = code;
      session.room = rooms.getRoom(code);
      handle.send({ type: 'room', code });
    }

    function onHello(message) {
      if (session.role) return;
      const result = rooms.join(message.code, handle, clientKey);
      if (!result.ok) {
        const reply = { type: 'error', reason: result.reason };
        if (result.attemptsLeft !== undefined) reply.attemptsLeft = result.attemptsLeft;
        if (result.retryAfterMs !== undefined) reply.retryAfterMs = result.retryAfterMs;
        handle.send(reply);
        return;
      }
      session.role = 'controller';
      session.code = result.room.code;
      session.room = result.room;
      handle.send({ type: 'ok', player: result.player });
      result.room.display.send({ type: 'controller', connected: true, player: result.player });
      handle.send({ type: 'state', state: result.room.display.uiState ?? 'menu' });
    }

    function onPing(message) {
      if (session.role !== 'controller') {
        handle.send({ type: 'error', reason: 'not-paired' });
        return;
      }
      const t = Number.isFinite(message.t) ? message.t : 0;
      handle.send({ type: 'pong', t });
      session.room.display.send({ type: 'ping', player: 1 });
    }

    function onInput(message) {
      if (session.role !== 'controller') {
        handle.send({ type: 'error', reason: 'not-paired' });
        return;
      }
      const { throttle, steer, drift, pause, reset } = message;
      if (!Number.isFinite(throttle) || throttle < -1 || throttle > 1
        || !Number.isFinite(steer) || steer < -1 || steer > 1
        || typeof drift !== 'boolean' || typeof pause !== 'boolean' || typeof reset !== 'boolean') {
        reject();
        return;
      }
      session.room.display.send({ type: 'input', throttle, steer, drift, pause, reset });
    }

    function onNav(message) {
      if (session.role !== 'controller') {
        handle.send({ type: 'error', reason: 'not-paired' });
        return;
      }
      if (!NAV_COMMANDS.has(message.cmd)) return reject();
      session.room.display.send({ type: 'nav', cmd: message.cmd });
    }

    function onState(message) {
      if (session.role !== 'display' || !UI_STATES.has(message.state)) return reject();
      handle.uiState = message.state;
      session.room.controller?.send({ type: 'state', state: message.state });
    }

    function onMessage(text) {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        reject();
        return;
      }
      if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
        reject();
        return;
      }
      if (message.type === 'display') onDisplay();
      else if (message.type === 'hello') onHello(message);
      else if (message.type === 'ping') onPing(message);
      else if (message.type === 'input') onInput(message);
      else if (message.type === 'nav') onNav(message);
      else if (message.type === 'state') onState(message);
      else reject();
    }

    function onClose() {
      if (session.role === 'display') {
        const room = rooms.closeRoom(session.code);
        if (room?.controller) {
          room.controller.send({ type: 'error', reason: 'display-gone' });
          room.controller.close(1001, 'display left');
        }
      } else if (session.role === 'controller') {
        if (rooms.leave(session.code, handle)) {
          session.room.display.send({ type: 'controller', connected: false, player: 1 });
        }
      }
    }

    connection = acceptWebSocket(req, socket, head, { onMessage, onClose }, wsLimits);
  }

  return { isControlPath, handleRequest, handleUpgrade };
}
