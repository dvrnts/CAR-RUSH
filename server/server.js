// Servidor local do CARRUSH: entrega o jogo (pasta dist/) e o controle, e encaminha as
// mensagens dos celulares. Uso: npm run build && npm run serve
// Em desenvolvimento o mesmo controle é plugado no Vite (veja server/vitePlugin.js).

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRoomManager } from './rooms.js';
import { createControlServer } from './control.js';
import { loadCertificate } from './certs.js';
import { listLanAddresses } from './network.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function serveStatic(root, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';

  const filePath = path.resolve(root, `.${pathname}`);
  // Impede sair da pasta servida com "../".
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
  });
}

// Sobe o servidor. port: 0 escolhe uma porta livre (usado nos testes).
export function startServer({ port = 4173, host = '0.0.0.0', root, cert = loadCertificate(), wsLimits } = {}) {
  const staticRoot = path.resolve(root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
  const rooms = createRoomManager();
  const control = createControlServer({ rooms, wsLimits });

  const onRequest = (req, res) => {
    if (control.handleRequest(req, res)) return;
    serveStatic(staticRoot, req, res);
  };
  const server = cert ? https.createServer(cert, onRequest) : http.createServer(onRequest);
  // Conexões WebSocket saem da contabilidade do servidor HTTP; guardamos para poder encerrá-las.
  const upgradedSockets = new Set();
  server.on('upgrade', (req, socket, head) => {
    if (!control.isControlPath(req)) {
      socket.destroy();
      return;
    }
    upgradedSockets.add(socket);
    socket.on('close', () => upgradedSockets.delete(socket));
    control.handleUpgrade(req, socket, head);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve({
        server,
        rooms,
        port: address.port,
        secure: Boolean(cert),
        root: staticRoot,
        close: () => new Promise((done) => {
          for (const socket of upgradedSockets) socket.destroy();
          server.closeAllConnections?.();
          server.close(() => done());
        }),
      });
    });
  });
}

// Execução direta: node server/server.js
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT) || 4173;
  const root = process.env.SERVE_DIR;
  try {
    const running = await startServer({ port, root });
    const scheme = running.secure ? 'https' : 'http';
    console.log(`CARRUSH em ${scheme}://localhost:${running.port}/  (servindo ${running.root})`);
    for (const address of listLanAddresses()) {
      console.log(`  Controle no celular: ${scheme}://${address}:${running.port}/controller.html`);
    }
    if (!running.secure) {
      console.log('Aviso: sem certificado HTTPS. O pareamento funciona, mas os sensores do celular não (rode: npm run cert).');
    }
    console.log('Se o celular não conseguir abrir o endereço, libere a porta no firewall do computador.');
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `A porta ${port} já está em uso (use PORT=outra).` : error);
    process.exit(1);
  }
}
