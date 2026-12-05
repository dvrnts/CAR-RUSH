const NEUTRAL = Object.freeze({ steer: 0, throttle: 0, drift: false, pause: false, reset: false });

// Zera os comandos se a conexão parar de atualizar, para o kart nunca ficar acelerando preso.
export function createRemoteInput({ now = () => performance.now(), timeoutMs = 500 } = {}) {
  let controls = NEUTRAL;
  let receivedAt = -Infinity;
  return {
    set(next) {
      controls = next ? { ...NEUTRAL, ...next } : NEUTRAL;
      receivedAt = next ? now() : -Infinity;
    },
    read() { return now() - receivedAt <= timeoutMs ? controls : NEUTRAL; },
    dispose() { controls = NEUTRAL; receivedAt = -Infinity; },
  };
}
