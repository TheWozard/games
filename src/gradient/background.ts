// A Gradient puzzle made in a Web Worker (worker.ts). Making one is quick, but GameScreen2's games
// never make a puzzle on the main thread.
import { inBackground } from '../shared/background';
import { dealt, type Deal, type Game } from './game';

export const dealInBackground = (deal: Deal): Promise<Game> =>
  inBackground(
    () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    deal,
    () => dealt(deal),
  );
