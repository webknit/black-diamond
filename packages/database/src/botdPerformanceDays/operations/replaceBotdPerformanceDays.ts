import type { BotdPerformanceDay } from "@black-diamond/core/botdPerformanceDay";
import { getDatabase } from "../../mongodb.js";

/** Replaces only the replay cache; published botdDays are never modified. */
export async function replaceBotdPerformanceDays(days: BotdPerformanceDay[]): Promise<void> {
  const database = await getDatabase();
  const collection = database.collection<BotdPerformanceDay>("botdPerformanceDays");
  await collection.deleteMany({});
  if (days.length > 0) await collection.insertMany(days);
}
