import { describe, expect, it, vi } from "vitest";
import type { Fixture } from "@black-diamond/core/fixture";

const mocks = vi.hoisted(() => ({
  getUpcomingFixtures: vi.fn(),
  getFixtureOddsForFixtures: vi.fn(),
  getFixtureStatsSnapshots: vi.fn(),
  getFixturesBetweenDates: vi.fn(),
  getLeaguesByIds: vi.fn(),
  getLeagueStats: vi.fn(),
  getStrategyPerformanceSeasonTotals: vi.fn(),
  upsertBotdDays: vi.fn(),
}));
vi.mock("@black-diamond/database/fixtures", () => ({
  getFixturesBetweenDates: mocks.getFixturesBetweenDates,
  getUpcomingFixtures: mocks.getUpcomingFixtures,
}));
vi.mock("@black-diamond/database/fixtureOdds", () => ({ getFixtureOddsForFixtures: mocks.getFixtureOddsForFixtures }));
vi.mock("@black-diamond/database/fixtureStatsSnapshots", () => ({ getFixtureStatsSnapshots: mocks.getFixtureStatsSnapshots }));
vi.mock("@black-diamond/database/leagues", () => ({ getLeaguesByIds: mocks.getLeaguesByIds }));
vi.mock("@black-diamond/database/leagueStats", () => ({ getLeagueStats: mocks.getLeagueStats }));
vi.mock("@black-diamond/database/strategyPerformances", () => ({ getStrategyPerformanceSeasonTotals: mocks.getStrategyPerformanceSeasonTotals }));
vi.mock("@black-diamond/database/botdDays", () => ({ upsertBotdDays: mocks.upsertBotdDays }));
import { syncBotdFixtures } from "./syncBotdFixtures";

function fixture(id: number, timestamp: number, status = "NS") {
  return { fixture: { id, timestamp, status: { short: status } }, league: { id: 39 } } as unknown as Fixture;
}

describe("syncBotdFixtures", () => {
  it("stores only not-started fixtures within the seven-day BotD window", async () => {
    const now = new Date("2026-10-21T12:00:00.000Z");
    const included = fixture(1, now.getTime() / 1000 + 60 * 60);
    mocks.getUpcomingFixtures.mockResolvedValue([included]);
    mocks.getFixturesBetweenDates.mockResolvedValue([]);
    mocks.getFixtureStatsSnapshots.mockResolvedValue([]);
    mocks.getFixtureOddsForFixtures.mockResolvedValue([]);
    mocks.getLeaguesByIds.mockResolvedValue([]);
    mocks.getLeagueStats.mockResolvedValue([]);
    mocks.getStrategyPerformanceSeasonTotals.mockResolvedValue([]);

    await syncBotdFixtures(now);

    expect(mocks.getUpcomingFixtures).toHaveBeenCalledWith(now, 7);
    expect(mocks.getFixturesBetweenDates).toHaveBeenCalledWith("2026-10-21", "2026-10-22");
    expect(mocks.getFixtureStatsSnapshots).toHaveBeenCalledWith([1]);
    expect(mocks.getFixtureOddsForFixtures).toHaveBeenCalledWith([1]);
    expect(mocks.getStrategyPerformanceSeasonTotals).toHaveBeenCalledWith(expect.any(Array));
    expect(mocks.upsertBotdDays).toHaveBeenCalledWith([{ fixtureDate: "2026-10-21", fixtures: [], updatedAt: now.toISOString() }]);
  });

  it("stores a top strategy match with that strategy's reference odds", async () => {
    const now = new Date("2026-10-21T12:00:00.000Z");
    const included = fixture(1, now.getTime() / 1000 + 60 * 60);
    mocks.getUpcomingFixtures.mockResolvedValue([included]);
    mocks.getFixturesBetweenDates.mockResolvedValue([]);
    mocks.getStrategyPerformanceSeasonTotals.mockResolvedValue([{
      strategyId: "score1.3-eitherTeam-last5",
      leaguePerformances: [{ leagueId: 39, bettablePerformance: { bets: 30, wins: 20, losses: 10, profit: 5 } }],
    }]);
    mocks.getFixtureStatsSnapshots.mockResolvedValue([{
      fixtureId: 1,
      home: { last5: { played: 5 }, last5Venue: { played: 5, goalsFor: 8, goalsAgainst: 4 } },
      away: { last5: { played: 5 }, last5Venue: { played: 5, goalsFor: 7, goalsAgainst: 5 } },
    }]);
    mocks.getFixtureOddsForFixtures.mockResolvedValue([{
      fixtureId: 1,
      odds: [{ name: "Goals Over/Under", values: [{ value: "Over 2.5", odd: "1.80" }] }],
    }]);
    mocks.getLeaguesByIds.mockResolvedValue([]);
    mocks.getLeagueStats.mockResolvedValue([]);

    await syncBotdFixtures(now);

    expect(mocks.upsertBotdDays).toHaveBeenCalledWith([{
      fixtureDate: "2026-10-21",
      fixtures: [{
        fixtureId: 1,
        leagueId: 39,
        matches: [{ strategyId: "score1.3-eitherTeam-last5", referenceOdd: 1.8, tier: "eligible", leaguePerformance: { bets: 30, wins: 20, losses: 10, profit: 5 } }],
        hasLeagueTable: true,
      }],
      updatedAt: now.toISOString(),
    }]);
  });

  it("does not store a strategy match below its market's minimum bettable odds", async () => {
    const now = new Date("2026-10-21T12:00:00.000Z");
    const included = fixture(1, now.getTime() / 1000 + 60 * 60);
    mocks.getUpcomingFixtures.mockResolvedValue([included]);
    mocks.getFixturesBetweenDates.mockResolvedValue([]);
    mocks.getStrategyPerformanceSeasonTotals.mockResolvedValue([{
      strategyId: "score1.3-eitherTeam-last5",
      leaguePerformances: [{ leagueId: 39, bettablePerformance: { bets: 30, wins: 20, losses: 10, profit: 5 } }],
    }]);
    mocks.getFixtureStatsSnapshots.mockResolvedValue([{
      fixtureId: 1,
      home: { last5: { played: 5 }, last5Venue: { played: 5, goalsFor: 8, goalsAgainst: 4 } },
      away: { last5: { played: 5 }, last5Venue: { played: 5, goalsFor: 7, goalsAgainst: 5 } },
    }]);
    mocks.getFixtureOddsForFixtures.mockResolvedValue([{
      fixtureId: 1,
      odds: [{ name: "Goals Over/Under", values: [{ value: "Over 2.5", odd: "1.60" }] }],
    }]);
    mocks.getLeaguesByIds.mockResolvedValue([]);
    mocks.getLeagueStats.mockResolvedValue([]);

    await syncBotdFixtures(now);

    expect(mocks.upsertBotdDays).toHaveBeenCalledWith([{
      fixtureDate: "2026-10-21",
      fixtures: [],
      updatedAt: now.toISOString(),
    }]);
  });
});
