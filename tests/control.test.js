import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/server.js';
import { generateCertificate, loadCertificate, findOpenSsl } from '../server/certs.js';
import { MAX_FAILED_ATTEMPTS } from '../server/rooms.js';
import { openClient } from './support/client.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hasWebSocket = typeof WebSocket === 'function';
const skip = hasWebSocket ? false : 'precisa de Node 22+ (WebSocket global) para rodar este teste';

async function withServer(options, fn) {
  const running = await startServer({ port: 0, host: '127.0.0.1', root: projectRoot, cert: null, ...options });
  try {
    await fn(running, `ws://127.0.0.1:${running.port}/ws`);
  } finally {
    await running.close();
  }
}

async function newDisplay(url) {
  const display = openClient(url);
  await display.opened;
  display.send({ type: 'display' });
  const room = await display.next();
  assert.equal(room.type, 'room');
  return { display, code: room.code };
}

async function newPhone(url) {
  const phone = openClient(url);
  await phone.opened;
  return phone;
}

test('o Display recebe um código de 2 dígitos', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  assert.match(code, /^\d{2}$/);
  await display.close();
}));

test('código errado é recusado com o número de tentativas restantes', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  phone.send({ type: 'hello', code: code === '99' ? '98' : '99' });
  assert.deepEqual(await phone.next(), { type: 'error', reason: 'invalid', attemptsLeft: MAX_FAILED_ATTEMPTS - 1 });
  await display.expectSilence();
  await phone.close();
  await display.close();
}));

test('5 erros bloqueiam o aparelho, e o código certo também é recusado durante o bloqueio', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  const wrong = code === '99' ? '98' : '99';
  for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
    phone.send({ type: 'hello', code: wrong });
    assert.equal((await phone.next()).reason, 'invalid');
  }
  phone.send({ type: 'hello', code: wrong });
  const locked = await phone.next();
  assert.equal(locked.reason, 'locked');
  assert.ok(locked.retryAfterMs > 0);

  phone.send({ type: 'hello', code });
  assert.equal((await phone.next()).reason, 'locked');
  await display.expectSilence();
  await phone.close();
  await display.close();
}));

test('código certo pareia: o celular recebe ok e o Display é avisado', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  phone.send({ type: 'hello', code });
  assert.deepEqual(await phone.next(), { type: 'ok', player: 1 });
  assert.deepEqual(await display.next(), { type: 'controller', connected: true, player: 1 });
  await phone.close();
  await display.close();
}));

test('um segundo celular não entra em uma sala ocupada', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const first = await newPhone(url);
  first.send({ type: 'hello', code });
  await first.next();
  await display.next();

  const second = await newPhone(url);
  second.send({ type: 'hello', code });
  assert.deepEqual(await second.next(), { type: 'error', reason: 'occupied' });
  await display.expectSilence();
  await Promise.all([first.close(), second.close(), display.close()]);
}));

test('ping: o celular recebe pong e o Display recebe o sinal; sem parear dá erro', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);

  phone.send({ type: 'ping', t: 5 });
  assert.deepEqual(await phone.next(), { type: 'error', reason: 'not-paired' });

  phone.send({ type: 'hello', code });
  await phone.next();
  await display.next();

  phone.send({ type: 'ping', t: 123.5 });
  assert.deepEqual(await phone.next(), { type: 'pong', t: 123.5 });
  assert.deepEqual(await display.next(), { type: 'ping', player: 1 });

  phone.send({ type: 'ping', t: 'texto' });
  assert.deepEqual(await phone.next(), { type: 'pong', t: 0 });
  await display.next();
  await phone.close();
  await display.close();
}));

test('quando o celular sai, o Display é avisado e a vaga volta a ficar livre', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  phone.send({ type: 'hello', code });
  await phone.next();
  await display.next();

  await phone.close();
  assert.deepEqual(await display.next(), { type: 'controller', connected: false, player: 1 });

  const other = await newPhone(url);
  other.send({ type: 'hello', code });
  assert.deepEqual(await other.next(), { type: 'ok', player: 1 });
  await Promise.all([other.close(), display.close()]);
}));

test('quando o Display sai, o celular é avisado e desconectado, e o código deixa de valer', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  phone.send({ type: 'hello', code });
  await phone.next();
  await display.next();

  await display.close();
  assert.deepEqual(await phone.next(), { type: 'error', reason: 'display-gone' });
  assert.equal((await phone.closed).code, 1001);

  const late = await newPhone(url);
  late.send({ type: 'hello', code });
  assert.equal((await late.next()).reason, 'invalid');
  await late.close();
}));

test('mensagens malformadas ou desconhecidas são ignoradas sem derrubar a conexão', { skip }, () => withServer({}, async (_, url) => {
  const { display, code } = await newDisplay(url);
  const phone = await newPhone(url);
  phone.send('isto não é JSON');
  phone.send('[1,2,3]');
  phone.send('42');
  phone.send({ type: 'comando-que-nao-existe' });
  phone.send({ nada: true });
  phone.send({ type: 'hello', code });
  assert.deepEqual(await phone.next(), { type: 'ok', player: 1 });
  await Promise.all([phone.close(), display.close()]);
}));

