import { describe, expect, it } from "vitest";
import {
  bttsStrategyVariations,
  matchesBttsStrategyVariation,
} from "./bttsStrategies.js";
import type { FixtureStatsSnapshot } from "../types/fixtureStatsSnapshot.js";
import { strategySnapshot } from "../../test/strategyFixtures.js";
describe("BTTS strategies", () => {
  it.each(bttsStrategyVariations.filter((strategy) => strategy.awayGoalsAgainstMaximumExclusive === undefined && !strategy.researchCondition))(
    "matches high scoring data for $id",
    (strategy) =>
      expect(matchesBttsStrategyVariation(strategySnapshot(), strategy)).toBe(
        true,
      ),
  );
  it("rejects a rate below its threshold", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.bttsRateThreshold === 60,
    )!;
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ rates: { btts: 59 } }),
        strategy,
      ),
    ).toBe(false);
  });
  it("uses each team's relevant-venue form rather than overall last-five form", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.bttsRateThreshold === 80,
    )!;
    const snapshot = strategySnapshot({ rates: { btts: 100 } }) as FixtureStatsSnapshot;
    snapshot.home.last5 = { ...snapshot.home.last5, btts: { percentage: 0, count: 0 } };
    snapshot.away.last5 = { ...snapshot.away.last5, btts: { percentage: 0, count: 0 } };
    expect(matchesBttsStrategyVariation(snapshot, strategy)).toBe(true);
  });
  it("keeps an overall-last-five BTTS strategy alongside the H/A version", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.id === "btts-rate80-overall-last5",
    )!;
    const snapshot = strategySnapshot({ rates: { btts: 100 } }) as FixtureStatsSnapshot;
    snapshot.home.last5 = { ...snapshot.home.last5, btts: { percentage: 60, count: 3 } };
    expect(matchesBttsStrategyVariation(snapshot, strategy)).toBe(false);
  });
  it("requires five relevant-venue matches for BTTS-rate strategies", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.bttsRateThreshold === 40,
    )!;
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ homePlayed: 4, rates: { btts: 100 } }),
        strategy,
      ),
    ).toBe(false);
  });
  it("matches when either team kept clean sheets in at least two of the last five relevant-venue matches", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.id === "btts-cleanSheets40-last5",
    )!;
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ homeCleanSheets: 2, awayCleanSheets: 0 }),
        strategy,
      ),
    ).toBe(true);
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ homeCleanSheets: 1, awayCleanSheets: 1 }),
        strategy,
      ),
    ).toBe(false);
  });
  it("matches only when the away team concedes fewer than 1.0 per away match", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.id === "btts-away-ga-under1-last5",
    )!;
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ awayGoalsAgainst: 0.8 }),
        strategy,
      ),
    ).toBe(true);
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ awayGoalsAgainst: 1 }),
        strategy,
      ),
    ).toBe(false);
  });
  it("matches the combined away GF and GA research condition", () => {
    const strategy = bttsStrategyVariations.find(
      (item) => item.id === "btts-away-gf-under1.4-ga-under1.4-last5",
    )!;
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ awayGoalsFor: 1.2, awayGoalsAgainst: 1.2 }),
        strategy,
      ),
    ).toBe(true);
    expect(
      matchesBttsStrategyVariation(
        strategySnapshot({ awayGoalsFor: 1.4, awayGoalsAgainst: 1.2 }),
        strategy,
      ),
    ).toBe(false);
  });
  it("matches research thresholds and ranges at their inclusive and exclusive boundaries", () => {
    const under = bttsStrategyVariations.find((item) => item.id === "btts-home-gf-under1.0-last5")!;
    const atLeast = bttsStrategyVariations.find((item) => item.id === "btts-home-gf-atleast1.0-last5")!;
    const range = bttsStrategyVariations.find((item) => item.id === "btts-home-gf-1.0-to-1.19-last5")!;
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsFor: 0.8 }), under)).toBe(true);
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsFor: 1 }), under)).toBe(false);
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsFor: 1 }), atLeast)).toBe(true);
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsFor: 1 }), range)).toBe(true);
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsFor: 1.2 }), range)).toBe(false);
  });
  it("uses the named home or away venue record for each research strategy", () => {
    const away = bttsStrategyVariations.find((item) => item.id === "btts-away-ga-under1-last5")!;
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 0, awayGoalsAgainst: 1 }), away)).toBe(false);
    expect(matchesBttsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 3, awayGoalsAgainst: 0.8 }), away)).toBe(true);
  });
  it("supports legacy cs and fts fields in research snapshots", () => {
    const cleanSheets = bttsStrategyVariations.find((item) => item.id === "btts-home-clean-sheets-atleast2-last5")!;
    const failedToScore = bttsStrategyVariations.find((item) => item.id === "btts-away-failed-to-score-exactly0-last5")!;
    const snapshot = strategySnapshot() as any;
    delete snapshot.home.last5Venue.cleanSheets; snapshot.home.last5Venue.cs = 2;
    delete snapshot.away.last5Venue.failedToScore; snapshot.away.last5Venue.fts = 0;
    expect(matchesBttsStrategyVariation(snapshot, cleanSheets)).toBe(true);
    expect(matchesBttsStrategyVariation(snapshot, failedToScore)).toBe(true);
  });
});
