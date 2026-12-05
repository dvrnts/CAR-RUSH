// Pluga o controle por celular no servidor do Vite (dev e preview), para que um único
// comando (npm run dev) sirva o jogo, o controle e o WebSocket na mesma origem.
import { createRoomManager } from './rooms.js';
import { createControlServer } from './control.js';

export function controlServerPlugin() {
  const control = createControlServer({ rooms: createRoomManager() });

  function attach(server) {
    server.middlewares.use((req, res, next) => {
      if (!control.handleRequest(req, res)) next();
    });
    // O HMR do Vite também usa WebSocket nesta porta, mas só reage ao seu próprio protocolo;
    // aqui tratamos somente o caminho /ws.
    server.httpServer?.on('upgrade', (req, socket, head) => {
      if (control.isControlPath(req)) control.handleUpgrade(req, socket, head);
    });
  }

  return { name: 'carrush-control', configureServer: attach, configurePreviewServer: attach };
}
