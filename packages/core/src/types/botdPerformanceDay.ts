import type { BotdDay } from "./botdDay.js";

/** A cached historical replay of the current BOTD strategy catalogue. */
export type BotdPerformanceDay = BotdDay & {
  strategyVersion: string;
  replayedAt: string;
};
