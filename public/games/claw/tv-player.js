// Loaded only in the TV's game frames, after the original game script.
(() => {
  const game = Number(document.currentScript.dataset.game);
  // Keep keyboard focus in the shared TV while the game updates its own UI.
  document.body.inert = true;
  const style = document.createElement('style');
  style.textContent = `
    html,body { margin:0; padding:0; overflow:hidden; background:#030b13 }
    body * { visibility:hidden }
    main, .arena, .track { position:static; overflow:visible; transform:none }
    canvas#game { visibility:visible; position:fixed; inset:0; width:100%; height:100%;
      max-height:none; object-fit:contain; background:transparent }
  `;
  document.head.append(style);
  window.tvGame = {
    run() {
      if (game === 1) return begin();
      if (game === 2) {
        $('mode').value = 'duo';
        $('bluePower').value = 'jump';
        $('coralPower').value = 'jump';
      } else {
        $('character').value = 'knight';
        $('difficulty').value = 'normal';
      }
      start();
    },
    hold(stop) {
      if (stop && state === 'playing') pause();
      else if (!stop && state === 'paused') {
        if (game === 1) start.click();
        else pause();
      }
    },
    input(held, action) {
      if (state !== 'playing') return;
      keys.clear();
      for (const key of held) keys.add(key);
      if (game === 4) {
        keys.add('Space');
        if (action) ability();
      } else if (game === 1 && action) activateAbility();
    },
    read() {
      const info = game === 1 ? Math.floor(elapsed) + 's · ' + lives + ' lives · ' + collected + ' coins'
        : game === 2 ? 'Lab ' + (stage + 1) + '/8 · ' + (keyFound ? 'Key found' : 'Find key')
        : 'Floor ' + floor + ' · ' + player.hp + ' HP · Lv ' + heroLevel;
      return { state, info, elapsed };
    }
  };
})();
