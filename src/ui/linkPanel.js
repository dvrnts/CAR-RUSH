// Painel do menu que mostra o código de pareamento e o estado do controle.
// Só mexe no DOM; os dados chegam de net/displayLink.js.

const STATUS_TEXT = {
  connecting: 'Conectando ao servidor…',
  offline: 'Sem servidor local. O controle por celular não está disponível.',
  waiting: 'Aguardando o controle…',
  connected: 'Controle conectado (P1)',
};

export function createLinkPanel(root) {
  const codeEl = root.querySelector('#link-code');
  const statusEl = root.querySelector('#link-status');
  const urlEl = root.querySelector('#link-url');
  const signalEl = root.querySelector('#link-signal');

  let online = false;
  let hasCode = false;
  let controllerConnected = false;
  let signals = 0;

  function render() {
    codeEl.textContent = hasCode ? codeEl.dataset.code : '--';
    root.classList.toggle('is-connected', controllerConnected);
    root.classList.toggle('is-offline', !online && !hasCode);
    let key = 'connecting';
    if (controllerConnected) key = 'connected';
    else if (hasCode) key = 'waiting';
    else if (!online) key = root.dataset.state === 'connecting' ? 'connecting' : 'offline';
    statusEl.textContent = STATUS_TEXT[key];
    signalEl.hidden = !controllerConnected || signals === 0;
    signalEl.textContent = `Sinais recebidos: ${signals}`;
  }

  return {
    setStatus(status) {
      root.dataset.state = status;
      online = status === 'online';
      render();
    },
    setCode(code) {
      hasCode = code !== null;
      codeEl.dataset.code = code ?? '';
      if (!hasCode) {
        controllerConnected = false;
        signals = 0;
      }
      render();
    },
    setController({ connected }) {
      controllerConnected = connected;
      if (!connected) signals = 0;
      render();
    },
    signal() {
      signals += 1;
      render();
    },
    setUrl(url) {
      urlEl.textContent = url ? `No celular, abra: ${url}` : '';
      urlEl.hidden = !url;
    },
  };
}
