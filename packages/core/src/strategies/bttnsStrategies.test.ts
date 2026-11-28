import { describe, expect, it } from "vitest";
import {
  bttnsStrategyVariations,
  matchesBttnsStrategyVariation,
} from "./bttnsStrategies.js";
import { strategySnapshot } from "../../test/strategyFixtures.js";
describe("BTNTS strategies", () => {
  it.each(bttnsStrategyVariations.filter((strategy) => strategy.metric !== "defensiveProfile" && strategy.metric !== "research"))(
    "matches low scoring data for $id",
    (strategy) =>
      expect(
        matchesBttnsStrategyVariation(
          strategySnapshot({
            homeGoalsFor: 0,
            awayGoalsFor: 0,
            homeGoalsAgainst: 0,
            awayGoalsAgainst: 0,
            rates: { btts: 0 },
          }),
          strategy,
        ),
      ).toBe(true),
  );
  it("requires five-match samples", () =>
    expect(
      matchesBttnsStrategyVariation(
        strategySnapshot({ homePlayed: 4, rates: { btts: 0 } }),
        bttnsStrategyVariations[0],
      ),
    ).toBe(false));
  it("keeps an overall-last-five BTNTS rate strategy alongside the H/A version", () => {
    const strategy = bttnsStrategyVariations.find(
      (item) => item.id === "bttns-btts20-overall-last5",
    )!;
    const snapshot = strategySnapshot({ rates: { btts: 0 } }) as never as {
      home: { last5: { btts: { percentage: number; count: number }; played: number } };
      away: { last5: { btts: { percentage: number; count: number }; played: number } };
    };
    snapshot.home.last5.btts.percentage = 60;
    snapshot.away.last5.btts.percentage = 60;
    expect(matchesBttnsStrategyVariation(snapshot as never, strategy)).toBe(false);
  });
  it("matches the BTNTS research profiles at their exact home and away form cutoffs", () => {
    const lowHome = bttnsStrategyVariations.find((item) => item.id === "bttns-home-gf-under1.4-ga-under1.2-last5")!;
    const leakyDefence = bttnsStrategyVariations.find((item) => item.id === "bttns-home-ga1.6-away-ga0.8-last5")!;

    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsFor: 1.2, homeGoalsAgainst: 1 }), lowHome)).toBe(true);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsFor: 1.4, homeGoalsAgainst: 1 }), lowHome)).toBe(false);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1.6, awayGoalsAgainst: 0.8 }), leakyDefence)).toBe(true);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1.4, awayGoalsAgainst: 0.8 }), leakyDefence)).toBe(false);
  });
  it("matches research thresholds and ranges at their inclusive and exclusive boundaries", () => {
    const under = bttnsStrategyVariations.find((item) => item.id === "bttns-home-ga-under1.0-last5")!;
    const atLeast = bttnsStrategyVariations.find((item) => item.id === "bttns-home-ga-atleast1.0-last5")!;
    const range = bttnsStrategyVariations.find((item) => item.id === "bttns-home-ga-1.0-to-1.19-last5")!;
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 0.8 }), under)).toBe(true);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1 }), under)).toBe(false);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1 }), atLeast)).toBe(true);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1 }), range)).toBe(true);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsAgainst: 1.2 }), range)).toBe(false);
  });
  it("uses the named home or away venue record for each research strategy", () => {
    const away = bttnsStrategyVariations.find((item) => item.id === "bttns-away-gf-under1.0-last5")!;
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsFor: 0, awayGoalsFor: 1 }), away)).toBe(false);
    expect(matchesBttnsStrategyVariation(strategySnapshot({ homeGoalsFor: 3, awayGoalsFor: 0.8 }), away)).toBe(true);
  });
  it("supports legacy cs and fts fields in research snapshots", () => {
    const cleanSheets = bttnsStrategyVariations.find((item) => item.id === "bttns-away-clean-sheets-atleast3-last5")!;
    const failedToScore = bttnsStrategyVariations.find((item) => item.id === "bttns-home-failed-to-score-exactly0-last5")!;
    const snapshot = strategySnapshot() as any;
    delete snapshot.away.last5Venue.cleanSheets; snapshot.away.last5Venue.cs = 3;
    delete snapshot.home.last5Venue.failedToScore; snapshot.home.last5Venue.fts = 0;
    expect(matchesBttnsStrategyVariation(snapshot, cleanSheets)).toBe(true);
    expect(matchesBttnsStrategyVariation(snapshot, failedToScore)).toBe(true);
  });
});
