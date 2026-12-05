// Salas e códigos de pareamento. Lógica pura, sem rede, para poder ser testada sozinha.
//
// Cada Display abre uma sala com um código de 2 dígitos ("00" a "99"). Um celular entra
// digitando o código. São só 100 combinações, então a proteção está nas regras abaixo:
//  - códigos únicos entre as salas abertas;
//  - uma sala aceita um único controle (P1); com ela ocupada, o código não serve a outro aparelho;
//  - MAX_FAILED_ATTEMPTS erros seguidos de um mesmo aparelho bloqueiam novas tentativas por LOCK_MS.

export const CODE_DIGITS = 2;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MS = 30_000;

const CODE_COUNT = 10 ** CODE_DIGITS;
const CODE_PATTERN = new RegExp(`^\\d{${CODE_DIGITS}}$`);

export function createRoomManager({ now = () => Date.now(), random = Math.random } = {}) {
  const rooms = new Map(); // código -> { code, display, controller }
  const failures = new Map(); // chave do aparelho -> { count, lockedUntil }

  function formatCode(number) {
    return String(number).padStart(CODE_DIGITS, '0');
  }

  // Abre uma sala para o Display e devolve o código, ou null se todos os 100 estiverem em uso.
  function openRoom(display) {
    const free = [];
    for (let n = 0; n < CODE_COUNT; n += 1) {
      const code = formatCode(n);
      if (!rooms.has(code)) free.push(code);
    }
    if (free.length === 0) return null;
    const code = free[Math.floor(random() * free.length)];
    rooms.set(code, { code, display, controller: null });
    return code;
  }

  // Fecha a sala e devolve o que havia nela (para avisar o controle, se houver).
  function closeRoom(code) {
    const room = rooms.get(code);
    rooms.delete(code);
    return room ?? null;
  }

  function sweepFailures() {
    const time = now();
    for (const [key, entry] of failures) {
      if (entry.lockedUntil && entry.lockedUntil <= time) failures.delete(key);
    }
  }

  function registerFailure(clientKey) {
    const entry = failures.get(clientKey) ?? { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= MAX_FAILED_ATTEMPTS) {
      entry.count = 0;
      entry.lockedUntil = now() + LOCK_MS;
      failures.set(clientKey, entry);
      return { ok: false, reason: 'locked', retryAfterMs: LOCK_MS };
    }
    failures.set(clientKey, entry);
    return { ok: false, reason: 'invalid', attemptsLeft: MAX_FAILED_ATTEMPTS - entry.count };
  }

  // Tenta ligar um controle a uma sala. clientKey identifica o aparelho (o IP, na prática).
  function join(code, controller, clientKey) {
    if (failures.size > 1000) sweepFailures();

    const entry = failures.get(clientKey);
    if (entry && entry.lockedUntil > now()) {
      return { ok: false, reason: 'locked', retryAfterMs: entry.lockedUntil - now() };
    }
    if (entry && entry.lockedUntil && entry.lockedUntil <= now()) {
      failures.delete(clientKey); // bloqueio acabou: recomeça com todas as tentativas
    }

    if (typeof code !== 'string' || !CODE_PATTERN.test(code)) return registerFailure(clientKey);
    const room = rooms.get(code);
    if (!room) return registerFailure(clientKey);
    if (room.controller) return { ok: false, reason: 'occupied' };

    room.controller = controller;
    failures.delete(clientKey);
    return { ok: true, room, player: 1 };
  }

  // Libera a vaga do controle, mas só se quem está saindo é mesmo o controle atual da sala.
  function leave(code, controller) {
    const room = rooms.get(code);
    if (room && room.controller === controller) {
      room.controller = null;
      return true;
    }
    return false;
  }

  return { openRoom, closeRoom, join, leave, getRoom: (code) => rooms.get(code) ?? null, get size() { return rooms.size; } };
}
