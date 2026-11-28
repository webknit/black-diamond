import type { FixtureStatsSnapshot } from '../types/fixtureStatsSnapshot.js';

type LowMetric = 'btts' | 'scoring' | 'defensive' | 'failedToScore' | 'cleanSheets' | 'combined' | 'homeProfile' | 'defensiveProfile' | 'research';

export type BttnsStrategyVariation = {
	id: string;
	title: string;
	description: string;
	metric: LowMetric;
	threshold: number;
	bttsRateSample?: 'venue' | 'overall';
	researchCondition?: VenueResearchCondition;
};

type VenueResearchMetric = 'goalsFor' | 'goalsAgainst' | 'cleanSheets' | 'failedToScore';
type VenueResearchCondition = {
	team: 'home' | 'away';
	metric: VenueResearchMetric;
	operator: 'under' | 'atLeast' | 'range' | 'exactly';
	value?: number;
	minimum?: number;
	maximumExclusive?: number;
};

const lowGoalThresholds = [0.5, 0.7, 0.9] as const;
const researchGoalThresholds = [0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2] as const;
const researchGoalRanges = researchGoalThresholds.slice(0, -1).map((minimum, index) => ({ minimum, maximumExclusive: researchGoalThresholds[index + 1] }));

function formatResearchNumber(value: number) { return value.toFixed(1); }

function createVenueResearchVariations(): BttnsStrategyVariation[] {
	return (['home', 'away'] as const).flatMap((team) =>
		(['goalsFor', 'goalsAgainst'] as const).flatMap((metric) => {
			const venue = team === 'home' ? 'home' : 'away';
			const metricLabel = metric === 'goalsFor' ? 'GF' : 'GA';
			const baseId = `bttns-${team}-${metric === 'goalsFor' ? 'gf' : 'ga'}`;
			const baseTitle = `${team === 'home' ? 'Home' : 'Away'} last 5 ${venue}: ${metricLabel}`;
			return [
				...researchGoalThresholds.map((value) => ({ id: `${baseId}-under${formatResearchNumber(value)}-last5`, title: `${baseTitle} < ${formatResearchNumber(value)}`, description: `${baseTitle} was under ${formatResearchNumber(value)} per match across the previous 5 relevant-venue matches.`, metric: 'research' as LowMetric, threshold: 0, researchCondition: { team, metric, operator: 'under' as const, value } })),
				...researchGoalThresholds.map((value) => ({ id: `${baseId}-atleast${formatResearchNumber(value)}-last5`, title: `${baseTitle} ≥ ${formatResearchNumber(value)}`, description: `${baseTitle} was at least ${formatResearchNumber(value)} per match across the previous 5 relevant-venue matches.`, metric: 'research' as LowMetric, threshold: 0, researchCondition: { team, metric, operator: 'atLeast' as const, value } })),
				...researchGoalRanges.map(({ minimum, maximumExclusive }) => ({ id: `${baseId}-${formatResearchNumber(minimum)}-to-${(maximumExclusive - 0.01).toFixed(2)}-last5`, title: `${baseTitle} ${formatResearchNumber(minimum)}–${(maximumExclusive - 0.01).toFixed(2)}`, description: `${baseTitle} was at least ${formatResearchNumber(minimum)} and under ${formatResearchNumber(maximumExclusive)} per match across the previous 5 relevant-venue matches.`, metric: 'research' as LowMetric, threshold: 0, researchCondition: { team, metric, operator: 'range' as const, minimum, maximumExclusive } }))
			];
		})
	);
}

function createVenueCountResearchVariations(): BttnsStrategyVariation[] {
	return (['home', 'away'] as const).flatMap((team) =>
		(['cleanSheets', 'failedToScore'] as const).flatMap((metric) => {
			const venue = team === 'home' ? 'home' : 'away';
			const label = metric === 'cleanSheets' ? 'clean sheets' : 'failed to score';
			const metricId = metric === 'cleanSheets' ? 'clean-sheets' : 'failed-to-score';
			const baseId = `bttns-${team}-${metricId}`;
			const baseTitle = `${team === 'home' ? 'Home' : 'Away'} last 5 ${venue}: ${label}`;
			return [
				{ id: `${baseId}-exactly0-last5`, title: `${baseTitle} = 0`, description: `${baseTitle} exactly 0 across the previous 5 relevant-venue matches.`, metric: 'research' as LowMetric, threshold: 0, researchCondition: { team, metric, operator: 'exactly' as const, value: 0 } },
				...[1, 2, 3].map((value) => ({ id: `${baseId}-atleast${value}-last5`, title: `${baseTitle} ≥ ${value}`, description: `${baseTitle} at least ${value} across the previous 5 relevant-venue matches.`, metric: 'research' as LowMetric, threshold: 0, researchCondition: { team, metric, operator: 'atLeast' as const, value } }))
			];
		})
	);
}

