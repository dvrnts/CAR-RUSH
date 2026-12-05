// Endereço do WebSocket do servidor local, na mesma origem da página (ws:// ou wss://).
export function defaultWsUrl() {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}/ws`;
}
