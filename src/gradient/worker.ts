// Makes a Gradient puzzle off the main thread. Message in: a Deal; out: the Game it makes.
import { dealt, type Deal } from './game';

self.onmessage = (e: MessageEvent<Deal>) => {
  self.postMessage(dealt(e.data));
};