function createVariation(
	metric: Exclude<LowMetric, 'combined' | 'homeProfile' | 'defensiveProfile' | 'research'>,
	threshold: number,
	bttsRateSample: NonNullable<BttnsStrategyVariation['bttsRateSample']> = 'venue'
): BttnsStrategyVariation {
	const metricDetails = {
		btts: {
			title:
				bttsRateSample === 'venue'
					? `At least one team: last 5 H/A BTTS <= ${threshold}%`
					: `At least one team: overall last 5 BTTS <= ${threshold}%`,
			description:
				bttsRateSample === 'venue'
					? `At least one team recorded BTTS in no more than ${threshold}% of its previous 5 relevant-venue matches.`
					: `At least one team recorded BTTS in no more than ${threshold}% of its previous 5 matches, regardless of venue.`
		},
		scoring: {
			title: `At least one team: score <= ${threshold}`,
			description: `At least one team scored no more than ${threshold} goals per previous relevant-venue match across its last 5.`
		},
		defensive: {
			title: `At least one team: concede <= ${threshold}`,
			description: `At least one team conceded no more than ${threshold} goals per previous relevant-venue match across its last 5.`
		},
		failedToScore: {
			title: `At least one team: failed to score in >= ${threshold}% of last 5`,
			description: `At least one team failed to score in at least ${threshold}% of its previous 5 relevant-venue matches.`
		},
		cleanSheets: {
			title: `At least one team: kept a clean sheet in >= ${threshold}% of last 5`,
			description: `At least one team kept a clean sheet in at least ${threshold}% of its previous 5 relevant-venue matches.`
		}
	} as const;

	return {
		id: `bttns-${metric}${threshold}-${metric === 'btts' && bttsRateSample === 'overall' ? 'overall-last5' : 'last5'}`,
		...metricDetails[metric],
		metric,
		threshold,
		...(metric === 'btts' ? { bttsRateSample } : {})
	};
}

export const bttnsStrategyVariations: BttnsStrategyVariation[] = [
	...createVenueResearchVariations(),
	...createVenueCountResearchVariations(),
	...([20, 40] as const).flatMap((threshold) => [
		createVariation('btts', threshold, 'venue'),
		createVariation('btts', threshold, 'overall')
	]),
	...lowGoalThresholds.map((threshold) => createVariation('scoring', threshold)),
	...lowGoalThresholds.map((threshold) => createVariation('defensive', threshold)),
	...([40, 60, 80] as const).map((threshold) => createVariation('failedToScore', threshold)),
	...([40, 60, 80] as const).map((threshold) => createVariation('cleanSheets', threshold)),
	{
		id: 'bttns-score0.7-concede0.7-last5',
		title: 'At least one team: score <= 0.7 · At least one team: concede <= 0.7',
		description:
			'Across the previous 5 relevant-venue matches, at least one team must meet each low-scoring and low-conceding condition.',
		metric: 'combined',
		threshold: 0.7
	},
	{
		id: 'bttns-home-gf-under1.4-ga-under1.2-last5',
		title: 'Home last 5 home: GF < 1.4 · GA < 1.2',
		description: 'Home team scored fewer than 1.4 and conceded fewer than 1.2 goals per match across its previous 5 home matches.',
		metric: 'homeProfile',
		threshold: 0
	},
	{
		id: 'bttns-home-ga1.6-away-ga0.8-last5',
		title: 'Home last 5 home: GA >= 1.6 · Away last 5 away: GA >= 0.8',
		description: 'Home team conceded at least 1.6 goals per home match and away team conceded at least 0.8 goals per away match across their previous 5 relevant-venue matches.',
		metric: 'defensiveProfile',
		threshold: 0
	}
];

function average(goals: number, played: number) {
	return played === 0 ? null : goals / played;
}

function atLeastOneAtOrBelow(values: Array<number | null>, threshold: number) {
	return values.some((value) => value !== null && value <= threshold);
}

function atLeastOneAtOrAbove(values: Array<number | null>, threshold: number) {
	return values.some((value) => value !== null && value >= threshold);
}

