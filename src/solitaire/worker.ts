// Deals a Klondike, FreeCell or Spider game off the main thread, so the page stays responsive (and its
// spinner turns) while the solver checks the deal. Message in: a Message; out: the Game it deals.
import { dealt, type Message } from './background';

self.onmessage = (e: MessageEvent<Message>) => {
  self.postMessage(dealt(e.data));
};
