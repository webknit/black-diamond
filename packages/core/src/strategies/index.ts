import type { FixtureOdds } from "../types/fixtureOdds.js";
import type { FixtureStatsSnapshot } from "../types/fixtureStatsSnapshot.js";
export {
  teamFilterVariations,
  matchesTeamFilterVariation,
  type TeamFilterVariation,
} from "./strategies.js";
export {
  botdStrategies,
  getBotdMarketLabel,
  getBotdReferenceOdd,
	  hasFivePreviousMatches,
  isBotdBaseStrategy,
  getBotdStrategyEvidenceScope,
  matchesBotdStrategy,
  type BotdEvidenceScope,
  type BotdMarket,
  type BotdStrategy,
} from "./botdStrategies.js";
export {
  bttsStrategyVariations,
  matchesBttsStrategyVariation,
  type BttsStrategyVariation,
} from "./bttsStrategies.js";
export {
  bttnsStrategyVariations,
  matchesBttnsStrategyVariation,
  type BttnsStrategyVariation,
} from "./bttnsStrategies.js";
export {
  over2_5RateStrategyVariations,
  matchesOver2_5RateStrategyVariation,
  type Over2_5RateStrategyVariation,
} from "./over2_5RateStrategies.js";
export { overVenueFormStrategies, matchesOverVenueFormStrategy, type OverVenueFormStrategy } from './overVenueFormStrategies.js';
export { underVenueFormStrategies, matchesUnderVenueFormStrategy, type UnderVenueFormStrategy } from './underVenueFormStrategies.js';
export { topPickSignalStrategies, matchesTopPickSignalStrategy, type TopPickSignalStrategy } from "./topPickSignalStrategies.js";
export {
  under2_5StrategyVariations,
  matchesUnder2_5StrategyVariation,
  type Under2_5StrategyVariation,
} from "./under2_5Strategies.js";
export {
	under3_5StrategyVariations,
	matchesUnder3_5StrategyVariation,
	type Under3_5StrategyVariation,
} from "./under3_5Strategies.js";
export {
	over3_5StrategyVariations,
	matchesOver3_5StrategyVariation,
	type Over3_5StrategyVariation,
} from "./over3_5Strategies.js";
export { under1_5StrategyVariations, matchesUnder1_5StrategyVariation, type Under1_5StrategyVariation } from "./under1_5Strategies.js";
export { over0_5StrategyVariations, matchesOver0_5StrategyVariation, type Over0_5StrategyVariation } from "./over0_5Strategies.js";
export {
  matchesOver1_5StrategyVariation,
  over1_5StrategyVariations,
  type Over1_5StrategyVariation,
} from "./over1_5Strategies.js";
export {
  leagueRateStrategyVariations,
  matchesLeagueRateStrategyVariation,
  type LeagueRateContext,
  type LeagueRateMarket,
  type LeagueRateStrategyVariation,
} from "./leagueRateStrategies.js";
export {
  getStrategyOddsRangeIds,
  over1_5OddsRanges,
	under1_5OddsRanges,
	under3_5OddsRanges,

  over0_5OddsRanges,
  over2_5OddsRanges,
	over3_5OddsRanges,
  strategyOddsRanges,
  type StrategyOddsFilter,
  type StrategyOddsRangeId,
} from "./strategyOddsRanges.js";
export {
  bettableMinimumOdds,
  getBettableMinimumOdds,
  getBettableOddsBandIds,
  sumOddsBandPerformance,
  type BettableOddsMarket,
} from "./bettableOdds.js";
export { minimumStrategyBetsForRanking } from "./strategyEligibility.js";

type OddsMarket = Pick<FixtureOdds["odds"][number], "name" | "values">;

export function getOver2_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "over 2.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}
export function getOver3_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "over 3.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}
export function getUnder2_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "under 2.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}
export function getUnder3_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "under 3.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}
export function getUnder1_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "under 1.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}
export function getOver0_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "over 0.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}

export function getOver1_5ReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => ["goals over/under", "goals over under"].includes(item.name.trim().toLowerCase()));
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "over 1.5")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}

export function getBttsYesReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => item.name.trim().toLowerCase() === "both teams score");
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "yes")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}

export function getBttsNoReferenceOdd(odds: ReadonlyArray<OddsMarket>): number | null {
  const market = odds.find((item) => item.name.trim().toLowerCase() === "both teams score");
  const odd = Number(market?.values.find((item) => item.value.trim().toLowerCase() === "no")?.odd);
  return Number.isFinite(odd) && odd > 1 ? odd : null;
}

function average(goals: number, played: number) { return played === 0 ? null : goals / played; }
export function matchesVenueScoringStrategy(snapshot: FixtureStatsSnapshot, minimumGoalsPerFixture = 1.5) {
  const home = snapshot.home.fixtures.home;
  const away = snapshot.away.fixtures.away;
  return (average(home.goalsFor, home.played) ?? -Infinity) >= minimumGoalsPerFixture && (average(away.goalsFor, away.played) ?? -Infinity) >= minimumGoalsPerFixture;
}
