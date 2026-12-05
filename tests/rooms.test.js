import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomManager, MAX_FAILED_ATTEMPTS, LOCK_MS } from '../server/rooms.js';

const display = () => ({ send() {} });
const phone = () => ({ send() {} });

test('o código tem sempre 2 dígitos, inclusive com zero à esquerda', () => {
  const rooms = createRoomManager({ random: () => 0 });
  assert.equal(rooms.openRoom(display()), '00');
  assert.equal(rooms.openRoom(display()), '01');
});

test('os 100 códigos são únicos e o 101º pedido recebe null', () => {
  const rooms = createRoomManager();
  const codes = new Set();
  for (let i = 0; i < 100; i += 1) codes.add(rooms.openRoom(display()));
  assert.equal(codes.size, 100);
  assert.ok([...codes].every((code) => /^\d{2}$/.test(code)));
  assert.equal(rooms.openRoom(display()), null);
});

test('fechar uma sala devolve o código ao conjunto livre', () => {
  const rooms = createRoomManager();
  const code = rooms.openRoom(display());
  assert.ok(rooms.closeRoom(code));
  assert.equal(rooms.size, 0);
  assert.equal(rooms.closeRoom(code), null);
});

test('pareamento correto liga o controle como P1', () => {
  const rooms = createRoomManager();
  const d = display();
  const code = rooms.openRoom(d);
  const result = rooms.join(code, phone(), 'a');
  assert.equal(result.ok, true);
  assert.equal(result.player, 1);
  assert.equal(result.room.display, d);
});

test('sala ocupada recusa um segundo controle, sem contar como erro de código', () => {
  const rooms = createRoomManager();
  const code = rooms.openRoom(display());
  assert.equal(rooms.join(code, phone(), 'a').ok, true);
  for (let i = 0; i < 10; i += 1) {
    const result = rooms.join(code, phone(), 'b');
    assert.deepEqual([result.ok, result.reason], [false, 'occupied']);
  }
});

test('código inexistente ou mal formado é recusado e conta tentativas', () => {
  const rooms = createRoomManager();
  const code = rooms.openRoom(display());
  const missing = code === '99' ? '98' : '99';
  const first = rooms.join(missing, phone(), 'a');
  assert.deepEqual([first.ok, first.reason, first.attemptsLeft], [false, 'invalid', MAX_FAILED_ATTEMPTS - 1]);

  // Valores fora do formato "dois dígitos" também são recusados (cada um por um aparelho diferente).
  const malformed = [undefined, 42, '1', '123', 'ab', '', null, {}];
  malformed.forEach((value, index) => {
    const result = rooms.join(value, phone(), `malformado-${index}`);
    assert.deepEqual([result.ok, result.reason], [false, 'invalid']);
  });
});

test('depois de 5 erros seguidos o aparelho fica bloqueado, mesmo com o código certo', () => {
  let time = 1_000;
  const rooms = createRoomManager({ now: () => time });
  const code = rooms.openRoom(display());
  const wrong = code === '99' ? '98' : '99';
  for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
    assert.equal(rooms.join(wrong, phone(), 'a').reason, 'invalid');
  }
  const locked = rooms.join(wrong, phone(), 'a');
  assert.deepEqual([locked.reason, locked.retryAfterMs], ['locked', LOCK_MS]);

  time += 10_000;
  const still = rooms.join(code, phone(), 'a');
  assert.equal(still.reason, 'locked');
  assert.equal(still.retryAfterMs, LOCK_MS - 10_000);

  // Outro aparelho não é afetado.
  assert.equal(rooms.join(wrong, phone(), 'b').reason, 'invalid');

  time += LOCK_MS;
  assert.equal(rooms.join(code, phone(), 'a').ok, true);
});

test('o bloqueio acaba e devolve as 5 tentativas', () => {
  let time = 0;
  const rooms = createRoomManager({ now: () => time });
  const code = rooms.openRoom(display());
  const wrong = code === '99' ? '98' : '99';
  for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) rooms.join(wrong, phone(), 'a');
  time += LOCK_MS + 1;
  const result = rooms.join(wrong, phone(), 'a');
  assert.deepEqual([result.reason, result.attemptsLeft], ['invalid', MAX_FAILED_ATTEMPTS - 1]);
});

test('um pareamento bem-sucedido zera os erros acumulados', () => {
  const rooms = createRoomManager();
  const code = rooms.openRoom(display());
  const wrong = code === '99' ? '98' : '99';
  for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i += 1) rooms.join(wrong, phone(), 'a');
  const mine = phone();
  assert.equal(rooms.join(code, mine, 'a').ok, true);
  rooms.leave(code, mine);
  assert.equal(rooms.join(wrong, phone(), 'a').attemptsLeft, MAX_FAILED_ATTEMPTS - 1);
});

test('leave só libera a vaga para o próprio controle', () => {
  const rooms = createRoomManager();
  const code = rooms.openRoom(display());
  const mine = phone();
  rooms.join(code, mine, 'a');
  assert.equal(rooms.leave(code, phone()), false);
  assert.equal(rooms.join(code, phone(), 'b').reason, 'occupied');
  assert.equal(rooms.leave(code, mine), true);
  assert.equal(rooms.join(code, phone(), 'b').ok, true);
});
