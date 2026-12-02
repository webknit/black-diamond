import { selectedLeagues } from "@black-diamond/core/selectedLeagues";
import type {
  StrategyPerformance,
  StrategyPerformanceSummary,
  StrategyPerformanceTotals,
} from "@black-diamond/core/strategyPerformance";
import { getUkDateKey, getUkWeekStartDateKey } from "@black-diamond/core/time";
import {
  getBttsYesReferenceOdd,
  getBttsNoReferenceOdd,
  getStrategyOddsRangeIds,
  getOver1_5ReferenceOdd,
  getOver2_5ReferenceOdd,
  getOver3_5ReferenceOdd,
  getUnder2_5ReferenceOdd,
  getUnder3_5ReferenceOdd,
  getUnder1_5ReferenceOdd,
  getOver0_5ReferenceOdd,
  getBettableOddsBandIds,
	  hasFivePreviousMatches,
  matchesBttsStrategyVariation,
  matchesBttnsStrategyVariation,
  matchesOver2_5RateStrategyVariation,
  matchesOver1_5StrategyVariation,
  leagueRateStrategyVariations,
  matchesLeagueRateStrategyVariation,
  matchesTeamFilterVariation,
  bttsStrategyVariations,
  bttnsStrategyVariations,
  over2_5RateStrategyVariations,
  over3_5StrategyVariations,
  matchesOver3_5StrategyVariation,
  under2_5StrategyVariations,
  matchesUnder2_5StrategyVariation,
  under3_5StrategyVariations,
  matchesUnder3_5StrategyVariation,
  under1_5StrategyVariations,
  matchesUnder1_5StrategyVariation,
  over0_5StrategyVariations,
  matchesOver0_5StrategyVariation,
  over1_5StrategyVariations,
	 overVenueFormStrategies,
	 matchesOverVenueFormStrategy,
	 underVenueFormStrategies,
	 matchesUnderVenueFormStrategy,
  topPickSignalStrategies,
  matchesTopPickSignalStrategy,
  strategyOddsRanges,
  teamFilterVariations,
} from "@black-diamond/core/strategies";
import { getFixtureOddsForFixtures } from "@black-diamond/database/fixtureOdds";
import {
  getFinishedFixturesWithStatsSnapshots,
  type FinishedFixtureWithStatsSnapshot,
} from "@black-diamond/database/fixtureStatsSnapshots";
import { getLeagueStats } from "@black-diamond/database/leagueStats";
import {
  upsertStrategyPerformances,
  upsertStrategyPerformanceSummaries,
} from "@black-diamond/database/strategyPerformances";

const strategyIds = [
  ...teamFilterVariations.map((strategy) => strategy.id),
  ...over2_5RateStrategyVariations.map((strategy) => strategy.id),
  ...over3_5StrategyVariations.map((strategy) => strategy.id),
  ...under2_5StrategyVariations.map((strategy) => strategy.id),
  ...under3_5StrategyVariations.map((strategy) => strategy.id),
  ...under1_5StrategyVariations.map((strategy) => strategy.id),
  ...over0_5StrategyVariations.map((strategy) => strategy.id),
  ...over1_5StrategyVariations.map((strategy) => strategy.id),
	...overVenueFormStrategies.map((strategy) => strategy.id),
	...underVenueFormStrategies.map((strategy) => strategy.id),
  ...topPickSignalStrategies.map((strategy) => strategy.id),
  ...bttsStrategyVariations.map((strategy) => strategy.id),
  ...bttnsStrategyVariations.map((strategy) => strategy.id),
  ...leagueRateStrategyVariations.map((strategy) => strategy.id),
];
const strategyMarkets = new Map<
  string,
  | "over2_5"
  | "over3_5"
  | "under3_5"
  | "under2_5"
  | "over1_5"
  | "under1_5"
  | "over0_5"
  | "btts"
  | "bttns"
