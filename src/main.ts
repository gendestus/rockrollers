import { Game } from './game/game';
import { loadAssets } from './render/assets';

const status = document.getElementById('loading')!;

loadAssets()
  .then((assets) => {
    status.remove();
    const game = new Game(document.getElementById('game') as HTMLCanvasElement, assets);

    // Reproducible launches for testing: /?angle=0&power=1, optionally &skip=8 to jump 8 seconds in, &debug to show colliders.
    const params = new URLSearchParams(location.search);
    if (params.has('debug')) game.toggleDebug();
    if (params.has('angle') && params.has('power')) {
      game.start();
      game.launch({ angleDeg: Number(params.get('angle')), power: Number(params.get('power')) });
      if (params.has('skip')) game.fastForward(Number(params.get('skip')));
    } else if (params.has('play')) {
      game.start();
    }
  })
  .catch((error: Error) => {
    status.textContent = `${error.message}. Run "python tools/build_assets.py" to rebuild the game art.`;
  });
