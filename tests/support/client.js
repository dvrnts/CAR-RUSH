// Cliente de teste: abre um WebSocket e guarda as mensagens recebidas numa fila.
export function openClient(url) {
  const ws = new WebSocket(url);
  const queue = [];
  const waiters = [];
  let closeInfo = null;

  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const waiter = waiters.shift();
    if (waiter) waiter.resolve(message);
    else queue.push(message);
  });
  const closed = new Promise((resolve) => {
    ws.addEventListener('close', (event) => {
      closeInfo = { code: event.code };
      for (const waiter of waiters.splice(0)) waiter.reject(new Error('conexão fechada antes da mensagem'));
      resolve(closeInfo);
    });
  });
  const opened = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', () => reject(new Error('falha ao conectar')));
  });

  return {
    ws,
    opened,
    closed,
    send(message) { ws.send(typeof message === 'string' ? message : JSON.stringify(message)); },
    // Próxima mensagem (espera até 2 s).
    next() {
      if (queue.length) return Promise.resolve(queue.shift());
      return new Promise((resolve, reject) => {
        const waiter = { resolve: (m) => { clearTimeout(timer); resolve(m); }, reject };
        const timer = setTimeout(() => {
          waiters.splice(waiters.indexOf(waiter), 1);
          reject(new Error('tempo esgotado esperando mensagem'));
        }, 2000);
        waiters.push(waiter);
      });
    },
    // Garante que nenhuma mensagem chega nos próximos ms.
    async expectSilence(ms = 150) {
      await new Promise((resolve) => setTimeout(resolve, ms));
      if (queue.length) throw new Error(`mensagem inesperada: ${JSON.stringify(queue[0])}`);
    },
    close() { ws.close(); return closed; },
  };
}