test('muitas mensagens inválidas derrubam a conexão', { skip }, () => withServer({}, async (_, url) => {
  const phone = await newPhone(url);
  for (let i = 0; i < 30; i += 1) phone.send('lixo');
  assert.equal((await phone.closed).code, 1008);
}));

test('mensagem acima do limite fecha a conexão com código 1009', { skip }, () => withServer({}, async (_, url) => {
  const phone = await newPhone(url);
  phone.send(JSON.stringify({ type: 'hello', code: 'x'.repeat(5000) }));
  assert.equal((await phone.closed).code, 1009);
}));

test('excesso de mensagens por segundo fecha a conexão com 1008', { skip }, () => withServer({ wsLimits: { maxMessagesPerSecond: 20 } }, async (_, url) => {
  const phone = await newPhone(url);
  for (let i = 0; i < 40; i += 1) phone.send({ type: 'ping', t: i });
  assert.equal((await phone.closed).code, 1008);
}));

test('só um Display por sala: um segundo "display" na mesma conexão é ignorado', { skip }, () => withServer({}, async (_, url) => {
  const { display } = await newDisplay(url);
  display.send({ type: 'display' });
  await display.expectSilence();
  await display.close();
}));

test('sem sala livre o servidor recusa mais um Display', { skip }, () => withServer({}, async (running, url) => {
  const displays = [];
  for (let i = 0; i < 100; i += 1) displays.push((await newDisplay(url)).display);
  const extra = openClient(url);
  await extra.opened;
  extra.send({ type: 'display' });
  assert.deepEqual(await extra.next(), { type: 'error', reason: 'full' });
  await Promise.all([extra.closed, ...displays.map((d) => d.close())]);
}));

function rawGet(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: pathname, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('upgrade', (res, socket) => { socket.destroy(); resolve({ status: res.statusCode, upgraded: true }); });
    req.on('error', reject);
  });
}

test('origem diferente é recusada no WebSocket (403); mesma origem e sem origem passam', () => withServer({}, async (running) => {
  const upgradeHeaders = {
    Connection: 'Upgrade',
    Upgrade: 'websocket',
    'Sec-WebSocket-Version': '13',
    'Sec-WebSocket-Key': Buffer.from('0123456789abcdef').toString('base64'),
  };
  const foreign = await rawGet(running.port, '/ws', { ...upgradeHeaders, Origin: 'http://site-malicioso.example' });
  assert.equal(foreign.status, 403);

  const same = await rawGet(running.port, '/ws', { ...upgradeHeaders, Origin: `http://127.0.0.1:${running.port}` });
  assert.equal(same.status, 101);

  const none = await rawGet(running.port, '/ws', upgradeHeaders);
  assert.equal(none.status, 101);
}));

test('/api/info devolve a porta e a lista de endereços', () => withServer({}, async (running) => {
  const result = await rawGet(running.port, '/api/info');
  assert.equal(result.status, 200);
  assert.match(result.headers['content-type'], /application\/json/);
  const info = JSON.parse(result.body);
  assert.equal(info.port, running.port);
  assert.equal(info.secure, false);
  assert.ok(Array.isArray(info.addresses));
}));

test('arquivos estáticos são servidos', () => withServer({}, async (running) => {
  const page = await rawGet(running.port, '/controller.html');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.match(page.body, /CARRUSH/);

  const missing = await rawGet(running.port, '/nao-existe.js');
  assert.equal(missing.status, 404);
  const wrongPath = await rawGet(running.port, '/outro-ws');
  assert.equal(wrongPath.status, 404);
}));

test('nada fora da pasta servida é entregue (../, %2e%2e e barra invertida)', () => withServer({ root: path.join(projectRoot, 'src') }, async (running) => {
  // Dentro da pasta servida (src/) o arquivo existe; o package.json fica um nível acima.
  assert.equal((await rawGet(running.port, '/main.js')).status, 200);
  for (const attempt of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/..%5Cpackage.json', '/%2e%2e%5Cpackage.json']) {
    const result = await rawGet(running.port, attempt);
    assert.ok([403, 404].includes(result.status), `${attempt} devolveu ${result.status}`);
    assert.doesNotMatch(result.body ?? '', /"name": "carrush"/, `${attempt} vazou o package.json`);
  }
}));

test('funciona também em HTTPS/WSS com certificado autoassinado', { skip: skip || (findOpenSsl() ? false : 'OpenSSL não encontrado') }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carrush-cert-'));
  try {
    const generated = generateCertificate({ dir, addresses: ['192.168.0.10'] });
    assert.equal(generated.ok, true, generated.message);
    const cert = loadCertificate(dir);
    assert.ok(cert?.key && cert?.cert);

    const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // só neste teste: o certificado é autoassinado
    const running = await startServer({ port: 0, host: '127.0.0.1', root: projectRoot, cert });
    try {
      assert.equal(running.secure, true);
      const { display, code } = await newDisplay(`wss://127.0.0.1:${running.port}/ws`);
      assert.match(code, /^\d{2}$/);
      await display.close();
    } finally {
      await running.close();
      if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
