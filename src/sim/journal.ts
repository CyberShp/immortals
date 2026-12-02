import { CONFIG } from './config';
import type { World } from './world';

export function log(w: World, text: string) {
  w.logs.push(
    `第${Math.max(1, Math.ceil(w.tick / CONFIG.stepsPerRound))}季 · ${text}`,
  );
  w.logs = w.logs.slice(-CONFIG.logLimit);
}
