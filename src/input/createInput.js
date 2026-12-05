import { createKeyboardInput } from './keyboard.js';

const NEUTRAL_CONTROLS = { steer: 0, throttle: 0, drift: false, pause: false, reset: false };

export function createInput(remoteInput) {
  const keyboard = createKeyboardInput();

  return {
    read() {
      const local = keyboard.read();
      const remote = remoteInput?.read() ?? NEUTRAL_CONTROLS;
      return {
        throttle: Math.max(-1, Math.min(1, remote.throttle + local.throttle)),
        steer: Math.max(-1, Math.min(1, remote.steer + local.steer)),
        drift: remote.drift || local.drift,
        pause: remote.pause || local.pause,
        reset: remote.reset || local.reset,
      };
    },
    dispose() {
      keyboard.dispose();
      remoteInput?.dispose?.();
    },
  };
}
