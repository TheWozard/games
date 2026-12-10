// Starts an Orbs run off the main thread. Message in: a Deal; out: the Game it starts.
import { dealt, type Deal } from './game';

self.onmessage = (e: MessageEvent<Deal>) => {
  self.postMessage(dealt(e.data));
};
