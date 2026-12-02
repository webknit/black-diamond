import { createHash } from "node:crypto";
import { botdStrategies, getBettableMinimumOdds, getBotdReferenceOdd, getBotdStrategyEvidenceScope, matchesBotdStrategy } from "@black-diamond/core/strategies";
import type { BotdPerformanceDay } from "@black-diamond/core/botdPerformanceDay";
import { getBotdDays } from "@black-diamond/database/botdDays";
import { replaceBotdPerformanceDays } from "@black-diamond/database/botdPerformanceDays";
import { getFixturesByIds } from "@black-diamond/database/fixtures";
import { getFixtureOddsForFixtures } from "@black-diamond/database/fixtureOdds";
import { getFixtureStatsSnapshots } from "@black-diamond/database/fixtureStatsSnapshots";
import { getStrategyPerformanceSeasonTotals } from "@black-diamond/database/strategyPerformances";

function getTier(bets: number): "emerging" | "lowConfidence" | "eligible" | "strong" | "highConfidence" {
  return bets >= 100 ? "highConfidence" : bets >= 50 ? "strong" : bets >= 30 ? "eligible" : bets >= 20 ? "lowConfidence" : "emerging";
}

/**
 * Builds the performance-only cache from the current team-filtered strategy
 * catalogue. League-rate candidates remain from the published slate because
 * their eligibility depends on a running, point-in-time league accumulator.
 * Published botdDays are deliberately read-only.
 */
export async function syncBotdPerformanceDays(): Promise<number> {
  const publishedDays = await getBotdDays();
  const fixtureIds = [...new Set(publishedDays.flatMap((day) => day.fixtures.map((fixture) => fixture.fixtureId)))];
  const [fixtures, snapshots, odds, summaries] = await Promise.all([
    getFixturesByIds(fixtureIds),
    getFixtureStatsSnapshots(fixtureIds),
    getFixtureOddsForFixtures(fixtureIds),
    getStrategyPerformanceSeasonTotals(botdStrategies.map((strategy) => strategy.id)),
  ]);
  const fixtureById = new Map(fixtures.map((fixture) => [fixture.fixture.id, fixture]));
  const snapshotByFixtureId = new Map(snapshots.map((snapshot) => [snapshot.fixtureId, snapshot]));
  const oddsByFixtureId = new Map(odds.map((fixtureOdds) => [fixtureOdds.fixtureId, fixtureOdds]));
  const summaryByStrategyId = new Map(summaries.map((summary) => [summary.strategyId, summary]));
  const strategyVersion = createHash("sha256")
    .update(botdStrategies.map((strategy) => strategy.id).join("|"))
    .digest("hex")
    .slice(0, 16);
  const replayedAt = new Date().toISOString();

  const replayDays: BotdPerformanceDay[] = publishedDays.map((day) => ({
    ...day,
    strategyVersion,
    replayedAt,
    fixtures: day.fixtures.map((dayFixture) => {
      const fixture = fixtureById.get(dayFixture.fixtureId);
      const snapshot = snapshotByFixtureId.get(dayFixture.fixtureId);
      const fixtureOdds = oddsByFixtureId.get(dayFixture.fixtureId);
      if (!fixture || !snapshot || !fixtureOdds) return dayFixture;
      const currentMatches = botdStrategies
        .filter((strategy) => getBotdStrategyEvidenceScope(strategy) === "teamFiltered")
        .flatMap((strategy) => {
          const leaguePerformance = summaryByStrategyId.get(strategy.id)?.leaguePerformances
            .find((item) => item.leagueId === fixture.league.id)?.bettablePerformance;
          const referenceOdd = getBotdReferenceOdd(fixtureOdds.odds, strategy.market);
          if (!leaguePerformance || leaguePerformance.bets < 5 || leaguePerformance.profit <= 0 || referenceOdd === null || referenceOdd < getBettableMinimumOdds(strategy.market) || !matchesBotdStrategy(snapshot, undefined, strategy)) return [];
          return [{ strategyId: strategy.id, referenceOdd, tier: getTier(leaguePerformance.bets), leaguePerformance }];
        });
      const matchesByStrategyId = new Map(dayFixture.matches.map((match) => [match.strategyId, match]));
      for (const match of currentMatches) matchesByStrategyId.set(match.strategyId, match);
      return { ...dayFixture, matches: [...matchesByStrategyId.values()] };
    }),
  }));
  await replaceBotdPerformanceDays(replayDays);
  return replayDays.length;
}
