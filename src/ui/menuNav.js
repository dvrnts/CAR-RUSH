const COMMANDS = new Set(['up', 'down', 'left', 'right', 'confirm', 'back', 'pause', 'home']);

export function createMenuNav({ mainMenu, pauseMenu, resultsMenu, onPause, onHome } = {}) {
  function activeRoot() {
    if (resultsMenu && !resultsMenu.hidden) return resultsMenu;
    if (pauseMenu && !pauseMenu.hidden) return pauseMenu;
    if (mainMenu && !mainMenu.hidden) return mainMenu.querySelector('.menu-step:not([hidden])');
    return null;
  }

  function buttons(root = activeRoot()) {
    if (!root) return [];
    return [...root.querySelectorAll('button:not(:disabled)')].filter((button) => {
      const style = getComputedStyle(button);
      return style.display !== 'none' && style.visibility !== 'hidden' && button.getClientRects().length > 0;
    });
  }

  function focusFirst() {
    const list = buttons();
    (list.find((button) => button.matches('.is-featured, .pause-primary, .role-display, .primary-action')) ?? list[0])?.focus();
  }

  function handle(command) {
    if (!COMMANDS.has(command)) return false;
    const root = activeRoot();
    if (command === 'pause') {
      onPause?.();
      return true;
    }
    if (command === 'home') {
      onHome?.();
      return true;
    }
    if (!root) return false;

    if (command === 'back') {
      if (root === pauseMenu) pauseMenu.querySelector('#resume-button')?.click();
      else if (root === resultsMenu) resultsMenu.querySelector('#results-menu-button')?.click();
      else root.querySelector('[data-back]')?.click();
      return true;
    }
    if (command === 'confirm') {
      const list = buttons(root);
      const focused = list.includes(document.activeElement) ? document.activeElement : list[0];
      focused?.click();
      return Boolean(focused);
    }

    const list = buttons(root);
    if (!list.length) return false;
    const current = list.indexOf(document.activeElement);
    const forward = command === 'down' || command === 'right';
    const step = forward ? 1 : -1;
    const next = current < 0 ? (forward ? 0 : list.length - 1) : (current + step + list.length) % list.length;
    list[next].focus();
    return true;
  }

  function onKeyDown(event) {
    const map = {
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
      Enter: 'confirm', Space: 'confirm', Escape: 'back',
    };
    if (event.code === 'KeyP') {
      if (!mainMenu.hidden || !pauseMenu.hidden || !resultsMenu.hidden) return;
      event.preventDefault();
      handle('pause');
      return;
    }
    const command = map[event.code];
    if (!command || !activeRoot()) return;
    event.preventDefault();
    handle(command);
  }

  document.addEventListener('keydown', onKeyDown);
  return {
    handle,
    focusFirst,
    dispose() { document.removeEventListener('keydown', onKeyDown); },
  };
}
