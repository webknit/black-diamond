import { createHash } from "node:crypto";
import { botdStrategies, getBettableMinimumOdds, getBotdReferenceOdd, matchesBotdStrategy, type BotdMarket } from "@black-diamond/core/strategies";
import type { BotdDay, BotdDayFixture } from "@black-diamond/core/botdDay";
import type { BotdPerformanceDay } from "@black-diamond/core/botdPerformanceDay";
import type { Fixture } from "@black-diamond/core/fixture";
import type { FixtureOdds } from "@black-diamond/core/fixtureOdds";
import type { FixtureStatsSnapshot } from "@black-diamond/core/fixtureStatsSnapshot";
import { getBotdDays } from "@black-diamond/database/botdDays";
import { replaceBotdPerformanceDays } from "@black-diamond/database/botdPerformanceDays";
import { getFixturesByIds, getFixturesForLeagueSeasons } from "@black-diamond/database/fixtures";
import { getFixtureOddsForFixtures } from "@black-diamond/database/fixtureOdds";
import { getFixtureStatsSnapshots } from "@black-diamond/database/fixtureStatsSnapshots";

const completedStatuses = new Set(["FT", "AET", "PEN"]);
type Totals = { bets: number; wins: number; losses: number; profit: number };
type LeagueTotals = { fixturesPlayed: number; over1_5: number; over2_5: number; btts: number };

function tier(bets: number): "emerging" | "lowConfidence" | "eligible" | "strong" | "highConfidence" {
  return bets >= 100 ? "highConfidence" : bets >= 50 ? "strong" : bets >= 30 ? "eligible" : bets >= 20 ? "lowConfidence" : "emerging";
}
function didWin(market: BotdMarket, fixture: Fixture): boolean | null {
  if (!completedStatuses.has(fixture.fixture.status.short) || fixture.goals.home === null || fixture.goals.away === null) return null;
  const goals = fixture.goals.home + fixture.goals.away;
  return market === "over2_5" ? goals > 2 : market === "over3_5" ? goals > 3 : market === "over1_5" ? goals > 1 : market === "over0_5" ? goals > 0 : market === "under3_5" ? goals < 4 : market === "under2_5" ? goals < 3 : market === "under1_5" ? goals < 2 : market === "btts" ? fixture.goals.home > 0 && fixture.goals.away > 0 : fixture.goals.home === 0 || fixture.goals.away === 0;
}
function leagueKey(fixture: Fixture) { return `${fixture.league.id}:${fixture.league.season}`; }
function strategyKey(fixture: Fixture, strategyId: string) { return `${leagueKey(fixture)}:${strategyId}`; }
function emptyLeagueTotals(): LeagueTotals { return { fixturesPlayed: 0, over1_5: 0, over2_5: 0, btts: 0 }; }
function leagueContext(totals: LeagueTotals) {
  const percentage = (count: number) => totals.fixturesPlayed === 0 ? 0 : count / totals.fixturesPlayed * 100;
  return { fixturesPlayed: totals.fixturesPlayed, over1_5Percentage: percentage(totals.over1_5), over2_5Percentage: percentage(totals.over2_5), bttsPercentage: percentage(totals.btts) };
}
function addLeagueResult(totals: LeagueTotals, fixture: Fixture) {
  if (didWin("over0_5", fixture) === null) return;
  const goals = fixture.goals.home! + fixture.goals.away!;
  totals.fixturesPlayed++;
  if (goals > 1) totals.over1_5++;
  if (goals > 2) totals.over2_5++;
  if (fixture.goals.home! > 0 && fixture.goals.away! > 0) totals.btts++;
}

