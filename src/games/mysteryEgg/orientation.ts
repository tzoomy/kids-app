// Mystery Egg scenes keep the canvas at the device's game size (docs/specs/game-shell.md AC-33). The game is landscape-only,
// so a rotate does not change the size; the sync only matters when the screen itself changes (another display).
import Phaser from 'phaser';
import { currentBaseSize } from '../../game/baseSize';

/** Resizes the game canvas to the device's game size when it differs; the scale manager then emits `resize` for the scene to re-fit. */
export function syncGameOrientation(scene: Phaser.Scene): void {
  const want = currentBaseSize();
  if (scene.scale.width === want.width && scene.scale.height === want.height) return;
  scene.scale.setGameSize(want.width, want.height);
  scene.scale.refresh();
}

/** Syncs now and on every window resize or rotation until the scene shuts down. */
export function followOrientation(scene: Phaser.Scene): void {
  const sync = (): void => {
    if (scene.sys.isActive()) syncGameOrientation(scene);
  };
  sync();
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', sync);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    window.removeEventListener('resize', sync);
    window.removeEventListener('orientationchange', sync);
  });
}
