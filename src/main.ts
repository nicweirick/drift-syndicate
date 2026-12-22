import { GameEngine } from './game/GameEngine';

function boot(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Drift Syndicate: #app mount element not found.');
  }

  const engine = new GameEngine(container);
  engine.start();

  window.addEventListener('beforeunload', () => {
    engine.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