/** Replays kickoff groups atomically, so no fixture can observe its own result. */
export function buildBotdPerformanceReplay(
  publishedDays: BotdDay[], fixtures: Fixture[], snapshots: FixtureStatsSnapshot[], odds: FixtureOdds[], replayedAt = new Date().toISOString(),
): BotdPerformanceDay[] {
  const targets = new Map<number, Array<{ day: BotdDay; fixture: BotdDayFixture }>>();
  for (const day of publishedDays) for (const fixture of day.fixtures) targets.set(fixture.fixtureId, [...(targets.get(fixture.fixtureId) ?? []), { day, fixture }]);
  const snapshotById = new Map(snapshots.map((item) => [item.fixtureId, item]));
  const oddsById = new Map(odds.map((item) => [item.fixtureId, item]));
  const histories = new Map<string, Totals>();
  const leagues = new Map<string, LeagueTotals>();
  const replayFixtures = new Map<number, BotdDayFixture>();
  const groups = new Map<number, Fixture[]>();
  for (const fixture of fixtures) groups.set(fixture.fixture.timestamp, [...(groups.get(fixture.fixture.timestamp) ?? []), fixture]);

  for (const [, group] of [...groups.entries()].sort(([left], [right]) => left - right)) {
    const evaluated: Array<{ fixture: Fixture; strategyId: string; market: BotdMarket; odd: number }> = [];
    for (const fixture of group) {
      const snapshot = snapshotById.get(fixture.fixture.id);
      const fixtureOdds = oddsById.get(fixture.fixture.id);
      if (!snapshot || !fixtureOdds) continue;
      const context = leagueContext(leagues.get(leagueKey(fixture)) ?? emptyLeagueTotals());
      const targetEntries = targets.get(fixture.fixture.id);
      const matches: BotdDayFixture["matches"] = [];
      for (const strategy of botdStrategies) {
        const odd = getBotdReferenceOdd(fixtureOdds.odds, strategy.market);
        if (odd === null || odd < getBettableMinimumOdds(strategy.market) || !matchesBotdStrategy(snapshot, context, strategy)) continue;
        evaluated.push({ fixture, strategyId: strategy.id, market: strategy.market, odd });
        const previous = histories.get(strategyKey(fixture, strategy.id)) ?? { bets: 0, wins: 0, losses: 0, profit: 0 };
        if (targetEntries && previous.bets >= 5 && previous.profit > 0) matches.push({
          strategyId: strategy.id, market: strategy.market, referenceOdd: odd, tier: tier(previous.bets), selectionDate: targetEntries[0]!.day.fixtureDate,
          leaguePerformance: { ...previous, roi: previous.profit / previous.bets * 100 },
        });
      }
      if (targetEntries) for (const entry of targetEntries) replayFixtures.set(entry.fixture.fixtureId, {
        fixtureId: entry.fixture.fixtureId, leagueId: fixture.league.id, hasLeagueTable: entry.fixture.hasLeagueTable, matches,
      });
    }
    // Only now do results become part of strategy and league history.
    for (const result of evaluated) {
      const won = didWin(result.market, result.fixture);
      if (won === null) continue;
      const current = histories.get(strategyKey(result.fixture, result.strategyId)) ?? { bets: 0, wins: 0, losses: 0, profit: 0 };
      current.bets++; current.wins += Number(won); current.losses += Number(!won); current.profit += won ? result.odd - 1 : -1;
      histories.set(strategyKey(result.fixture, result.strategyId), current);
    }
    for (const fixture of group) {
      const key = leagueKey(fixture); const current = leagues.get(key) ?? emptyLeagueTotals();
      addLeagueResult(current, fixture); leagues.set(key, current);
    }
  }
  const strategyVersion = createHash("sha256").update(botdStrategies.map((strategy) => `${strategy.id}:${strategy.market}`).join("|")).digest("hex").slice(0, 16);
  return publishedDays.map((day) => ({ ...day, strategyVersion, replayedAt, fixtures: day.fixtures.map((fixture) => replayFixtures.get(fixture.fixtureId) ?? { ...fixture, matches: [] }) }));
}

/** Rebuilds only the disposable time-aware replay cache; published botdDays is read-only. */
export async function syncBotdPerformanceDays(): Promise<number> {
  const publishedDays = await getBotdDays();
  const targetIds = [...new Set(publishedDays.flatMap((day) => day.fixtures.map((fixture) => fixture.fixtureId)))];
  const targetFixtures = await getFixturesByIds(targetIds);
  const allFixtures = await getFixturesForLeagueSeasons([...new Map(targetFixtures.map((fixture) => [leagueKey(fixture), { leagueId: fixture.league.id, season: fixture.league.season }])).values()]);
  const allIds = allFixtures.map((fixture) => fixture.fixture.id);
  const [snapshots, odds] = await Promise.all([getFixtureStatsSnapshots(allIds), getFixtureOddsForFixtures(allIds)]);
  const replayDays = buildBotdPerformanceReplay(publishedDays, allFixtures, snapshots, odds);
  await replaceBotdPerformanceDays(replayDays);
  return replayDays.length;
}
