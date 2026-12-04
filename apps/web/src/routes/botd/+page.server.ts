import { getBotdDay } from '@black-diamond/database/botdDays';
import { getFixturesByIds } from '@black-diamond/database/fixtures';
import { botdStrategies, getBettableMinimumOdds, getBotdMarketLabel, getBotdStrategyEvidenceScope, isBotdBaseStrategy, type BotdMarket } from '@black-diamond/core/strategies';
import { getUkDateKey } from '@black-diamond/core/time';
import { actions, load as loadFixtures } from '../+page.server.js';
import { chooseFixtureCandidates, diversifyTopCandidates, getTierScore, type BotdCandidate } from '../../lib/server/botdSelection.js';
import { getFixtureTrends } from '#lib/server/trends.js';

export { actions };

const markets: BotdMarket[] = ['over2_5', 'over3_5', 'over1_5', 'over0_5', 'under3_5', 'under2_5', 'under1_5', 'btts', 'bttns'];
const completedFixtureStatuses = new Set(['FT', 'AET', 'PEN']);

function getSelectedDate(value: string | null) {
	return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : getUkDateKey(new Date());
}

function getStrategyBannerTitle(title: string, marketLabel: string) {
	let result = title;
	while (result.startsWith(`${marketLabel} · `)) result = result.slice(marketLabel.length + 3);
	return result;
}

function didMarketWin(market: BotdMarket, homeGoals: number, awayGoals: number) {
	const totalGoals = homeGoals + awayGoals;
	if (market === 'over0_5') return totalGoals > 0;
	if (market === 'over1_5') return totalGoals > 1.5;
	if (market === 'over2_5') return totalGoals > 2.5;
	if (market === 'over3_5') return totalGoals > 3.5;
	if (market === 'under1_5') return totalGoals < 1.5;
	if (market === 'under2_5') return totalGoals < 2.5;
	if (market === 'under3_5') return totalGoals < 3.5;
	if (market === 'btts') return homeGoals > 0 && awayGoals > 0;
	return homeGoals === 0 || awayGoals === 0;
}

export async function load({ url, locals }: { url: URL; locals: App.Locals }) {
	const startedAt = performance.now();
	const date = getSelectedDate(url.searchParams.get('date'));
	const botdDayStartedAt = performance.now();
	const botdDay = await getBotdDay(date);
	const selectedMarket = markets.includes(url.searchParams.get('market') as BotdMarket) ? url.searchParams.get('market') as BotdMarket : null;
	const selectedEvidence = ['top', 'highConfidence', 'strong', 'eligible', 'lowConfidence', 'emerging', 'all'].includes(url.searchParams.get('evidence') ?? '') ? url.searchParams.get('evidence')! : 'top';
	const showFinished = url.searchParams.get('ft') !== '0';
	console.info('[botd] botdDays lookup', {
		date,
		milliseconds: Math.round(performance.now() - botdDayStartedAt),
		fixtureCount: botdDay?.fixtures.length ?? 0
	});
	const candidates = (botdDay?.fixtures ?? []).flatMap((fixture) => {
		return fixture.matches.flatMap((match) => {
			const strategy = botdStrategies.find((item) => item.id === match.strategyId);
			if (!strategy || isBotdBaseStrategy(strategy) || !match.leaguePerformance || (selectedMarket !== null && strategy.market !== selectedMarket)) return [];
			if (match.referenceOdd === null || match.referenceOdd < getBettableMinimumOdds(strategy.market)) return [];
			const marketLabel = getBotdMarketLabel(strategy.market);
			return [{
				...match,
				fixtureId: fixture.fixtureId,
				leagueId: fixture.leagueId,
				market: strategy.market,
				marketLabel,
				strategyTitle: getStrategyBannerTitle(strategy.title, marketLabel),
				evidenceScope: getBotdStrategyEvidenceScope(strategy),
			}];
		});
	});
	const minimumTier = selectedEvidence === 'highConfidence' ? 5
		: selectedEvidence === 'strong' ? 4
		: selectedEvidence === 'eligible' || selectedEvidence === 'top' ? 3
		: selectedEvidence === 'lowConfidence' ? 2
		: 1;
	const filteredCandidates = candidates.filter((candidate) => getTierScore(candidate.tier) >= minimumTier);
	const recommendations = chooseFixtureCandidates(filteredCandidates as BotdCandidate[]);
	const topRecommendations = recommendations.filter((recommendation) => recommendation.evidenceScope !== 'leagueOnly');
	const displayedRecommendations = (selectedEvidence === 'top'
		? diversifyTopCandidates(topRecommendations).slice(0, 10)
		: recommendations
	).map(({ fixtureId, ...recommendation }) => ({ fixtureId, recommendation }));
	const fixtureIds = displayedRecommendations.map((item) => item.fixtureId);
	const recommendationByFixtureId = Object.fromEntries(displayedRecommendations.map((item) => [item.fixtureId, item.recommendation]));
	const fixtureUrl = new URL(url);
	fixtureUrl.searchParams.set('date', date);
	fixtureUrl.searchParams.set('fixtureIds', fixtureIds.join(','));
	fixtureUrl.searchParams.set('limit', '1000');
	fixtureUrl.searchParams.set('ft', showFinished ? '1' : '0');
	fixtureUrl.searchParams.delete('leagues');
	const fixturePageStartedAt = performance.now();
	const fixturePage = await loadFixtures({ url: fixtureUrl, locals });
	console.info('[botd] fixture-card load', {
		milliseconds: Math.round(performance.now() - fixturePageStartedAt),
		fixtureCount: fixtureIds.length
	});
	const fixtureById = new Map(fixturePage.fixtures.map((fixture) => [fixture.id, fixture]));
	const trendFixtures = await getFixturesByIds(fixtureIds);
	const trendsByFixtureId = Object.fromEntries(
		(await Promise.all(trendFixtures.map(getFixtureTrends)))
			.filter((fixture) => fixture.trends.length > 0)
			.map((fixture) => [fixture.id, fixture.trends])
	);
	const settledRecommendations = displayedRecommendations.flatMap(({ fixtureId, recommendation }) => {
		const fixture = fixtureById.get(fixtureId);
		const score = fixture?.fullTimeScore;
		if (!fixture || !completedFixtureStatuses.has(fixture.status.short) || score?.home === null || score?.away === null || score === undefined || recommendation.referenceOdd === null) return [];
		return [{ won: didMarketWin(recommendation.market, score.home, score.away), odd: recommendation.referenceOdd }];
	});
	const wonRecommendationCount = settledRecommendations.filter((recommendation) => recommendation.won).length;
	const profitLoss = settledRecommendations.reduce(
		(total, recommendation) => total + (recommendation.won ? recommendation.odd - 1 : -1),
		0
	);
	const hypotheticalSummary = {
		recommendationCount: displayedRecommendations.length,
		settledCount: settledRecommendations.length,
		pendingCount: displayedRecommendations.length - settledRecommendations.length,
		wonCount: wonRecommendationCount,
		lostCount: settledRecommendations.length - wonRecommendationCount,
		profitLoss,
		roi: settledRecommendations.length > 0 ? (profitLoss / settledRecommendations.length) * 100 : null
	};
	console.info('[botd] total load', { milliseconds: Math.round(performance.now() - startedAt) });

	return {
		...fixturePage,
		totalFixtureCount: fixturePage.fixtures.length,
		selectedMarket,
		selectedEvidence,
		showFinished,
		markets,
		recommendedMarket: null,
		recommendationByFixtureId,
		trendsByFixtureId,
		hypotheticalSummary
	};
}
