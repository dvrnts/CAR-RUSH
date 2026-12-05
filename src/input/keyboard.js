const keyMap = {
  forward: ['ArrowUp', 'KeyW'],
  reverse: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
};

export function createKeyboardInput() {
  const pressed = new Set();
  const onDown = (event) => {
    if (event.defaultPrevented) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    pressed.add(event.code);
  };
  const onUp = (event) => pressed.delete(event.code);
  const onBlur = () => pressed.clear();
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);

  const any = (keys) => keys.some((key) => pressed.has(key));
  return {
    read() {
      return {
        throttle: Number(any(keyMap.forward)) - Number(any(keyMap.reverse)),
        // No Three.js, yaw positivo vira à direita; A precisa produzir yaw negativo.
        steer: Number(any(keyMap.right)) - Number(any(keyMap.left)),
        drift: pressed.has('Space'),
        reset: pressed.has('KeyR'),
        pause: pressed.has('Escape') || pressed.has('KeyP'),
      };
    },
    dispose() {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      pressed.clear();
    },
  };
}
