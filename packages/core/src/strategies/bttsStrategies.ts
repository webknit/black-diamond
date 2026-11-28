import type { FixtureStatsSnapshot } from '../types/fixtureStatsSnapshot.js';

export type BttsStrategyVariation = {
	id: string;
	title: string;
	description: string;
	scoringThreshold?: number;
	defensiveThreshold?: number;
	cleanSheetRateThreshold?: number;
	awayGoalsForMaximumExclusive?: number;
	awayGoalsAgainstMaximumExclusive?: number;
	bttsRateThreshold?: number;
	bttsRateSample?: 'venue' | 'overall';
	sample: 'last5' | 'season';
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

const scoringThresholds = [0.7, 0.9, 1, 1.3, 1.5, 1.7] as const;
const defensiveThresholds = [0.7, 0.9, 1, 1.3] as const;

function createVariation(
	scoringThreshold: number | undefined,
	defensiveThreshold: number | undefined,
	sample: BttsStrategyVariation['sample']
): BttsStrategyVariation {
	const requirements = [
		scoringThreshold === undefined ? null : `Both teams: score >= ${scoringThreshold}`,
		defensiveThreshold === undefined ? null : `Both teams: concede >= ${defensiveThreshold}`
	].filter((requirement): requirement is string => requirement !== null);

	return {
		id: `btts-${[
			scoringThreshold === undefined ? null : `score${scoringThreshold}`,
			defensiveThreshold === undefined ? null : `concede${defensiveThreshold}`,
			sample
		]
			.filter(Boolean)
			.join('-')}`,
		title: sample === 'last5' ? requirements.join(' · ') : `${requirements.join(' · ')} · season`,
		description: `${sample === 'last5' ? 'Last 5' : 'Season'} relevant-venue matches must meet: ${requirements.join('; ')}.`,
		scoringThreshold,
		defensiveThreshold,
		sample
	};
}

function createBttsRateVariation(
	threshold: number,
	bttsRateSample: NonNullable<BttsStrategyVariation['bttsRateSample']>
): BttsStrategyVariation {
	const venueSpecific = bttsRateSample === 'venue';
	return {
		id: `btts-rate${threshold}-${venueSpecific ? 'last5' : 'overall-last5'}`,
		title: venueSpecific
			? `Both teams: last 5 H/A BTTS >= ${threshold}%`
			: `Both teams: overall last 5 BTTS >= ${threshold}%`,
		description: venueSpecific
			? `Each team recorded BTTS in at least ${threshold}% of its previous 5 relevant-venue matches.`
			: `Each team recorded BTTS in at least ${threshold}% of its previous 5 matches, regardless of venue.`,
		bttsRateThreshold: threshold,
		bttsRateSample,
		sample: 'last5'
	};
}

const researchGoalThresholds = [0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2] as const;
const researchGoalRanges = researchGoalThresholds.slice(0, -1).map((minimum, index) => ({
	minimum,
	maximumExclusive: researchGoalThresholds[index + 1]
}));

function formatResearchNumber(value: number) {
	return value.toFixed(1);
}

function createVenueResearchVariations(): BttsStrategyVariation[] {
	return (['home', 'away'] as const).flatMap((team) =>
		(['goalsFor', 'goalsAgainst'] as const).flatMap((metric) => {
			const venue = team === 'home' ? 'home' : 'away';
			const metricLabel = metric === 'goalsFor' ? 'GF' : 'GA';
			const baseId = `btts-${team}-${metric === 'goalsFor' ? 'gf' : 'ga'}`;
			const baseTitle = `${team === 'home' ? 'Home' : 'Away'} last 5 ${venue}: ${metricLabel}`;
			return [
				...researchGoalThresholds
					.filter((value) => !(team === 'away' && metric === 'goalsAgainst' && value === 1))
					.map((value) => ({
					id: `${baseId}-under${formatResearchNumber(value)}-last5`,
					title: `${baseTitle} < ${formatResearchNumber(value)}`,
					description: `${baseTitle} was under ${formatResearchNumber(value)} per match across the previous 5 relevant-venue matches.`,
					sample: 'last5' as const,
					researchCondition: { team, metric, operator: 'under' as const, value }
					})),
				...researchGoalThresholds.map((value) => ({
					id: `${baseId}-atleast${formatResearchNumber(value)}-last5`,
					title: `${baseTitle} ≥ ${formatResearchNumber(value)}`,
					description: `${baseTitle} was at least ${formatResearchNumber(value)} per match across the previous 5 relevant-venue matches.`,
					sample: 'last5' as const,
					researchCondition: { team, metric, operator: 'atLeast' as const, value }
				})),
				...researchGoalRanges.map(({ minimum, maximumExclusive }) => ({
					id: `${baseId}-${formatResearchNumber(minimum)}-to-${(maximumExclusive - 0.01).toFixed(2)}-last5`,
					title: `${baseTitle} ${formatResearchNumber(minimum)}–${(maximumExclusive - 0.01).toFixed(2)}`,
					description: `${baseTitle} was at least ${formatResearchNumber(minimum)} and under ${formatResearchNumber(maximumExclusive)} per match across the previous 5 relevant-venue matches.`,
					sample: 'last5' as const,
					researchCondition: { team, metric, operator: 'range' as const, minimum, maximumExclusive }
				}))
			];
		}),
	);
}

function createVenueCountResearchVariations(): BttsStrategyVariation[] {
	return (['home', 'away'] as const).flatMap((team) =>
		(['cleanSheets', 'failedToScore'] as const).flatMap((metric) => {
			const venue = team === 'home' ? 'home' : 'away';
			const label = metric === 'cleanSheets' ? 'clean sheets' : 'failed to score';
			const metricId = metric === 'cleanSheets' ? 'clean-sheets' : 'failed-to-score';
			const baseId = `btts-${team}-${metricId}`;
			const baseTitle = `${team === 'home' ? 'Home' : 'Away'} last 5 ${venue}: ${label}`;
			return [
				{ id: `${baseId}-exactly0-last5`, title: `${baseTitle} = 0`, description: `${baseTitle} exactly 0 across the previous 5 relevant-venue matches.`, sample: 'last5' as const, researchCondition: { team, metric, operator: 'exactly' as const, value: 0 } },
				...[1, 2, 3].map((value) => ({ id: `${baseId}-atleast${value}-last5`, title: `${baseTitle} ≥ ${value}`, description: `${baseTitle} at least ${value} across the previous 5 relevant-venue matches.`, sample: 'last5' as const, researchCondition: { team, metric, operator: 'atLeast' as const, value } }))
			];
		})
	);
}

export const bttsStrategyVariations: BttsStrategyVariation[] = [
	...createVenueResearchVariations(),
	...createVenueCountResearchVariations(),
	...([40, 60, 80] as const).map((threshold) => createBttsRateVariation(threshold, 'venue')),
	...([40, 60, 80] as const).map((threshold) => createBttsRateVariation(threshold, 'overall')),
	...scoringThresholds.map((threshold) => createVariation(threshold, undefined, 'last5')),
	...defensiveThresholds.map((threshold) => createVariation(undefined, threshold, 'last5')),
	...scoringThresholds.flatMap((scoringThreshold) =>
		defensiveThresholds.map((defensiveThreshold) =>
			createVariation(scoringThreshold, defensiveThreshold, 'last5')
		)
	),
	{
		id: 'btts-cleanSheets40-last5',
		title: 'At least one team: kept a clean sheet in >= 40% of last 5',
		description: 'At least one team kept a clean sheet in at least 2 of its previous 5 relevant-venue matches.',
		cleanSheetRateThreshold: 40,
		sample: 'last5'
	},
	{
		id: 'btts-away-ga-under1-last5',
		title: 'Away last 5 away: GA < 1.0',
		description: 'Away team conceded fewer than 1.0 goals per match across its previous 5 away matches.',
		awayGoalsAgainstMaximumExclusive: 1,
		sample: 'last5'
	},
	{
		id: 'btts-away-gf-under1.4-ga-under1.4-last5',
		title: 'Away last 5 away: GF < 1.4 · GA < 1.4',
		description: 'Away team scored and conceded fewer than 1.4 goals per match across its previous 5 away matches.',
		awayGoalsForMaximumExclusive: 1.4,
		awayGoalsAgainstMaximumExclusive: 1.4,
		sample: 'last5'
	}
];

function average(goals: number, played: number) {
	return played === 0 ? null : goals / played;
}

function bothMeetThreshold(values: Array<number | null>, threshold: number) {
	return values.every((value) => value !== null && value >= threshold);
}

function cleanSheetRate(record: FixtureStatsSnapshot['home']['last5Venue']) {
	const legacyRecord = record as typeof record & { cs?: number };
	const cleanSheets = record.cleanSheets ?? legacyRecord.cs ?? 0;
	return record.played === 0 ? null : (cleanSheets / record.played) * 100;
}

function researchValue(record: FixtureStatsSnapshot['home']['last5Venue'], metric: VenueResearchMetric) {
	if (metric === 'goalsFor') return average(record.goalsFor, record.played);
	if (metric === 'goalsAgainst') return average(record.goalsAgainst, record.played);
	const legacyRecord = record as typeof record & { cs?: number; fts?: number };
	return metric === 'cleanSheets'
		? record.cleanSheets ?? legacyRecord.cs ?? 0
		: record.failedToScore ?? legacyRecord.fts ?? 0;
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

export function matchesBttsStrategyVariation(
	snapshot: FixtureStatsSnapshot,
	variation: BttsStrategyVariation
) {
	if (variation.researchCondition) return matchesResearchCondition(snapshot, variation.researchCondition);
	const home = variation.sample === 'last5' ? snapshot.home.last5Venue : snapshot.home.fixtures.home;
	const away = variation.sample === 'last5' ? snapshot.away.last5Venue : snapshot.away.fixtures.away;
	if (!home || !away) return false;

	if (variation.bttsRateThreshold !== undefined) {
		const useVenueForm = variation.bttsRateSample !== 'overall';
		const homeForm = useVenueForm ? snapshot.home.last5Venue : snapshot.home.last5;
		const awayForm = useVenueForm ? snapshot.away.last5Venue : snapshot.away.last5;
		const homeBttsRate = useVenueForm
			? snapshot.home.last5Venue.summary.btts.percentage
			: snapshot.home.last5.btts.percentage;
		const awayBttsRate = useVenueForm
			? snapshot.away.last5Venue.summary.btts.percentage
			: snapshot.away.last5.btts.percentage;
		if (homeForm.played !== 5 || awayForm.played !== 5) return false;
		if (
			homeBttsRate < variation.bttsRateThreshold ||
			awayBttsRate < variation.bttsRateThreshold
		) {
			return false;
		}
	}

	if (
		variation.scoringThreshold !== undefined &&
		!bothMeetThreshold(
			[average(home.goalsFor, home.played), average(away.goalsFor, away.played)],
			variation.scoringThreshold
		)
	) {
		return false;
	}

	if (
		variation.defensiveThreshold !== undefined &&
		!bothMeetThreshold(
			[average(home.goalsAgainst, home.played), average(away.goalsAgainst, away.played)],
			variation.defensiveThreshold
		)
	) {
		return false;
	}

	if (
		variation.cleanSheetRateThreshold !== undefined &&
		![cleanSheetRate(snapshot.home.last5Venue), cleanSheetRate(snapshot.away.last5Venue)].some(
			(rate) => rate !== null && rate >= variation.cleanSheetRateThreshold!
		)
	) {
		return false;
	}

	if (
		variation.awayGoalsForMaximumExclusive !== undefined &&
		(average(snapshot.away.last5Venue.goalsFor, snapshot.away.last5Venue.played) ?? Infinity) >= variation.awayGoalsForMaximumExclusive
	) {
		return false;
	}

	if (
		variation.awayGoalsAgainstMaximumExclusive !== undefined &&
		(average(snapshot.away.last5Venue.goalsAgainst, snapshot.away.last5Venue.played) ?? Infinity) >= variation.awayGoalsAgainstMaximumExclusive
	) {
		return false;
	}

	return true;
}
