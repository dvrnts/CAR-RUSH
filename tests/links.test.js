// Testa os módulos de cliente (Display e celular) contra o servidor de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/server.js';
import { createDisplayLink } from '../src/net/displayLink.js';
import { createControllerLink } from '../src/controller/link.js';
import { nextRetryDelay } from '../src/net/reconnect.js';
import { buildControllerUrl } from '../src/net/lanInfo.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skip = typeof WebSocket === 'function' ? false : 'precisa de Node 22+ (WebSocket global)';

// Espera até a condição ficar verdadeira (ou falha após o tempo limite).
async function until(condition, label, timeoutMs = 3000) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error(`tempo esgotado: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

test('espera entre reconexões: 1 s, 2 s, 4 s e depois 5 s', () => {
  assert.deepEqual([0, 1, 2, 3, 10].map(nextRetryDelay), [1000, 2000, 4000, 5000, 5000]);
});

test('endereço do controle: usa a origem da página na rede, ou o IP da máquina quando está em localhost', () => {
  const info = { addresses: ['192.168.0.10', '10.0.0.5'], port: 5173, secure: true };
  assert.equal(
    buildControllerUrl({ location: { hostname: 'localhost', origin: 'https://localhost:5173' }, info }),
    'https://192.168.0.10:5173/controller.html',
  );
  assert.equal(
    buildControllerUrl({ location: { hostname: '127.0.0.1', origin: 'http://127.0.0.1:5173' }, info: { ...info, secure: false } }),
    'http://192.168.0.10:5173/controller.html',
  );
  assert.equal(
    buildControllerUrl({ location: { hostname: '192.168.0.10', origin: 'https://192.168.0.10:5173' }, info: null }),
    'https://192.168.0.10:5173/controller.html',
  );
  assert.equal(buildControllerUrl({ location: { hostname: 'localhost', origin: 'http://localhost:5173' }, info: { addresses: [] } }), null);
  assert.equal(buildControllerUrl({ location: { hostname: 'localhost', origin: 'http://localhost:5173' }, info: null }), null);
});

test('fluxo completo entre os módulos do Display e do celular', { skip }, async () => {
  const running = await startServer({ port: 0, host: '127.0.0.1', root: projectRoot, cert: null });
  const url = `ws://127.0.0.1:${running.port}/ws`;
  const display = { status: null, code: null, controller: null, signals: 0 };
  const phone = { status: null, paired: null, errors: [], pongs: [], lost: 0 };

  const displayLink = createDisplayLink({
    url,
    onStatus: (s) => { display.status = s; },
    onRoom: (c) => { display.code = c; },
    onController: (c) => { display.controller = c; },
    onSignal: () => { display.signals += 1; },
  });
  const phoneLink = createControllerLink({
    url,
    onStatus: (s) => { phone.status = s; },
    onPaired: (p) => { phone.paired = p; },
    onError: (e) => phone.errors.push(e),
    onPong: (ms) => phone.pongs.push(ms),
    onLost: () => { phone.lost += 1; },
  });

  try {
    await until(() => display.status === 'online' && /^\d{2}$/.test(display.code ?? ''), 'Display recebe o código');
    await until(() => phone.status === 'online', 'celular conecta');

    phoneLink.pair(display.code === '99' ? '98' : '99');
    await until(() => phone.errors.length === 1, 'erro de código');
    assert.equal(phone.errors[0].reason, 'invalid');
    assert.equal(phone.errors[0].attemptsLeft, 4);
    assert.equal(phoneLink.ping(), false); // ainda não pareado

    phoneLink.pair(display.code);
    await until(() => phone.paired !== null, 'pareamento');
    assert.deepEqual(phone.paired, { player: 1 });
    await until(() => display.controller?.connected === true, 'Display vê o controle');

    assert.equal(phoneLink.ping(), true);
    await until(() => phone.pongs.length === 1 && display.signals === 1, 'pong e sinal');
    assert.ok(phone.pongs[0] >= 0 && phone.pongs[0] < 1000);

    // Sair pelo botão "Desconectar": o Display é avisado e o celular volta a poder parear.
    phoneLink.disconnect();
    await until(() => display.controller?.connected === false, 'Display vê a saída');
    assert.equal(phone.lost, 0); // saída voluntária não conta como queda
    await until(() => phone.status === 'online', 'celular reconecta');
    phone.paired = null;
    phoneLink.pair(display.code);
    await until(() => phone.paired !== null, 'novo pareamento');
  } finally {
    phoneLink.dispose();
    displayLink.dispose();
    await running.close();
  }
});

test('se o servidor cair, o Display fica offline, perde o código e volta sozinho com um novo', { skip }, async () => {
  let running = await startServer({ port: 0, host: '127.0.0.1', root: projectRoot, cert: null });
  const port = running.port;
  const events = [];
  const display = { status: null, code: null };
  const displayLink = createDisplayLink({
    url: `ws://127.0.0.1:${port}/ws`,
    onStatus: (s) => { display.status = s; events.push(s); },
    onRoom: (c) => { display.code = c; },
  });
  try {
    await until(() => display.status === 'online', 'online');
    await running.close();
    await until(() => display.status === 'offline' && display.code === null, 'offline sem código');
    running = await startServer({ port, host: '127.0.0.1', root: projectRoot, cert: null });
    await until(() => display.status === 'online' && display.code !== null, 'reconexão', 6000);
  } finally {
    displayLink.dispose();
    await running.close();
  }
});

test('o celular avisa a queda quando o servidor some depois de pareado', { skip }, async () => {
  const running = await startServer({ port: 0, host: '127.0.0.1', root: projectRoot, cert: null });
  const url = `ws://127.0.0.1:${running.port}/ws`;
  let code = null;
  const phone = { paired: false, lost: 0 };
  const displayLink = createDisplayLink({ url, onRoom: (c) => { code = c; } });
  const phoneLink = createControllerLink({ url, onPaired: () => { phone.paired = true; }, onLost: () => { phone.lost += 1; } });
  try {
    await until(() => code !== null, 'código');
    await new Promise((resolve) => setTimeout(resolve, 100));
    phoneLink.pair(code);
    await until(() => phone.paired, 'pareado');
    await running.close();
    await until(() => phone.lost === 1, 'queda avisada');
  } finally {
    phoneLink.dispose();
    displayLink.dispose();
    await running.close().catch(() => {});
  }
});