>([
  ...teamFilterVariations.map((strategy) => [strategy.id, "over2_5"] as const),
  ...over2_5RateStrategyVariations.map(
    (strategy) => [strategy.id, "over2_5"] as const,
  ),
  ...over3_5StrategyVariations.map(
    (strategy) => [strategy.id, "over3_5"] as const,
  ),
  ...under2_5StrategyVariations.map(
    (strategy) => [strategy.id, "under2_5"] as const,
  ),
  ...under3_5StrategyVariations.map(
    (strategy) => [strategy.id, "under3_5"] as const,
  ),
  ...under1_5StrategyVariations.map(
    (strategy) => [strategy.id, "under1_5"] as const,
  ),
  ...over0_5StrategyVariations.map(
    (strategy) => [strategy.id, "over0_5"] as const,
  ),
  ...over1_5StrategyVariations.map(
    (strategy) => [strategy.id, "over1_5"] as const,
  ),
	...overVenueFormStrategies.map((strategy) => [strategy.id, strategy.market] as const),
	...underVenueFormStrategies.map((strategy) => [strategy.id, strategy.market] as const),
	...topPickSignalStrategies.map((strategy) => [strategy.id, strategy.market] as const),
  ...bttsStrategyVariations.map((strategy) => [strategy.id, "btts"] as const),
  ...bttnsStrategyVariations.map((strategy) => [strategy.id, "bttns"] as const),
  ...leagueRateStrategyVariations.map(
    (strategy) => [strategy.id, strategy.market] as const,
  ),
]);

type LeagueRateAccumulator = {
  fixturesPlayed: number;
  over1_5: number;
  over2_5: number;
  btts: number;
};

function createLeagueRateAccumulator(): LeagueRateAccumulator {
  return { fixturesPlayed: 0, over1_5: 0, over2_5: 0, btts: 0 };
}

function toLeagueRateContext(totals: LeagueRateAccumulator) {
  const percentage = (count: number) =>
    totals.fixturesPlayed === 0 ? 0 : (count / totals.fixturesPlayed) * 100;
  return {
    fixturesPlayed: totals.fixturesPlayed,
    over1_5Percentage: percentage(totals.over1_5),
    over2_5Percentage: percentage(totals.over2_5),
    bttsPercentage: percentage(totals.btts),
  };
}

function addCompletedFixtureToLeagueRate(
  totals: LeagueRateAccumulator,
  fixture: FinishedFixtureWithStatsSnapshot,
) {
  if (fixture.goals.home === null || fixture.goals.away === null) return;
  const goals = fixture.goals.home + fixture.goals.away;
  totals.fixturesPlayed++;
  if (goals > 1) totals.over1_5++;
  if (goals > 2) totals.over2_5++;
  if (fixture.goals.home > 0 && fixture.goals.away > 0) totals.btts++;
}

const emptyTotals = (): StrategyPerformanceTotals => ({
  bets: 0,
  wins: 0,
  losses: 0,
  profit: 0,
});
const emptyOddsBand = () => ({
  seasonPerformance: emptyTotals(),
  weeks: {},
  months: {},
});

export function addStrategyResult(
  totals: StrategyPerformanceTotals,
  won: boolean,
  referenceOdd: number,
) {
  totals.bets++;
  if (won) totals.wins++;
  else totals.losses++;
  totals.profit += won ? referenceOdd - 1 : -1;
}

function getPeriodTotals(
  periods: Record<string, StrategyPerformanceTotals>,
  key: string,
) {
  return (periods[key] ??= emptyTotals());
}

function addTotals(
  target: StrategyPerformanceTotals,
  source: StrategyPerformanceTotals,
) {
  target.bets += source.bets;
  target.wins += source.wins;
  target.losses += source.losses;
  target.profit += source.profit;
}

function createSummary(
  strategyId: string,
  recalculatedAt: string,
): StrategyPerformanceSummary {
  return {
    strategyId,
    seasonPerformance: emptyTotals(),
    weeks: {},
    months: {},
    oddsBands: Object.fromEntries(
      strategyOddsRanges.map((range) => [range.id, emptyOddsBand()]),
    ),
    leaguePerformances: [],
    recalculatedAt,
  };
}

function mergePeriods(
  target: Record<string, StrategyPerformanceTotals>,
  source: Record<string, StrategyPerformanceTotals>,
) {
  for (const [period, totals] of Object.entries(source)) {
    addTotals(getPeriodTotals(target, period), totals);
  }
}

