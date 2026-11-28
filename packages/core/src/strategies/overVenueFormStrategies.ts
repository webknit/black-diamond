import type { FixtureStatsSnapshot } from '../types/fixtureStatsSnapshot.js';

export type OverVenueFormStrategy = { id: string; title: string; description: string; market: 'over0_5' | 'over1_5' | 'over2_5' | 'over3_5'; conditions: Array<{ metric: 'hgf' | 'hga' | 'agf' | 'aga' | 'hcs0' | 'acs0' | 'hcs1' | 'acs1' | 'hfts0' | 'afts0'; minimum?: number }> };
const configuration = {
	over0_5: { gf: [0.6, 0.8, 1], ga: [0.6, 0.8] },
	over1_5: { gf: [0.8, 1, 1.2, 1.4], ga: [0.6, 0.8, 1] },
	over2_5: { gf: [1, 1.2, 1.4, 1.6, 1.8], ga: [0.8, 1, 1.2, 1.4] },
	over3_5: { gf: [1.4, 1.6, 1.8, 2], ga: [1, 1.2, 1.4, 1.6] }
} as const;
const metricDetails = {
	hgf: ['Home last 5 home: GF', 'home GF'], hga: ['Home last 5 home: GA', 'home GA'],
	agf: ['Away last 5 away: GF', 'away GF'], aga: ['Away last 5 away: GA', 'away GA']
} as const;
function n(value: number) { return value.toFixed(1); }
function readable(condition: OverVenueFormStrategy['conditions'][number]) {
	if (condition.minimum !== undefined) return `${metricDetails[condition.metric as keyof typeof metricDetails][0]} ≥ ${n(condition.minimum)}`;
	return ({ hcs0: 'Home: zero clean sheets', acs0: 'Away: zero clean sheets', hcs1: 'Home: at most 1 clean sheet', acs1: 'Away: at most 1 clean sheet', hfts0: 'Home: failed to score 0 times', afts0: 'Away: failed to score 0 times' } as const)[condition.metric as 'hcs0' | 'acs0' | 'hcs1' | 'acs1' | 'hfts0' | 'afts0'];
}
function make(market: OverVenueFormStrategy['market'], conditions: OverVenueFormStrategy['conditions']): OverVenueFormStrategy {
	const labels = conditions.map(readable);
	const ids = conditions.map((condition) => condition.minimum === undefined ? condition.metric : `${condition.metric}${n(condition.minimum)}`);
	return { id: `${market}-${ids.join('-')}-last5`, title: labels.join(' · '), description: `Previous 5 relevant-venue matches: ${labels.join('; ')}.`, market, conditions };
}
export const overVenueFormStrategies: OverVenueFormStrategy[] = (Object.entries(configuration) as Array<[OverVenueFormStrategy['market'], { gf: readonly number[]; ga: readonly number[] }]>).flatMap(([market, { gf, ga }]) => {
	const singles = [['hgf', gf], ['agf', gf], ['hga', ga], ['aga', ga]] as const;
	const pairs: Array<[typeof singles[number], typeof singles[number]]> = [[singles[0], singles[1]], [singles[0], singles[2]], [singles[0], singles[3]], [singles[1], singles[2]], [singles[1], singles[3]], [singles[2], singles[3]]];
	return [
		...singles.flatMap(([metric, values]) => values.map((minimum) => make(market, [{ metric, minimum }]))),
		...pairs.flatMap(([[left, leftValues], [right, rightValues]]) => leftValues.flatMap((leftMinimum) => rightValues.map((rightMinimum) => make(market, [{ metric: left, minimum: leftMinimum }, { metric: right, minimum: rightMinimum }])))),
		make(market, [{ metric: 'hcs0' }]), make(market, [{ metric: 'acs0' }]), make(market, [{ metric: 'hcs0' }, { metric: 'acs0' }]),
		make(market, [{ metric: 'hfts0' }]), make(market, [{ metric: 'afts0' }]), make(market, [{ metric: 'hfts0' }, { metric: 'afts0' }]), make(market, [{ metric: 'hcs1' }]), make(market, [{ metric: 'acs1' }])
	];
});
export function matchesOverVenueFormStrategy(snapshot: FixtureStatsSnapshot, strategy: OverVenueFormStrategy) {
	const home = snapshot.home.last5Venue, away = snapshot.away.last5Venue;
	if (home.played !== 5 || away.played !== 5) return false;
	const legacyHome = home as typeof home & { cs?: number; fts?: number }, legacyAway = away as typeof away & { cs?: number; fts?: number };
	const value = (metric: OverVenueFormStrategy['conditions'][number]['metric']) => ({ hgf: home.goalsFor / 5, hga: home.goalsAgainst / 5, agf: away.goalsFor / 5, aga: away.goalsAgainst / 5, hcs0: home.cleanSheets ?? legacyHome.cs ?? 0, acs0: away.cleanSheets ?? legacyAway.cs ?? 0, hcs1: home.cleanSheets ?? legacyHome.cs ?? 0, acs1: away.cleanSheets ?? legacyAway.cs ?? 0, hfts0: home.failedToScore ?? legacyHome.fts ?? 0, afts0: away.failedToScore ?? legacyAway.fts ?? 0 })[metric];
	return strategy.conditions.every((condition) => condition.minimum !== undefined ? value(condition.metric) >= condition.minimum : condition.metric.endsWith('cs0') || condition.metric.endsWith('fts0') ? value(condition.metric) === 0 : value(condition.metric) <= 1);
}
