import { botdStrategies, getBettableMinimumOdds, getBotdReferenceOdd, matchesBotdStrategy } from "@black-diamond/core/strategies";
import { getUkDateKey } from "@black-diamond/core/time";
import type { BotdDayFixture } from "@black-diamond/core/botdDay";
import { upsertBotdDays } from "@black-diamond/database/botdDays";
import { getFixturesBetweenDates, getUpcomingFixtures } from "@black-diamond/database/fixtures";
import { getFixtureOddsForFixtures } from "@black-diamond/database/fixtureOdds";
import { getFixtureStatsSnapshots } from "@black-diamond/database/fixtureStatsSnapshots";
import { getLeaguesByIds } from "@black-diamond/database/leagues";
import { getLeagueStats } from "@black-diamond/database/leagueStats";
import { getStrategyPerformanceSeasonTotals } from "@black-diamond/database/strategyPerformances";

const fixtureBatchSize = 100;
const emergingMinimumBets = 5;

function splitIntoBatches<T>(values: T[]): T[][] {
  return Array.from({ length: Math.ceil(values.length / fixtureBatchSize) }, (_, index) =>
    values.slice(index * fixtureBatchSize, (index + 1) * fixtureBatchSize),
  );
}

function getNextDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/**
 * Precompute BotD candidates for the next seven days, including every fixture
 * on the current UK date after it has kicked off. This preserves today's
 * selections and results instead of dropping them on the next scheduled run.
 */
export async function syncBotdFixtures(now = new Date()): Promise<void> {
  const today = getUkDateKey(now);
  const [upcoming, todaysFixtures] = await Promise.all([
    getUpcomingFixtures(now, 7),
    getFixturesBetweenDates(today, getNextDateKey(today)),
  ]);
  const fixturesById = new Map(
    [...upcoming, ...todaysFixtures]
      .filter((fixture) => getUkDateKey(new Date(fixture.fixture.timestamp * 1000)) === today || fixture.fixture.timestamp > now.getTime() / 1000)
      .map((fixture) => [fixture.fixture.id, fixture]),
  );
  const fixtures = [...fixturesById.values()];
  const performanceSummaries = await getStrategyPerformanceSeasonTotals(botdStrategies.map((strategy) => strategy.id));
  const performanceByStrategyId = new Map(performanceSummaries.map((summary) => [summary.strategyId, summary]));
  const fixtureDates = [...new Set(fixtures.map((fixture) => getUkDateKey(new Date(fixture.fixture.timestamp * 1000))))];
  const matchesByDate = new Map<string, BotdDayFixture[]>(fixtureDates.map((fixtureDate) => [fixtureDate, []]));
  const leagueStats = await getLeagueStats([...new Set(fixtures.map((fixture) => fixture.league.id))]);
  const leagueStatsById = new Map(leagueStats.map((stats) => [stats.league.id, {
    fixturesPlayed: stats.fixturesPlayed,
    over1_5Percentage: stats.over1_5.percentage,
    over2_5Percentage: stats.over2_5.percentage,
    bttsPercentage: stats.btts.percentage,
  }]));

  for (const batch of splitIntoBatches(fixtures)) {
    const fixtureIds = batch.map((fixture) => fixture.fixture.id);
    const [snapshots, odds, leagues] = await Promise.all([
      getFixtureStatsSnapshots(fixtureIds),
      getFixtureOddsForFixtures(fixtureIds),
      getLeaguesByIds([...new Set(batch.map((fixture) => fixture.league.id))]),
    ]);
    const snapshotsByFixtureId = new Map(snapshots.map((snapshot) => [snapshot.fixtureId, snapshot]));
    const oddsByFixtureId = new Map(odds.map((fixtureOdds) => [fixtureOdds.fixtureId, fixtureOdds]));
    const leaguesById = new Map(leagues.map((league) => [league.league.id, league]));

    for (const fixture of batch) {
      const snapshot = snapshotsByFixtureId.get(fixture.fixture.id);
      if (!snapshot) continue;
      const matchingStrategies = botdStrategies.flatMap((strategy) => {
        const league = performanceByStrategyId.get(strategy.id)?.leaguePerformances.find((item) => item.leagueId === fixture.league.id);
        if (!league || !matchesBotdStrategy(snapshot, leagueStatsById.get(fixture.league.id), strategy)) return [];
		const totals = league?.bettablePerformance ?? { bets: 0, wins: 0, losses: 0, profit: 0 };
        if (totals.bets < emergingMinimumBets || totals.profit <= 0) return [];
        const tier: "emerging" | "lowConfidence" | "eligible" | "strong" | "highConfidence" = totals.bets >= 100
          ? "highConfidence"
          : totals.bets >= 50
            ? "strong"
            : totals.bets >= 30
              ? "eligible"
              : totals.bets >= 20
                ? "lowConfidence"
                : "emerging";
        return [{ strategy, tier, totals }];
      });
      const matches = matchingStrategies.flatMap(({ strategy, tier, totals }) => {
        const referenceOdd = getBotdReferenceOdd(oddsByFixtureId.get(fixture.fixture.id)?.odds ?? [], strategy.market);
        if (referenceOdd === null || referenceOdd < getBettableMinimumOdds(strategy.market)) return [];
        return [{ strategyId: strategy.id, referenceOdd, tier, leaguePerformance: totals }];
      });
      if (matches.length === 0) continue;
      const fixtureDate = getUkDateKey(new Date(fixture.fixture.timestamp * 1000));
      matchesByDate.get(fixtureDate)?.push({
        fixtureId: fixture.fixture.id,
        leagueId: fixture.league.id,
        matches,
        hasLeagueTable: leaguesById.get(fixture.league.id)?.league.type !== "Cup",
      });
    }
  }

  await upsertBotdDays(fixtureDates.map((fixtureDate) => ({
    fixtureDate,
    fixtures: matchesByDate.get(fixtureDate) ?? [],
    updatedAt: now.toISOString(),
  })));
}
