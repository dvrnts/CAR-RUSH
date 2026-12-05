// Servidor WebSocket mínimo (RFC 6455), sem dependências.
//
// Só o necessário para mensagens de texto pequenas: handshake, quadros de texto (com
// fragmentação), ping/pong e fechamento. Os limites abaixo protegem contra mensagens
// grandes demais, excesso de mensagens e conexões que somem sem avisar.
// Se o projeto passar a precisar de mais (compressão, binário, milhares de clientes),
// vale trocar por uma biblioteca como `ws`: o protocolo na rede é o mesmo.

import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export const WS_LIMITS = {
  maxPayload: 4096, // bytes por mensagem
  maxMessagesPerSecond: 200,
  pingIntervalMs: 15_000,
  idleTimeoutMs: 40_000, // sem nenhum dado por este tempo: a conexão é derrubada
};

const OP_CONTINUATION = 0x0;
const OP_TEXT = 0x1;
const OP_BINARY = 0x2;
const OP_CLOSE = 0x8;
const OP_PING = 0x9;
const OP_PONG = 0xa;

function encodeFrame(opcode, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const length = body.length;
  let header;
  if (length < 126) {
    header = Buffer.from([0x80 | opcode, length]);
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, body]);
}

function closePayload(code, reason) {
  const text = Buffer.from(reason).subarray(0, 120);
  const payload = Buffer.alloc(2 + text.length);
  payload.writeUInt16BE(code, 0);
  text.copy(payload, 2);
  return payload;
}

// Conclui o handshake HTTP -> WebSocket e devolve a conexão, ou null se o pedido for inválido.
// handlers: { onMessage(texto), onClose() }
export function acceptWebSocket(req, socket, head, handlers, limits = {}) {
  const options = { ...WS_LIMITS, ...limits };
  const key = req.headers['sec-websocket-key'];
  if (String(req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }

  const accept = createHash('sha1').update(key + GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '',
    '',
  ].join('\r\n'));
  socket.setNoDelay(true);

  let buffer = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
  let fragments = [];
  let fragmentBytes = 0;
  let inFragmentedMessage = false;
  let closed = false;
  let closeSent = false;
  let lastSeen = Date.now();
  let windowStart = Date.now();
  let windowCount = 0;

  const connection = {
    get open() { return !closed && !closeSent; },
    send(message) {
      if (!connection.open) return false;
      const text = typeof message === 'string' ? message : JSON.stringify(message);
      socket.write(encodeFrame(OP_TEXT, text));
      return true;
    },
    close(code = 1000, reason = '') {
      if (!connection.open) return;
      closeSent = true;
      socket.write(encodeFrame(OP_CLOSE, closePayload(code, reason)));
      socket.end();
      // Se o outro lado não terminar a conversa de fechamento, encerra à força.
      setTimeout(() => socket.destroy(), 2000).unref?.();
    },
  };

  const heartbeat = setInterval(() => {
    if (Date.now() - lastSeen > options.idleTimeoutMs) {
      socket.destroy();
      return;
    }
    if (!closed) socket.write(encodeFrame(OP_PING, Buffer.alloc(0)));
  }, options.pingIntervalMs);
  heartbeat.unref?.();

  function finish() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    handlers.onClose?.();
  }

  function fail(code, reason) {
    buffer = Buffer.alloc(0);
    connection.close(code, reason);
  }

  function deliver(text) {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      windowStart = now;
      windowCount = 0;
    }
    windowCount += 1;
    if (windowCount > options.maxMessagesPerSecond) {
      fail(1008, 'too many messages');
      return;
    }
    handlers.onMessage?.(text);
  }

  function handleFrame(fin, opcode, payload) {
    if (opcode >= OP_CLOSE) {
      if (!fin || payload.length > 125) return fail(1002, 'bad control frame');
      if (opcode === OP_CLOSE) return connection.close(1000);
      if (opcode === OP_PING) {
        socket.write(encodeFrame(OP_PONG, payload));
        return undefined;
      }
      if (opcode === OP_PONG) return undefined;
      return fail(1002, 'bad opcode');
    }

    if (opcode === OP_BINARY) return fail(1003, 'binary not supported');
    if (opcode === OP_TEXT) {
      if (inFragmentedMessage) return fail(1002, 'unexpected text frame');
      inFragmentedMessage = true;
      fragments = [];
      fragmentBytes = 0;
    } else if (opcode === OP_CONTINUATION) {
      if (!inFragmentedMessage) return fail(1002, 'unexpected continuation');
    } else {
      return fail(1002, 'bad opcode');
    }

    fragments.push(payload);
    fragmentBytes += payload.length;
    if (fragmentBytes > options.maxPayload) return fail(1009, 'message too big');
    if (fin) {
      const text = Buffer.concat(fragments).toString('utf8');
      fragments = [];
      fragmentBytes = 0;
      inFragmentedMessage = false;
      deliver(text);
    }
    return undefined;
  }

  function parse() {
    while (connection.open && buffer.length >= 2) {
      const first = buffer[0];
      const second = buffer[1];
      const fin = (first & 0x80) !== 0;
      const opcode = first & 0x0f;
      const masked = (second & 0x80) !== 0;
      let length = second & 0x7f;
      let offset = 2;

      if ((first & 0x70) !== 0) return fail(1002, 'reserved bits');
      if (!masked) return fail(1002, 'client frames must be masked');
      if (length === 126) {
        if (buffer.length < 4) return undefined;
        length = buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return undefined;
        const big = buffer.readBigUInt64BE(2);
        if (big > BigInt(options.maxPayload)) return fail(1009, 'message too big');
        length = Number(big);
        offset = 10;
      }
      if (length > options.maxPayload) return fail(1009, 'message too big');
      if (buffer.length < offset + 4 + length) return undefined;

      const mask = buffer.subarray(offset, offset + 4);
      const payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + length));
      for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i & 3];
      buffer = buffer.subarray(offset + 4 + length);
      handleFrame(fin, opcode, payload);
    }
    return undefined;
  }

  socket.on('data', (chunk) => {
    lastSeen = Date.now();
    buffer = Buffer.concat([buffer, chunk]);
    parse();
  });
  // Servidores HTTP deixam a conexão meio aberta quando o outro lado termina; fechamos o nosso lado.
  socket.on('end', () => socket.end());
  socket.on('error', () => socket.destroy());
  socket.on('close', finish);

  // Dados que chegaram junto com o handshake são processados depois que o chamador
  // receber a conexão (evita tratar mensagens antes de ele estar pronto).
  if (buffer.length > 0) setImmediate(parse);

  return connection;
}
