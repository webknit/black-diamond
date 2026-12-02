import type { BotdPerformanceDay } from "@black-diamond/core/botdPerformanceDay";
import { getDatabase } from "../../mongodb.js";

export async function getBotdPerformanceDays(): Promise<BotdPerformanceDay[]> {
  return (await getDatabase())
    .collection<BotdPerformanceDay>("botdPerformanceDays")
    .find({})
    .sort({ fixtureDate: 1 })
    .toArray();
}
