import { describe, expect, it, vi } from "vitest";
import type { Fixture } from "@black-diamond/core/fixture";

vi.mock("@black-diamond/core/strategies", () => ({
  botdStrategies: [{ id: "signal", market: "over2_5", title: "Signal", description: "test" }],
  getBettableMinimumOdds: () => 1.5,
  getBotdReferenceOdd: () => 2,
  matchesBotdStrategy: () => true,
}));

import { buildBotdPerformanceReplay } from "./syncBotdPerformanceDays";

function fixture(id: number, timestamp: number, goals = { home: 2, away: 1 }) {
  return { fixture: { id, timestamp, status: { short: "FT" } }, league: { id: 1, season: 2026 }, goals } as unknown as Fixture;
}
function input(fixtures: Fixture[]) {
  return {
    snapshots: fixtures.map((item) => ({ fixtureId: item.fixture.id })),
    odds: fixtures.map((item) => ({ fixtureId: item.fixture.id, odds: [] })),
  } as never;
}
function published(ids: number[]) {
  return [{ fixtureDate: "2026-01-01", updatedAt: "original", fixtures: ids.map((fixtureId) => ({ fixtureId, leagueId: 1, hasLeagueTable: true, matches: [] })) }];
}

describe("time-aware BOTD performance replay", () => {
  it("never lets a fixture's own or a future result qualify it", () => {
    const fixtures = [fixture(1, 100), fixture(2, 200)];
    const { snapshots, odds } = input(fixtures);
    const replay = buildBotdPerformanceReplay(published([1, 2]), fixtures, snapshots, odds, "replayed");
    expect(replay[0]!.fixtures[0]!.matches).toEqual([]);
    expect(replay[0]!.fixtures[1]!.matches).toEqual([]);
  });

  it("does not let same-kick-off fixtures affect one another", () => {
    const fixtures = [...Array.from({ length: 5 }, (_, index) => fixture(index + 1, index + 1)), fixture(6, 10), fixture(7, 10)];
    const { snapshots, odds } = input(fixtures);
    const replay = buildBotdPerformanceReplay(published([6, 7]), fixtures, snapshots, odds, "replayed");
    expect(replay[0]!.fixtures.map((item) => item.matches[0]!.leaguePerformance.bets)).toEqual([5, 5]);
  });

  it("changes confidence only after previous results are recorded", () => {
    const fixtures = [...Array.from({ length: 19 }, (_, index) => fixture(index + 1, index + 1)), fixture(20, 20), fixture(21, 21)];
    const { snapshots, odds } = input(fixtures);
    const replay = buildBotdPerformanceReplay(published([20, 21]), fixtures, snapshots, odds, "replayed");
    expect(replay[0]!.fixtures[0]!.matches[0]!.tier).toBe("emerging");
    expect(replay[0]!.fixtures[1]!.matches[0]!.tier).toBe("lowConfidence");
  });

  it("leaves the published BOTD record unchanged", () => {
    const days = published([6]);
    const before = structuredClone(days);
    const fixtures = Array.from({ length: 6 }, (_, index) => fixture(index + 1, index + 1));
    const { snapshots, odds } = input(fixtures);
    buildBotdPerformanceReplay(days, fixtures, snapshots, odds, "replayed");
    expect(days).toEqual(before);
  });
});