export function mergeIntoSummary(
  summary: StrategyPerformanceSummary,
  performance: StrategyPerformance,
) {
  addTotals(summary.seasonPerformance, performance.seasonPerformance);
  let leaguePerformance = summary.leaguePerformances.find(
    (item) => item.leagueId === performance.league.id,
  );
  if (!leaguePerformance) {
    leaguePerformance = {
      leagueId: performance.league.id,
      name: performance.league.name,
      country: performance.league.country,
      ...emptyTotals(),
      bettablePerformance: emptyTotals(),
    };
    summary.leaguePerformances.push(leaguePerformance);
  }
  addTotals(leaguePerformance, performance.seasonPerformance);
  const market = strategyMarkets.get(performance.strategyId);
  if (market)
    for (const rangeId of getBettableOddsBandIds(market)) {
      addTotals(
        leaguePerformance.bettablePerformance,
        performance.oddsBands[rangeId].seasonPerformance,
      );
    }
  mergePeriods(summary.weeks, performance.weeks);
  mergePeriods(summary.months, performance.months);
  for (const [rangeId, totals] of Object.entries(performance.oddsBands)) {
    const target = summary.oddsBands[rangeId];
    if (!target) continue;
    addTotals(target.seasonPerformance, totals.seasonPerformance);
    mergePeriods(target.weeks, totals.weeks);
    mergePeriods(target.months, totals.months);
  }
}

export async function syncStrategyPerformances(): Promise<number> {
  const leagueStats = await getLeagueStats(
    selectedLeagues.map((league) => league.id),
  );
  const recalculatedAt = new Date().toISOString();
  const summaries = new Map<string, StrategyPerformanceSummary>(
    strategyIds.map((strategyId) => [
      strategyId,
      createSummary(strategyId, recalculatedAt),
    ]),
  );
  let performanceCount = 0;

  for (const leagueStatsForSeason of leagueStats) {
    const fixtures = await getFinishedFixturesWithStatsSnapshots(
      leagueStatsForSeason.league.id,
      leagueStatsForSeason.league.season,
    );
    const performances = await createStrategyPerformances(
      fixtures,
      leagueStatsForSeason.league,
      leagueStatsForSeason.league.season,
    );
    await upsertStrategyPerformances(performances);
    for (const performance of performances) {
      mergeIntoSummary(summaries.get(performance.strategyId)!, performance);
    }
    performanceCount += performances.length;
    console.log(
      `[data-sync] Stored ${performances.length} strategy performances for ${leagueStatsForSeason.league.name}`,
    );
  }

  await upsertStrategyPerformanceSummaries([...summaries.values()]);

  return performanceCount;
}

