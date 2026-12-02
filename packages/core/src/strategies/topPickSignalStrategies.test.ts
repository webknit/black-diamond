import { describe, expect, it } from "vitest";
import {
  matchesTopPickSignalStrategy,
  topPickSignalStrategies,
} from "./topPickSignalStrategies.js";

function snapshot(): any {
  return {
    home: {
      leaguePosition: 2,
      last5Venue: {
        played: 5,
        goalsFor: 7,
        goalsAgainst: 6,
        cleanSheets: 2,
        summary: { btts: { percentage: 40 }, under3_5: { percentage: 80 }, over1_5: { percentage: 80 } },
      },
    },
    away: {
      leaguePosition: 11,
      last5Venue: {
        played: 5,
        goalsFor: 6,
        goalsAgainst: 4,
        cleanSheets: 1,
        summary: { btts: { percentage: 40 }, under3_5: { percentage: 80 }, over1_5: { percentage: 80 } },
      },
    },
  };
}

describe("Top Picks signal strategies", () => {
  it("creates every form and table-gap variation", () => {
    expect(topPickSignalStrategies).toHaveLength(288);
    expect(new Set(topPickSignalStrategies.map((strategy) => strategy.id)).size).toBe(288);
  });

  it("requires a sufficient table gap and complete venue form", () => {
    const strategy = topPickSignalStrategies.find((item) => item.id === "under3_5-lowVenueScoring-1_5-table-gap-8")!;
    expect(matchesTopPickSignalStrategy(snapshot(), strategy)).toBe(true);

    const closeTable = snapshot();
    closeTable.away.leaguePosition = 8;
    expect(matchesTopPickSignalStrategy(closeTable, strategy)).toBe(false);

    const shortForm = snapshot();
    shortForm.home.last5Venue.played = 4;
    expect(matchesTopPickSignalStrategy(shortForm, strategy)).toBe(false);
  });

  it("matches the market-specific form conditions", () => {
    const base = snapshot();
    const over = topPickSignalStrategies.find((item) => item.id === "over1_5-concession-1_1-table-gap-8")!;
    const bttns = topPickSignalStrategies.find((item) => item.id === "bttns-lowVenueBtts-40-table-gap-8")!;
    expect(matchesTopPickSignalStrategy(base, over)).toBe(true);
    expect(matchesTopPickSignalStrategy(base, bttns)).toBe(true);

    const highScoring = snapshot();
    highScoring.home.last5Venue.goalsFor = 8;
    const under = topPickSignalStrategies.find((item) => item.id === "under3_5-lowVenueScoring-1_5-table-gap-8")!;
    expect(matchesTopPickSignalStrategy(highScoring, under)).toBe(false);

    const lowConcession = snapshot();
    lowConcession.home.last5Venue.goalsAgainst = 5;
    lowConcession.away.last5Venue.goalsAgainst = 5;
    expect(matchesTopPickSignalStrategy(lowConcession, over)).toBe(false);

    const highBtts = snapshot();
    highBtts.away.last5Venue.summary.btts.percentage = 60;
    expect(matchesTopPickSignalStrategy(highBtts, bttns)).toBe(false);
  });

  it("requires both signals for the combined variations", () => {
    const under = topPickSignalStrategies.find((item) => item.id === "under3_5-lowVenueScoringAndUnderRate-1_5-60-table-gap-8")!;
    const over = topPickSignalStrategies.find((item) => item.id === "over1_5-concessionAndOverRate-1_1-60-table-gap-8")!;
    const bttns = topPickSignalStrategies.find((item) => item.id === "bttns-lowVenueBttsAndCleanSheets-40-1-table-gap-8")!;
    expect(matchesTopPickSignalStrategy(snapshot(), under)).toBe(true);
    expect(matchesTopPickSignalStrategy(snapshot(), over)).toBe(true);
    expect(matchesTopPickSignalStrategy(snapshot(), bttns)).toBe(true);

    const underRateMiss = snapshot();
    underRateMiss.home.last5Venue.summary.under3_5.percentage = 40;
    expect(matchesTopPickSignalStrategy(underRateMiss, under)).toBe(false);

    const overRateMiss = snapshot();
    overRateMiss.away.last5Venue.summary.over1_5.percentage = 40;
    expect(matchesTopPickSignalStrategy(overRateMiss, over)).toBe(false);

    const cleanSheetMiss = snapshot();
    cleanSheetMiss.home.last5Venue.cleanSheets = 0;
    cleanSheetMiss.away.last5Venue.cleanSheets = 0;
    expect(matchesTopPickSignalStrategy(cleanSheetMiss, bttns)).toBe(false);
  });

  it("tracks whether the higher-ranked team is home or away", () => {
    const higherRankedHome = topPickSignalStrategies.find((item) => item.id === "under3_5-lowVenueScoring-1_5-table-gap-8-higher-ranked-home")!;
    const higherRankedAway = topPickSignalStrategies.find((item) => item.id === "under3_5-lowVenueScoring-1_5-table-gap-8-higher-ranked-away")!;
    expect(matchesTopPickSignalStrategy(snapshot(), higherRankedHome)).toBe(true);
    expect(matchesTopPickSignalStrategy(snapshot(), higherRankedAway)).toBe(false);

    const awayIsHigherRanked = snapshot();
    awayIsHigherRanked.home.leaguePosition = 11;
    awayIsHigherRanked.away.leaguePosition = 2;
    expect(matchesTopPickSignalStrategy(awayIsHigherRanked, higherRankedHome)).toBe(false);
    expect(matchesTopPickSignalStrategy(awayIsHigherRanked, higherRankedAway)).toBe(true);
  });
});
