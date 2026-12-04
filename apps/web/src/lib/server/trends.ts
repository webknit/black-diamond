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
	overall: Fixture[],
	venue: Fixture[],
): FixtureTrend[] {
	const completedOverall = overall.filter(hasScore);
	const lastThree = completedOverall.slice(0, 3);
	const lastFive = completedOverall.slice(0, 5);
	const trends: FixtureTrend[] = [];
	const add = (label: string, evidence: string) => trends.push({ team, label, evidence });

	if (lastThree.length === 3 && lastThree.every((fixture) => fixture.goals.home + fixture.goals.away > 2.5)) add('Over 2.5 goals in last 3', scoreEvidence(lastThree));
	if (lastFive.length === 5 && lastFive.every((fixture) => fixture.goals.home + fixture.goals.away > 2.5)) add('Over 2.5 goals in last 5', scoreEvidence(lastFive));
	if (lastThree.length === 3 && lastThree.every((fixture) => fixture.goals.home + fixture.goals.away < 2.5)) add('Under 2.5 goals in last 3', scoreEvidence(lastThree));
	if (lastThree.length === 3 && lastThree.every((fixture) => fixture.goals.home > 0 && fixture.goals.away > 0)) add('BTTS in last 3', scoreEvidence(lastThree));
	if (lastThree.length === 3 && lastThree.every((fixture) => fixture.goals.home === 0 || fixture.goals.away === 0)) add('BTTS No in last 3', scoreEvidence(lastThree));

	const losingRun = leadingRun(completedOverall, teamId, (result) => result === 'L');
	if (losingRun >= 3) add(`Losing streak: ${losingRun}`, resultEvidence(completedOverall.slice(0, losingRun), teamId));

	const unbeatenRun = leadingRun(completedOverall, teamId, (result) => result !== 'L');
	if (unbeatenRun >= 5) add(`Unbeaten in ${unbeatenRun}`, resultEvidence(completedOverall.slice(0, unbeatenRun), teamId));

	const winlessRun = leadingRun(completedOverall, teamId, (result) => result !== 'W');
	if (winlessRun >= 5) add(`Winless in ${winlessRun}`, resultEvidence(completedOverall.slice(0, winlessRun), teamId));

	const venueUnbeatenRun = leadingRun(venue, teamId, (result) => result !== 'L');
	if (venueUnbeatenRun >= 5) add(`Unbeaten in ${team} ${venueUnbeatenRun}`, resultEvidence(venue.slice(0, venueUnbeatenRun), teamId));

	if (lastThree.length === 3 && lastThree.every((fixture) => (fixture.teams.home.id === teamId ? fixture.goals.home : fixture.goals.away) === 0)) add('Failed to score in last 3', scoreEvidence(lastThree));
	if (lastThree.length === 3 && lastThree.every((fixture) => (fixture.teams.home.id === teamId ? fixture.goals.home : fixture.goals.away) > 0)) add('Scored in last 3', scoreEvidence(lastThree));
	if (lastThree.length === 3 && lastThree.every((fixture) => (fixture.teams.home.id === teamId ? fixture.goals.away : fixture.goals.home) === 0)) add('Clean sheets in last 3', scoreEvidence(lastThree));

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
			...evaluateTeam('home', fixture.teams.home.id, homeOverall, homeVenue),
			...evaluateTeam('away', fixture.teams.away.id, awayOverall, awayVenue)
		]
	};
}
