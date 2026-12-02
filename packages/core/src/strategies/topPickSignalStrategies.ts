import type { FixtureStatsSnapshot } from "../types/fixtureStatsSnapshot.js";
import type { BotdMarket } from "./botdStrategies.js";

type SignalCondition =
  | "lowVenueScoring"
  | "concession"
  | "lowVenueBtts"
  | "lowVenueScoringAndUnderRate"
  | "concessionAndOverRate"
  | "lowVenueBttsAndCleanSheets";
type TableGapDirection = "higherRankedHome" | "higherRankedAway";

export type TopPickSignalStrategy = {
  id: string;
  title: string;
  description: string;
  market: BotdMarket;
  tableGap: number;
  threshold: number;
  secondaryThreshold?: number;
  tableGapDirection?: TableGapDirection;
  condition: SignalCondition;
};

const tableGaps = [4, 6, 8, 10] as const;
const lowScoringThresholds = [1.1, 1.3, 1.5, 1.7] as const;
const concessionThresholds = [0.7, 0.9, 1.1, 1.3] as const;
const bttsThresholds = [20, 40, 60, 80] as const;

function createStrategies(
  market: BotdMarket,
  condition: SignalCondition,
  thresholds: readonly number[],
  label: (threshold: number, tableGap: number) => string,
  description: (threshold: number, tableGap: number) => string,
) {
  return tableGaps.flatMap((tableGap) =>
    thresholds.map((threshold) => ({
      id: `${market}-${condition}-${threshold.toString().replace(".", "_")}-table-gap-${tableGap}`,
      title: label(threshold, tableGap),
      description: description(threshold, tableGap),
      market,
      tableGap,
      threshold,
      condition,
    })),
  );
}

function createCombinedStrategies(
  market: BotdMarket,
  condition: SignalCondition,
  thresholds: readonly number[],
  secondaryThresholds: readonly number[],
  label: (threshold: number, secondaryThreshold: number, tableGap: number) => string,
  description: (threshold: number, secondaryThreshold: number, tableGap: number) => string,
) {
  return tableGaps.flatMap((tableGap) =>
    thresholds.flatMap((threshold) =>
      secondaryThresholds.map((secondaryThreshold) => ({
        id: `${market}-${condition}-${threshold.toString().replace(".", "_")}-${secondaryThreshold}-table-gap-${tableGap}`,
        title: label(threshold, secondaryThreshold, tableGap),
        description: description(threshold, secondaryThreshold, tableGap),
        market,
        tableGap,
        threshold,
        secondaryThreshold,
        condition,
      })),
    ),
  );
}

/**
 * A grid of focused BotD variants for measuring the table-gap and recent-form
 * patterns found in the historical Top Picks review. Each variation has a
 * separate performance record; no variation inherits another's results.
 */
const undirectedTopPickSignalStrategies: TopPickSignalStrategy[] = [
  ...createStrategies(
    "under3_5",
    "lowVenueScoring",
    lowScoringThresholds,
    (threshold, gap) => `Both teams: last 5 H/A score ≤ ${threshold} · Table gap ≥ ${gap}`,
    (threshold, gap) =>
      `Both teams averaged no more than ${threshold} goals across their previous five relevant-venue matches, with at least ${gap} league positions between them.`,
  ),
  ...createStrategies(
    "over1_5",
    "concession",
    concessionThresholds,
    (threshold, gap) => `At least one team: last 5 H/A concede ≥ ${threshold} · Table gap ≥ ${gap}`,
    (threshold, gap) =>
      `At least one team averaged at least ${threshold} goals conceded across its previous five relevant-venue matches, with at least ${gap} league positions between them.`,
  ),
  ...createStrategies(
    "bttns",
    "lowVenueBtts",
    bttsThresholds,
    (threshold, gap) => `Both teams: last 5 H/A BTTS ≤ ${threshold}% · Table gap ≥ ${gap}`,
    (threshold, gap) =>
      `Both teams had BTTS in no more than ${threshold}% of their previous five relevant-venue matches, with at least ${gap} league positions between them.`,
  ),
  ...createCombinedStrategies(
    "under3_5",
    "lowVenueScoringAndUnderRate",
    [1.3, 1.5],
    [60, 80],
    (scoring, rate, gap) => `Both teams: score ≤ ${scoring} and Under 3.5 ≥ ${rate}% · Table gap ≥ ${gap}`,
    (scoring, rate, gap) =>
      `Both teams averaged no more than ${scoring} goals and had Under 3.5 goals in at least ${rate}% of their previous five relevant-venue matches, with at least ${gap} league positions between them.`,
  ),
  ...createCombinedStrategies(
    "over1_5",
    "concessionAndOverRate",
    [0.9, 1.1],
    [60, 80],
    (concession, rate, gap) => `At least one team: concede ≥ ${concession}; both Over 1.5 ≥ ${rate}% · Table gap ≥ ${gap}`,
    (concession, rate, gap) =>
      `At least one team averaged at least ${concession} goals conceded, while both teams had Over 1.5 goals in at least ${rate}% of their previous five relevant-venue matches, with at least ${gap} league positions between them.`,
  ),
  ...createCombinedStrategies(
    "bttns",
    "lowVenueBttsAndCleanSheets",
    [40, 60],
    [1, 2],
    (btts, cleanSheets, gap) => `Both teams: BTTS ≤ ${btts}%; one has ${cleanSheets}+ clean sheet · Table gap ≥ ${gap}`,
    (btts, cleanSheets, gap) =>
      `Both teams had BTTS in no more than ${btts}% of their previous five relevant-venue matches and at least one kept ${cleanSheets} or more clean sheets, with at least ${gap} league positions between them.`,
  ),
];

