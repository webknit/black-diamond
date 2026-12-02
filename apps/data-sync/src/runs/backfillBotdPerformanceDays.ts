import { syncBotdPerformanceDays } from "../sync/botdPerformanceDays/syncBotdPerformanceDays";

export async function runBotdPerformanceDaysBackfill(): Promise<void> {
  await syncBotdPerformanceDays();
}