async function createStrategyPerformances(
  fixtures: FinishedFixtureWithStatsSnapshot[],
  league: StrategyPerformance["league"],
  season: number,
): Promise<StrategyPerformance[]> {
  const now = new Date().toISOString();
  const performances = new Map<string, StrategyPerformance>(
    strategyIds.map((strategyId) => [
      strategyId,
      {
        strategyId,
        league,
        season,
        seasonPerformance: emptyTotals(),
        weeks: {},
        months: {},
        oddsBands: Object.fromEntries(
          strategyOddsRanges.map((range) => [range.id, emptyOddsBand()]),
        ),
        recalculatedAt: now,
      },
    ]),
  );
  const odds = await getFixtureOddsForFixtures(
    fixtures.map((fixture) => fixture.fixture.id),
  );
  const oddsByFixtureId = new Map(
    odds.map((fixtureOdds) => [fixtureOdds.fixtureId, fixtureOdds]),
  );
  const leagueRates = createLeagueRateAccumulator();
  let currentKickoffTimestamp: number | null = null;
  let fixturesAtCurrentKickoff: FinishedFixtureWithStatsSnapshot[] = [];
  for (const fixture of fixtures) {
    if (
      currentKickoffTimestamp !== null &&
      fixture.fixture.timestamp !== currentKickoffTimestamp
    ) {
      for (const completedFixture of fixturesAtCurrentKickoff) {
        addCompletedFixtureToLeagueRate(leagueRates, completedFixture);
      }
      fixturesAtCurrentKickoff = [];
    }
    currentKickoffTimestamp = fixture.fixture.timestamp;
    const snapshot = fixture.fixtureStatsSnapshot;
    const storedOdds = oddsByFixtureId.get(fixture.fixture.id);
    if (snapshot === null || !storedOdds) {
      fixturesAtCurrentKickoff.push(fixture);
      continue;
    }
	if (!hasFivePreviousMatches(snapshot)) {
		fixturesAtCurrentKickoff.push(fixture);
		continue;
	}

    const date = new Date(fixture.fixture.timestamp * 1000);
    const week = getUkWeekStartDateKey(date);
    const month = getUkDateKey(date).slice(0, 7);
    const record = (
      strategyId: string,
      matches: boolean,
      won: boolean,
      referenceOdd: number | null,
    ) => {
      const oddsRangeIds =
        referenceOdd === null ? [] : getStrategyOddsRangeIds(referenceOdd);
      if (!matches || referenceOdd === null || oddsRangeIds.length === 0)
        return;
      const performance = performances.get(strategyId)!;
      addStrategyResult(performance.seasonPerformance, won, referenceOdd);
      addStrategyResult(
        getPeriodTotals(performance.weeks, week),
        won,
        referenceOdd,
      );
      addStrategyResult(
        getPeriodTotals(performance.months, month),
        won,
        referenceOdd,
      );
      for (const oddsRangeId of oddsRangeIds) {
        const oddsBand = performance.oddsBands[oddsRangeId];
        addStrategyResult(oddsBand.seasonPerformance, won, referenceOdd);
        addStrategyResult(
          getPeriodTotals(oddsBand.weeks, week),
          won,
          referenceOdd,
        );
        addStrategyResult(
          getPeriodTotals(oddsBand.months, month),
          won,
          referenceOdd,
        );
      }
    };

    const over2_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away > 2;
    const over2_5ReferenceOdd = getOver2_5ReferenceOdd(storedOdds.odds);
    for (const variation of teamFilterVariations) {
      record(
        variation.id,
        matchesTeamFilterVariation(snapshot, variation),
        over2_5Won,
        over2_5ReferenceOdd,
      );
    }
    for (const variation of over2_5RateStrategyVariations) {
      record(
        variation.id,
        matchesOver2_5RateStrategyVariation(snapshot, variation),
        over2_5Won,
        over2_5ReferenceOdd,
      );
    }

    const over3_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away > 3;
    const over3_5ReferenceOdd = getOver3_5ReferenceOdd(storedOdds.odds);
    for (const variation of over3_5StrategyVariations) {
      record(
        variation.id,
        matchesOver3_5StrategyVariation(snapshot, variation),
        over3_5Won,
        over3_5ReferenceOdd,
      );
    }
    const overVenueOutcomes = {
      over0_5: { won: fixture.goals.home !== null && fixture.goals.away !== null && fixture.goals.home + fixture.goals.away > 0, odd: getOver0_5ReferenceOdd(storedOdds.odds) },
      over1_5: { won: fixture.goals.home !== null && fixture.goals.away !== null && fixture.goals.home + fixture.goals.away > 1, odd: getOver1_5ReferenceOdd(storedOdds.odds) },
      over2_5: { won: over2_5Won, odd: over2_5ReferenceOdd },
      over3_5: { won: over3_5Won, odd: over3_5ReferenceOdd }
    };
    for (const variation of overVenueFormStrategies) {
      const outcome = overVenueOutcomes[variation.market];
      record(variation.id, matchesOverVenueFormStrategy(snapshot, variation), outcome.won, outcome.odd);
    }

    const under2_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away < 3;
    const under2_5ReferenceOdd = getUnder2_5ReferenceOdd(storedOdds.odds);
    for (const variation of under2_5StrategyVariations) {
      record(
        variation.id,
        matchesUnder2_5StrategyVariation(snapshot, variation),
        under2_5Won,
        under2_5ReferenceOdd,
      );
    }

    const under3_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away < 4;
    const under3_5ReferenceOdd = getUnder3_5ReferenceOdd(storedOdds.odds);
    for (const variation of under3_5StrategyVariations) {
      record(
        variation.id,
        matchesUnder3_5StrategyVariation(snapshot, variation),
        under3_5Won,
        under3_5ReferenceOdd,
      );
    }

    const under1_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away < 2;
    const under1_5ReferenceOdd = getUnder1_5ReferenceOdd(storedOdds.odds);
    for (const variation of under1_5StrategyVariations) {
      record(
        variation.id,
        matchesUnder1_5StrategyVariation(snapshot, variation),
        under1_5Won,
        under1_5ReferenceOdd,
      );
    }
    const underVenueOutcomes = {
      under1_5: { won: under1_5Won, odd: under1_5ReferenceOdd },
      under2_5: { won: under2_5Won, odd: under2_5ReferenceOdd },
      under3_5: { won: under3_5Won, odd: under3_5ReferenceOdd }
    };
    for (const variation of underVenueFormStrategies) {
      const outcome = underVenueOutcomes[variation.market];
      record(variation.id, matchesUnderVenueFormStrategy(snapshot, variation), outcome.won, outcome.odd);
    }

    const over0_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away > 0;
    const over0_5ReferenceOdd = getOver0_5ReferenceOdd(storedOdds.odds);
    for (const variation of over0_5StrategyVariations) {
      record(
        variation.id,
        matchesOver0_5StrategyVariation(snapshot, variation),
        over0_5Won,
        over0_5ReferenceOdd,
      );
    }

    const leagueRateContext = toLeagueRateContext(leagueRates);
    for (const variation of leagueRateStrategyVariations.filter(
      (item) => item.market === "over2_5",
    )) {
      record(
        variation.id,
        matchesLeagueRateStrategyVariation(
          snapshot,
          leagueRateContext,
          variation,
        ),
        over2_5Won,
        over2_5ReferenceOdd,
      );
    }

    const over1_5Won =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home + fixture.goals.away > 1;
    const over1_5ReferenceOdd = getOver1_5ReferenceOdd(storedOdds.odds);
    for (const variation of over1_5StrategyVariations) {
      record(
        variation.id,
        matchesOver1_5StrategyVariation(snapshot, variation),
        over1_5Won,
        over1_5ReferenceOdd,
      );
    }
    for (const variation of leagueRateStrategyVariations.filter(
      (item) => item.market === "over1_5",
    )) {
      record(
        variation.id,
        matchesLeagueRateStrategyVariation(
          snapshot,
          leagueRateContext,
          variation,
        ),
        over1_5Won,
        over1_5ReferenceOdd,
      );
    }

    const bttsWon =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      fixture.goals.home > 0 &&
      fixture.goals.away > 0;
    const bttsReferenceOdd = getBttsYesReferenceOdd(storedOdds.odds);
    for (const variation of bttsStrategyVariations) {
      record(
        variation.id,
        matchesBttsStrategyVariation(snapshot, variation),
        bttsWon,
        bttsReferenceOdd,
      );
    }
    for (const variation of leagueRateStrategyVariations.filter(
      (item) => item.market === "btts",
    )) {
      record(
        variation.id,
        matchesLeagueRateStrategyVariation(
          snapshot,
          leagueRateContext,
          variation,
        ),
        bttsWon,
        bttsReferenceOdd,
      );
    }

    const bttnsWon =
      fixture.goals.home !== null &&
      fixture.goals.away !== null &&
      (fixture.goals.home === 0 || fixture.goals.away === 0);
    const bttnsReferenceOdd = getBttsNoReferenceOdd(storedOdds.odds);
    for (const variation of bttnsStrategyVariations) {
      record(
        variation.id,
        matchesBttnsStrategyVariation(snapshot, variation),
        bttnsWon,
        bttnsReferenceOdd,
      );
    }
    const outcomesByMarket = {
      over0_5: { won: over0_5Won, odd: over0_5ReferenceOdd },
      over1_5: { won: over1_5Won, odd: over1_5ReferenceOdd },
      over2_5: { won: over2_5Won, odd: over2_5ReferenceOdd },
      over3_5: { won: over3_5Won, odd: over3_5ReferenceOdd },
      under1_5: { won: under1_5Won, odd: under1_5ReferenceOdd },
      under2_5: { won: under2_5Won, odd: under2_5ReferenceOdd },
      under3_5: { won: under3_5Won, odd: under3_5ReferenceOdd },
      btts: { won: bttsWon, odd: bttsReferenceOdd },
      bttns: { won: bttnsWon, odd: bttnsReferenceOdd },
    };
    for (const variation of topPickSignalStrategies) {
      const outcome = outcomesByMarket[variation.market];
      record(
        variation.id,
        matchesTopPickSignalStrategy(snapshot, variation),
        outcome.won,
        outcome.odd,
      );
    }
    for (const variation of leagueRateStrategyVariations.filter(
      (item) => item.market === "bttns",
    )) {
      record(
        variation.id,
        matchesLeagueRateStrategyVariation(
          snapshot,
          leagueRateContext,
          variation,
        ),
        bttnsWon,
        bttnsReferenceOdd,
      );
    }

    fixturesAtCurrentKickoff.push(fixture);
  }

  for (const completedFixture of fixturesAtCurrentKickoff) {
    addCompletedFixtureToLeagueRate(leagueRates, completedFixture);
  }

  return [...performances.values()];
}
