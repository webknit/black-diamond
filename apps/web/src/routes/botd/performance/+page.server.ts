import { getBotdPerformanceDays } from '@black-diamond/database/botdPerformanceDays';
import { getFixturesByIds } from '@black-diamond/database/fixtures';
import { botdStrategies, getBettableMinimumOdds, getBotdMarketLabel, getBotdStrategyEvidenceScope, isBotdBaseStrategy, type BotdMarket } from '@black-diamond/core/strategies';
import { getUkDateKey } from '@black-diamond/core/time';
import { chooseFixtureCandidates, diversifyTopCandidates, getTierScore, type BotdCandidate } from '../../../lib/server/botdSelection.js';

const completedStatuses = new Set(['FT', 'AET', 'PEN']);
const categories = [
	{ id: 'top', label: 'Top Picks', description: 'Team-evidence recommendations, diversified to at most two per league.' },
	{ id: 'highConfidence', label: 'High confidence', description: 'Recommendations with 100 or more qualifying historical bets.' },
	{ id: 'strong', label: 'Strong', description: 'Recommendations with 50–99 qualifying historical bets.' },
	{ id: 'eligible', label: 'Eligible', description: 'Recommendations with 30–49 qualifying historical bets.' },
	{ id: 'lowConfidence', label: 'Low confidence', description: 'Recommendations with 20–29 qualifying historical bets.' },
	{ id: 'emerging', label: 'Emerging', description: 'Recommendations with 5–19 qualifying historical bets.' }
] as const;

type Category = (typeof categories)[number];
type Selection = BotdCandidate & { date: string };
type Period = 'this-week' | 'last-week' | 'this-month' | 'all';

const periods: Record<Period, { label: string }> = {
	'this-week': { label: 'This week' },
	'last-week': { label: 'Last week' },
	'this-month': { label: 'This month' },
	all: { label: 'All' }
};

function addDays(date: string, days: number) {
	const result = new Date(`${date}T12:00:00.000Z`);
	result.setUTCDate(result.getUTCDate() + days);
	return result.toISOString().slice(0, 10);
}

function getPeriodBounds(period: Period, today: string) {
	if (period === 'all') return null;
	if (period === 'this-month') return { start: `${today.slice(0, 7)}-01`, end: today };
	const monday = addDays(today, -((new Date(`${today}T12:00:00.000Z`).getUTCDay() + 6) % 7));
	if (period === 'this-week') return { start: monday, end: today };
	return { start: addDays(monday, -7), end: addDays(monday, -1) };
}

function didWin(market: BotdMarket, homeGoals: number, awayGoals: number) {
	const goals = homeGoals + awayGoals;
	return market === 'over2_5' ? goals > 2 : market === 'over3_5' ? goals > 3 : market === 'over1_5' ? goals > 1
		: market === 'over0_5' ? goals > 0 : market === 'under3_5' ? goals < 4 : market === 'under2_5' ? goals < 3
		: market === 'under1_5' ? goals < 2 : market === 'btts' ? homeGoals > 0 && awayGoals > 0 : homeGoals === 0 || awayGoals === 0;
}

function getStrategyTitle(title: string, marketLabel: string) {
	let result = title;
	while (result.startsWith(`${marketLabel} · `)) result = result.slice(marketLabel.length + 3);
	return result;
}

function selectRecommendations(candidates: BotdCandidate[], category: Category['id']) {
	// A fixture can satisfy several highly correlated strategy variations. For a
	// stakeable confidence-band record, retain its single best market/strategy
	// candidate rather than treating each matching signal as a separate bet.
	if (category !== 'top') return chooseFixtureCandidates(candidates.filter((candidate) => candidate.tier === category));
	const recommendations = chooseFixtureCandidates(candidates.filter((candidate) => getTierScore(candidate.tier) >= 3));
	return diversifyTopCandidates(recommendations.filter((candidate) => candidate.evidenceScope !== 'leagueOnly')).slice(0, 10);
}

function getCandidates(day: Awaited<ReturnType<typeof getBotdPerformanceDays>>[number]) {
	return day.fixtures.flatMap((fixture) => fixture.matches.flatMap((match) => {
		const strategy = botdStrategies.find((item) => item.id === match.strategyId);
		if (!strategy || isBotdBaseStrategy(strategy) || match.referenceOdd === null || match.referenceOdd < getBettableMinimumOdds(strategy.market)) return [];
		return [{
			...match,
			fixtureId: fixture.fixtureId,
			leagueId: fixture.leagueId,
			market: strategy.market,
			marketLabel: getBotdMarketLabel(strategy.market),
			strategyTitle: getStrategyTitle(strategy.title, getBotdMarketLabel(strategy.market)),
			evidenceScope: getBotdStrategyEvidenceScope(strategy)
		} satisfies BotdCandidate];
	}));
}

