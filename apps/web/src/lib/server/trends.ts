import { getRecentTeamFixturesBefore } from '@black-diamond/database/fixtures';
import type { Fixture } from '@black-diamond/core/fixture';

type TeamSide = 'home' | 'away';

export type FixtureTrend = {
	team: TeamSide;
	label: string;
	evidence: string;
};

export type FixtureWithTrends = {
	id: number;
	timestamp: number;
	leagueName: string;
	homeTeamName: string;
	awayTeamName: string;
	trends: FixtureTrend[];
};

function hasScore(fixture: Fixture): fixture is Fixture & { goals: { home: number; away: number } } {
	return fixture.goals.home !== null && fixture.goals.away !== null;
}

function resultFor(fixture: Fixture & { goals: { home: number; away: number } }, teamId: number) {
	const isHome = fixture.teams.home.id === teamId;
	const scored = isHome ? fixture.goals.home : fixture.goals.away;
	const conceded = isHome ? fixture.goals.away : fixture.goals.home;
	return scored === conceded ? 'D' : scored > conceded ? 'W' : 'L';
}

function leadingRun(fixtures: Fixture[], teamId: number, predicate: (result: 'W' | 'D' | 'L') => boolean) {
	let length = 0;
	for (const fixture of fixtures) {
		if (!hasScore(fixture) || !predicate(resultFor(fixture, teamId))) break;
		length += 1;
	}
	return length;
}

function leadingFixtureRun(fixtures: Fixture[], predicate: (fixture: Fixture & { goals: { home: number; away: number } }) => boolean) {
	let length = 0;
	for (const fixture of fixtures) {
		if (!hasScore(fixture) || !predicate(fixture)) break;
		length += 1;
	}
	return length;
}

function scoreEvidence(fixtures: Fixture[]) {
	return fixtures
		.filter(hasScore)
		.map((fixture) => `${fixture.goals.home}-${fixture.goals.away}`)
		.join(', ');
}

function resultEvidence(fixtures: Fixture[], teamId: number) {
	return fixtures.filter(hasScore).map((fixture) => resultFor(fixture, teamId)).join(' ');
}

function evaluateTeam(
	team: TeamSide,
	teamId: number,
	fixtures: Fixture[],
	scopeLabel = '',
): FixtureTrend[] {
	const completedFixtures = fixtures.filter(hasScore);
	const trends: FixtureTrend[] = [];
	const add = (label: string, evidence: string) => trends.push({ team, label, evidence });
	const scope = scopeLabel ? ` ${scopeLabel}` : '';

	const over25Run = leadingFixtureRun(completedFixtures, (fixture) => fixture.goals.home + fixture.goals.away > 2.5);
	if (over25Run >= 3) add(`Over 2.5 goals in last ${over25Run}${scope}`, scoreEvidence(completedFixtures.slice(0, over25Run)));

	const under25Run = leadingFixtureRun(completedFixtures, (fixture) => fixture.goals.home + fixture.goals.away < 2.5);
	if (under25Run >= 3) add(`Under 2.5 goals in last ${under25Run}${scope}`, scoreEvidence(completedFixtures.slice(0, under25Run)));

	const bttsRun = leadingFixtureRun(completedFixtures, (fixture) => fixture.goals.home > 0 && fixture.goals.away > 0);
	if (bttsRun >= 3) add(`BTTS in last ${bttsRun}${scope}`, scoreEvidence(completedFixtures.slice(0, bttsRun)));

	const bttsNoRun = leadingFixtureRun(completedFixtures, (fixture) => fixture.goals.home === 0 || fixture.goals.away === 0);
	if (bttsNoRun >= 3) add(`BTTS No in last ${bttsNoRun}${scope}`, scoreEvidence(completedFixtures.slice(0, bttsNoRun)));

	const losingRun = leadingRun(completedFixtures, teamId, (result) => result === 'L');
	if (losingRun >= 3) add(`Lost in last ${losingRun}${scope}`, resultEvidence(completedFixtures.slice(0, losingRun), teamId));

	const winningRun = leadingRun(completedFixtures, teamId, (result) => result === 'W');
	if (winningRun >= 3) add(`Won in last ${winningRun}${scope}`, resultEvidence(completedFixtures.slice(0, winningRun), teamId));

	const drawRun = leadingRun(completedFixtures, teamId, (result) => result === 'D');
	if (drawRun >= 3) add(`Drawn in last ${drawRun}${scope}`, resultEvidence(completedFixtures.slice(0, drawRun), teamId));

	const unbeatenRun = leadingRun(completedFixtures, teamId, (result) => result !== 'L');
	if (unbeatenRun >= 5) add(`Unbeaten in last ${unbeatenRun}${scope}`, resultEvidence(completedFixtures.slice(0, unbeatenRun), teamId));

	const winlessRun = leadingRun(completedFixtures, teamId, (result) => result !== 'W');
	if (winlessRun >= 5) add(`Winless in last ${winlessRun}${scope}`, resultEvidence(completedFixtures.slice(0, winlessRun), teamId));

	const failedToScoreRun = leadingFixtureRun(completedFixtures, (fixture) =>
		(fixture.teams.home.id === teamId ? fixture.goals.home : fixture.goals.away) === 0
	);
	if (failedToScoreRun >= 3) add(`Failed to score in last ${failedToScoreRun}${scope}`, scoreEvidence(completedFixtures.slice(0, failedToScoreRun)));

	const scoringRun = leadingFixtureRun(completedFixtures, (fixture) =>
		(fixture.teams.home.id === teamId ? fixture.goals.home : fixture.goals.away) > 0
	);
	if (scoringRun >= 3) add(`Scored in last ${scoringRun}${scope}`, scoreEvidence(completedFixtures.slice(0, scoringRun)));

	const cleanSheetRun = leadingFixtureRun(completedFixtures, (fixture) =>
		(fixture.teams.home.id === teamId ? fixture.goals.away : fixture.goals.home) === 0
	);
	if (cleanSheetRun >= 3) add(`Clean sheets in last ${cleanSheetRun}${scope}`, scoreEvidence(completedFixtures.slice(0, cleanSheetRun)));

	return trends;
}

export async function getFixtureTrends(fixture: Fixture): Promise<FixtureWithTrends> {
	const [homeOverall, homeVenue, awayOverall, awayVenue] = await Promise.all([
		getRecentTeamFixturesBefore(fixture.league.id, fixture.league.season, fixture.teams.home.id, fixture.fixture.timestamp, 'overall', 7),
		getRecentTeamFixturesBefore(fixture.league.id, fixture.league.season, fixture.teams.home.id, fixture.fixture.timestamp, 'home', 7),
		getRecentTeamFixturesBefore(fixture.league.id, fixture.league.season, fixture.teams.away.id, fixture.fixture.timestamp, 'overall', 7),
		getRecentTeamFixturesBefore(fixture.league.id, fixture.league.season, fixture.teams.away.id, fixture.fixture.timestamp, 'away', 7)
	]);

	return {
		id: fixture.fixture.id,
		timestamp: fixture.fixture.timestamp,
		leagueName: fixture.league.name,
		homeTeamName: fixture.teams.home.name,
		awayTeamName: fixture.teams.away.name,
		trends: [
			...evaluateTeam('home', fixture.teams.home.id, homeVenue, 'H'),
			...evaluateTeam('away', fixture.teams.away.id, awayVenue, 'A'),
			...evaluateTeam('home', fixture.teams.home.id, homeOverall),
			...evaluateTeam('away', fixture.teams.away.id, awayOverall)
		]
	};
}