function failedToScoreRate(record: FixtureStatsSnapshot['home']['last5Venue']) {
	// Older saved snapshots used the short `fts` key. Retaining that fallback means
	// the strategy can assess the existing history as well as newly synced data.
	const legacyRecord = record as typeof record & { fts?: number };
	const failedToScore = record.failedToScore ?? legacyRecord.fts ?? 0;
	return record.played === 0 ? null : (failedToScore / record.played) * 100;
}

function cleanSheetRate(record: FixtureStatsSnapshot['home']['last5Venue']) {
	// Older saved snapshots used the short `cs` key. Keep them useful for
	// historical assessment while new snapshots use the explicit field.
	const legacyRecord = record as typeof record & { cs?: number };
	const cleanSheets = record.cleanSheets ?? legacyRecord.cs ?? 0;
	return record.played === 0 ? null : (cleanSheets / record.played) * 100;
}

function researchValue(record: FixtureStatsSnapshot['home']['last5Venue'], metric: VenueResearchMetric) {
	if (metric === 'goalsFor') return average(record.goalsFor, record.played);
	if (metric === 'goalsAgainst') return average(record.goalsAgainst, record.played);
	const legacyRecord = record as typeof record & { cs?: number; fts?: number };
	return metric === 'cleanSheets' ? record.cleanSheets ?? legacyRecord.cs ?? 0 : record.failedToScore ?? legacyRecord.fts ?? 0;
}

function matchesResearchCondition(snapshot: FixtureStatsSnapshot, condition: VenueResearchCondition) {
	const record = condition.team === 'home' ? snapshot.home.last5Venue : snapshot.away.last5Venue;
	if (record.played !== 5) return false;
	const value = researchValue(record, condition.metric);
	if (value === null) return false;
	if (condition.operator === 'under') return value < condition.value!;
	if (condition.operator === 'atLeast') return value >= condition.value!;
	if (condition.operator === 'range') return value >= condition.minimum! && value < condition.maximumExclusive!;
	return value === condition.value;
}

export function matchesBttnsStrategyVariation(
	snapshot: FixtureStatsSnapshot,
	variation: BttnsStrategyVariation
) {
	if (variation.researchCondition) return matchesResearchCondition(snapshot, variation.researchCondition);
	const home = snapshot.home.last5Venue;
	const away = snapshot.away.last5Venue;
	if (home.played !== 5 || away.played !== 5) return false;

	const bttsRates =
		variation.bttsRateSample === 'overall'
			? [snapshot.home.last5.btts.percentage, snapshot.away.last5.btts.percentage]
			: [home.summary.btts.percentage, away.summary.btts.percentage];
	const scoringAverages = [average(home.goalsFor, home.played), average(away.goalsFor, away.played)];
	const defensiveAverages = [
		average(home.goalsAgainst, home.played),
		average(away.goalsAgainst, away.played)
	];
	const failedToScoreRates = [failedToScoreRate(home), failedToScoreRate(away)];
	const cleanSheetRates = [cleanSheetRate(home), cleanSheetRate(away)];
	if (variation.metric === 'homeProfile') {
		return (average(home.goalsFor, home.played) ?? Infinity) < 1.4 && (average(home.goalsAgainst, home.played) ?? Infinity) < 1.2;
	}
	if (variation.metric === 'defensiveProfile') {
		return (average(home.goalsAgainst, home.played) ?? -Infinity) >= 1.6 && (average(away.goalsAgainst, away.played) ?? -Infinity) >= 0.8;
	}

	if (variation.metric === 'btts') {
		if (variation.bttsRateSample === 'overall' && (snapshot.home.last5.played !== 5 || snapshot.away.last5.played !== 5)) {
			return false;
		}
		return atLeastOneAtOrBelow(bttsRates, variation.threshold);
	}
	if (variation.metric === 'scoring') return atLeastOneAtOrBelow(scoringAverages, variation.threshold);
	if (variation.metric === 'defensive') return atLeastOneAtOrBelow(defensiveAverages, variation.threshold);
	if (variation.metric === 'failedToScore') {
		return atLeastOneAtOrAbove(failedToScoreRates, variation.threshold);
	}
	if (variation.metric === 'cleanSheets') {
		return atLeastOneAtOrAbove(cleanSheetRates, variation.threshold);
	}

	return (
		atLeastOneAtOrBelow(scoringAverages, variation.threshold) &&
		atLeastOneAtOrBelow(defensiveAverages, variation.threshold)
	);
}