export async function load({ url }: { url: URL }) {
	const requestedPeriod = url.searchParams.get('period');
	const selectedPeriod: Period = requestedPeriod && requestedPeriod in periods ? requestedPeriod as Period : 'all';
	const bounds = getPeriodBounds(selectedPeriod, getUkDateKey(new Date()));
	const botdDays = await getBotdPerformanceDays();
	const replayMetadata = botdDays[0]
		? { strategyVersion: botdDays[0].strategyVersion, replayedAt: botdDays[0].replayedAt }
		: null;
	const filteredBotdDays = bounds
		? botdDays.filter((day) => day.fixtureDate >= bounds.start && day.fixtureDate <= bounds.end)
		: botdDays;
	const selectionsByCategory = new Map<Category['id'], Selection[]>();

	for (const category of categories) {
		const selectionsByKey = new Map<string, Selection>();
		for (const day of filteredBotdDays) {
			for (const selection of selectRecommendations(getCandidates(day), category.id)) {
				// Cached BotD days can retain a rescheduled fixture. The latest slate wins,
				// while confidence-band analysis retains distinct strategy markets per fixture.
				const key = category.id === 'top' ? String(selection.fixtureId) : `${selection.fixtureId}:${selection.strategyId}`;
				selectionsByKey.set(key, { ...selection, date: day.fixtureDate });
			}
		}
		selectionsByCategory.set(category.id, [...selectionsByKey.values()]);
	}

	const fixtureIds = [...new Set([...selectionsByCategory.values()].flatMap((selections) => selections.map((selection) => selection.fixtureId)))];
	const fixtures = await getFixturesByIds(fixtureIds);
	const fixturesById = new Map(fixtures.map((fixture) => [fixture.fixture.id, fixture]));
	const performance = categories.map((category) => {
		const selections = selectionsByCategory.get(category.id) ?? [];
		const marketPerformance = new Map<string, { market: string; selectionCount: number; settledCount: number; wins: number; profitLoss: number; totalOdds: number }>();
		const leaguePerformance = new Map<string, { league: string; selectionCount: number; settledCount: number; wins: number; profitLoss: number }>();
		for (const selection of selections) {
			const current = marketPerformance.get(selection.marketLabel) ?? { market: selection.marketLabel, selectionCount: 0, settledCount: 0, wins: 0, profitLoss: 0, totalOdds: 0 };
			current.selectionCount++;
			marketPerformance.set(selection.marketLabel, current);
			const fixture = fixturesById.get(selection.fixtureId);
			if (!fixture) continue;
			const league = leaguePerformance.get(fixture.league.name) ?? { league: fixture.league.name, selectionCount: 0, settledCount: 0, wins: 0, profitLoss: 0 };
			league.selectionCount++;
			leaguePerformance.set(fixture.league.name, league);
		}
		const settled = selections.flatMap((selection) => {
			const fixture = fixturesById.get(selection.fixtureId);
			if (!fixture || !completedStatuses.has(fixture.fixture.status.short) || fixture.goals.home === null || fixture.goals.away === null) return [];
			const won = didWin(selection.market, fixture.goals.home, fixture.goals.away);
			const odd = selection.referenceOdd!;
			const current = marketPerformance.get(selection.marketLabel)!;
			current.settledCount++;
			current.wins += Number(won);
			current.profitLoss += won ? odd - 1 : -1;
			current.totalOdds += odd;
			const league = leaguePerformance.get(fixture.league.name)!;
			league.settledCount++;
			league.wins += Number(won);
			league.profitLoss += won ? odd - 1 : -1;
			return [{ date: selection.date, odd, won }];
		});
		const wins = settled.filter((selection) => selection.won).length;
		const profitLoss = settled.reduce((total, selection) => total + (selection.won ? selection.odd - 1 : -1), 0);
		return {
			...category,
			selectionCount: selections.length,
			totalStaked: selections.length,
			settledCount: settled.length,
			pendingCount: selections.length - settled.length,
			wins,
			losses: settled.length - wins,
			profitLoss: Number(profitLoss.toFixed(2)),
			roi: settled.length ? (profitLoss / settled.length) * 100 : null,
			averageOdds: settled.length ? settled.reduce((total, selection) => total + selection.odd, 0) / settled.length : null,
			marketPerformance: [...marketPerformance.values()]
				.map((market) => ({
					...market,
					losses: market.settledCount - market.wins,
					pendingCount: market.selectionCount - market.settledCount,
					profitLoss: Number(market.profitLoss.toFixed(2)),
					roi: market.settledCount ? (market.profitLoss / market.settledCount) * 100 : null,
					averageOdds: market.settledCount ? market.totalOdds / market.settledCount : null
				}))
				.sort((left, right) => left.market.localeCompare(right.market)),
			leaguePerformance: [...leaguePerformance.values()]
				.map((league) => ({
					...league,
					losses: league.settledCount - league.wins,
					pendingCount: league.selectionCount - league.settledCount,
					totalStaked: league.selectionCount,
					profitLoss: Number(league.profitLoss.toFixed(2)),
					roi: league.settledCount ? (league.profitLoss / league.settledCount) * 100 : null
				}))
				.sort((left, right) => left.profitLoss - right.profitLoss || right.settledCount - left.settledCount)
		};
	});
	const performanceSeries = performance.map((category) => {
		const selections = selectionsByCategory.get(category.id) ?? [];
		const dailyProfitLoss = new Map<string, number>();
		for (const selection of selections) {
			const fixture = fixturesById.get(selection.fixtureId);
			if (!fixture || !completedStatuses.has(fixture.fixture.status.short) || fixture.goals.home === null || fixture.goals.away === null) continue;
			const profit = didWin(selection.market, fixture.goals.home, fixture.goals.away) ? selection.referenceOdd! - 1 : -1;
			dailyProfitLoss.set(selection.date, (dailyProfitLoss.get(selection.date) ?? 0) + profit);
		}
		return { id: category.id, label: category.label, points: [...dailyProfitLoss.entries()].map(([date, profitLoss]) => ({ date, profitLoss: Number(profitLoss.toFixed(2)) })).sort((left, right) => left.date.localeCompare(right.date)) };
	});

	return {
		availableDays: filteredBotdDays.length,
		replayMetadata,
		selectedPeriod,
		selectedPeriodLabel: periods[selectedPeriod].label,
		performance,
		performanceSeries
	};
}