/**
 * Every signal is also assessed by which side holds the table advantage. This
 * keeps home advantage from being hidden inside an otherwise identical rule.
 */
export const topPickSignalStrategies: TopPickSignalStrategy[] = [
  ...undirectedTopPickSignalStrategies,
  ...undirectedTopPickSignalStrategies.flatMap((strategy) => [
    {
      ...strategy,
      id: `${strategy.id}-higher-ranked-home`,
      title: `${strategy.title} · Higher-ranked team home`,
      description: `${strategy.description} The home team is higher in the league table.`,
      tableGapDirection: "higherRankedHome" as const,
    },
    {
      ...strategy,
      id: `${strategy.id}-higher-ranked-away`,
      title: `${strategy.title} · Higher-ranked team away`,
      description: `${strategy.description} The away team is higher in the league table.`,
      tableGapDirection: "higherRankedAway" as const,
    },
  ]),
];

function average(goals: number, played: number) {
  return played === 0 ? null : goals / played;
}

export function matchesTopPickSignalStrategy(
  snapshot: FixtureStatsSnapshot,
  strategy: TopPickSignalStrategy,
) {
  const { home, away } = snapshot;
  if (
    home.last5Venue.played !== 5 ||
    away.last5Venue.played !== 5 ||
    home.leaguePosition === null ||
    away.leaguePosition === null ||
    Math.abs(home.leaguePosition - away.leaguePosition) < strategy.tableGap
  ) {
    return false;
  }
  if (
    (strategy.tableGapDirection === "higherRankedHome" && home.leaguePosition >= away.leaguePosition) ||
    (strategy.tableGapDirection === "higherRankedAway" && away.leaguePosition >= home.leaguePosition)
  ) {
    return false;
  }

  const lowVenueScoring = () =>
    [home.last5Venue, away.last5Venue].every((record) => {
      const goalsPerMatch = average(record.goalsFor, record.played);
      return goalsPerMatch !== null && goalsPerMatch <= strategy.threshold;
    });
  const concession = () =>
    [home.last5Venue, away.last5Venue].some((record) => {
      const goalsPerMatch = average(record.goalsAgainst, record.played);
      return goalsPerMatch !== null && goalsPerMatch >= strategy.threshold;
    });
  const lowVenueBtts = () =>
    [home.last5Venue, away.last5Venue].every(
      (record) => record.summary.btts.percentage <= strategy.threshold,
    );

  if (strategy.condition === "lowVenueScoring") {
    return lowVenueScoring();
  }

  if (strategy.condition === "concession") {
    return concession();
  }

  if (strategy.condition === "lowVenueBtts") return lowVenueBtts();

  if (strategy.condition === "lowVenueScoringAndUnderRate") {
    return lowVenueScoring() && [home.last5Venue, away.last5Venue].every(
      (record) => record.summary.under3_5.percentage >= strategy.secondaryThreshold!,
    );
  }

  if (strategy.condition === "concessionAndOverRate") {
    return concession() && [home.last5Venue, away.last5Venue].every(
      (record) => record.summary.over1_5.percentage >= strategy.secondaryThreshold!,
    );
  }

  return lowVenueBtts() && [home.last5Venue, away.last5Venue].some(
    (record) => record.cleanSheets >= strategy.secondaryThreshold!,
  );
}
