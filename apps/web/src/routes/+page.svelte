<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import FixtureDatePicker from '#lib/components/FixtureDatePicker.svelte';
	import FixtureGrid from '#lib/components/FixtureGrid.svelte';
	import FixtureStatusFilter from '#lib/components/FixtureStatusFilter.svelte';
	import BetSlip from '#lib/components/BetSlip.svelte';
	import type { BetSlipSelection } from '#lib/components/BetSlip.svelte';
	import LeagueFilter from '#lib/components/LeagueFilter.svelte';
	import type { PageProps } from './$types';
	import type { FixtureCardData, FixtureOddSelection } from '#lib/types/fixtureCard.js';

	let { data }: PageProps = $props();
	let isLoading = $state(false);
	let isLoadingMore = $state(false);
	let selectedLeagueIds = $state<number[] | null>(getLeagueIdsFromQuery(page.url.searchParams.get('leagues')));
	let leagueFilterOpen = $state(false);
	let showFinished = $state(getShowFinishedFromQuery());
	let previousFilterStateKey = $state<string>();
	let betSlipSelections = $state<BetSlipSelection[]>([]);
	let todaysBetsExpanded = $state(true);
	let isWatchingAllTodaysBets = $state(false);
	let watchlistedFixtureIds = $state<number[]>([]);
	$effect(() => {
		watchlistedFixtureIds = data.watchlistedFixtureIds;
	});

	const leagues = $derived(data.leagues);
	const leaguesByCountry = $derived(
		Object.entries(
			leagues.reduce<Record<string, typeof leagues>>((groups, league) => {
				(groups[league.country] ??= []).push(league);
				return groups;
			}, {})
		)
			.sort(([, leaguesA], [, leaguesB]) => leaguesA[0].order - leaguesB[0].order)
			.map(([country, countryLeagues]) => ({
				country,
				leagues: countryLeagues
			}))
	);
	const filteredFixtures = $derived(data.fixtures);
	const filterResultIsCurrent = $derived(
		data.appliedShowFinished === showFinished &&
		(data.appliedLeagueIds === null
			? selectedLeagueIds === null
			: selectedLeagueIds !== null &&
				[...data.appliedLeagueIds].sort((a, b) => a - b).join(',') ===
					[...selectedLeagueIds].sort((a, b) => a - b).join(','))
	);
	const fixtureFilterKey = $derived(
		`${showFinished}:${selectedLeagueIds === null ? 'all' : selectedLeagueIds.join(',')}`
	);
	const selectedLeagueCount = $derived(
		selectedLeagueIds === null
			? leagues.length
			: leagues.filter((league) => selectedLeagueIds?.includes(league.id) ?? false).length
	);
	const todaysBetWins = $derived(data.todaysBets.filter((bet) => bet.status === 'won').length);
	const todaysBetLosses = $derived(data.todaysBets.filter((bet) => bet.status === 'lost').length);
	const todaysSettledBets = $derived(todaysBetWins + todaysBetLosses);
	const todaysProfit = $derived(
		data.todaysBets.reduce((total, bet) => total + (bet.profit ?? 0), 0)
	);
	const todaysBetsToPlay = $derived(
		data.todaysBets.filter((bet) => bet.status === 'pending' && bet.matchStatus === 'matched').length
	);
	const todaysUnmatchedBets = $derived(
		data.todaysBets.filter((bet) => bet.matchStatus === 'unmatched').length
	);
	const todaysBetFixtureIds = $derived([
		...new Set(data.todaysBets.flatMap((bet) => bet.selections.map((selection) => selection.fixtureId)))
	]);
	const unwatchedTodaysBetFixtureIds = $derived(
		todaysBetFixtureIds.filter((fixtureId) => !watchlistedFixtureIds.includes(fixtureId))
	);
	const showTodaysBets = $derived(Boolean(data.account));
	const betsHeading = $derived(
		data.date === data.todayDate
			? "Today's bets"
			: `Bets · ${new Intl.DateTimeFormat('en-GB', {
				timeZone: 'Europe/London',
				day: 'numeric',
				month: 'short'
			}).format(new Date(`${data.date}T12:00:00Z`))}`
	);

	function getLeagueIdsFromQuery(value: string | null): number[] | null {
		if (value === null) return null;
		if (value === 'none') return [];

		return [...new Set(
			value
				.split(',')
				.map(Number)
				.filter((leagueId) => Number.isSafeInteger(leagueId) && leagueId > 0)
		)];
	}

	function getDefaultShowFinished(date = data.date): boolean {
		return date < data.todayDate;
	}

	function getShowFinishedFromQuery(): boolean {
		const showFinishedQuery = page.url.searchParams.get('ft');
		return showFinishedQuery === null ? getDefaultShowFinished() : showFinishedQuery === '1';
	}

	// The URL is the source of truth for shareable filters. This also restores them
	// after a refresh, browser navigation, or opening a copied link.
	$effect(() => {
		const filterStateKey = `${data.date}:${page.url.search}`;
		if (filterStateKey === previousFilterStateKey) return;

		selectedLeagueIds = getLeagueIdsFromQuery(page.url.searchParams.get('leagues'));
		showFinished = getShowFinishedFromQuery();
		previousFilterStateKey = filterStateKey;
	});

	function formatBetTime(timestamp: number) {
		return new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/London',
			hour: '2-digit',
			minute: '2-digit'
		}).format(new Date(timestamp * 1000));
	}

	function formatMoney(value: number) {
		return new Intl.NumberFormat('en-GB', {
			style: 'currency',
			currency: data.account?.currency ?? 'GBP',
			minimumFractionDigits: 2
		}).format(value);
	}

	function isFixtureLive(status: string) {
		return ['1H', 'HT', '2H', 'ET', 'P', 'LIVE', 'BT'].includes(status);
	}

	function formatFixtureStatus(status: string, elapsed: number | null): string | null {
		if (status === 'NS') return null;
		return isFixtureLive(status) && elapsed !== null ? `${elapsed}'` : status;
	}

	function formatBetType(marketName: string, selection: string) {
		if (marketName === 'Both Teams Score') return selection === 'Yes' ? 'BTTS' : selection === 'No' ? 'BTNTS' : selection;
		return selection;
	}

	function isFixtureCompleted(status: string) {
		return ['FT', 'AET', 'PEN'].includes(status);
	}

	function getWatchableFixtureIds(selections: Array<{ fixtureId: number; status: string }>) {
		return [...new Set(
			selections
				.filter((selection) => !isFixtureCompleted(selection.status))
				.map((selection) => selection.fixtureId)
		)];
	}

	async function updateFilterQuery(nextLeagueIds: number[] | null, nextShowFinished: boolean) {
		const url = new URL(page.url.href);
		url.searchParams.delete('leagues');
		url.searchParams.delete('ft');
		url.searchParams.delete('limit');

		if (nextLeagueIds !== null) {
			url.searchParams.set(
				'leagues',
				nextLeagueIds.length === 0 ? 'none' : [...nextLeagueIds].sort((a, b) => a - b).join(',')
			);
		}

		if (nextShowFinished !== getDefaultShowFinished()) {
			url.searchParams.set('ft', nextShowFinished ? '1' : '0');
		}

		isLoading = true;
		try {
			await goto(`${url.pathname}${url.search}`);
		} finally {
			isLoading = false;
		}
	}

	function setShowFinished(nextShowFinished: boolean) {
		showFinished = nextShowFinished;
		void updateFilterQuery(selectedLeagueIds, nextShowFinished);
	}

	function setSelectedLeagueIds(nextLeagueIds: number[] | null) {
		selectedLeagueIds = nextLeagueIds;
		void updateFilterQuery(nextLeagueIds, showFinished);
	}

	async function loadMoreFixtures() {
		const url = new URL(page.url.href);
		url.searchParams.set('limit', String(data.fixtureLimit + 10));
		isLoadingMore = true;
		try {
			// The existing cards stay mounted. The keyed fixture grid adds only the
			// next page of cards when the new data arrives.
			await goto(`${url.pathname}${url.search}`, { reset: false });
		} finally {
			isLoadingMore = false;
		}
	}

	function toggleLeague(leagueId: number, checked: boolean) {
		const currentSelection = selectedLeagueIds ?? leagues.map((league) => league.id);
		const nextLeagueIds = checked
			? [...currentSelection, leagueId]
			: currentSelection.filter((id) => id !== leagueId);

		setSelectedLeagueIds(nextLeagueIds.length === leagues.length ? null : nextLeagueIds);
	}

	function toggleCountry(leagueIds: number[], checked: boolean) {
		const currentSelection = selectedLeagueIds ?? leagues.map((league) => league.id);
		const countryLeagueIds = new Set(leagueIds);
		const nextLeagueIds = checked
			? [...new Set([...currentSelection, ...leagueIds])]
			: currentSelection.filter((id) => !countryLeagueIds.has(id));

		setSelectedLeagueIds(nextLeagueIds.length === leagues.length ? null : nextLeagueIds);
	}

	function isLeagueSelected(leagueId: number): boolean {
		return selectedLeagueIds === null || selectedLeagueIds.includes(leagueId);
	}

	function areAllCountryLeaguesSelected(leagueIds: number[]): boolean {
		return leagueIds.every(isLeagueSelected);
	}

	function areSomeCountryLeaguesSelected(leagueIds: number[]): boolean {
		return leagueIds.some(isLeagueSelected) && !areAllCountryLeaguesSelected(leagueIds);
	}

	async function changeDate(event: Event) {
		const input = event.currentTarget;
		if (!(input instanceof HTMLInputElement) || !input.value) return;

		isLoading = true;
		try {
			const url = new URL(page.url.href);
			url.searchParams.set('date', input.value);
			url.searchParams.delete('ft');
			url.searchParams.delete('limit');
			showFinished = getDefaultShowFinished(input.value);
			await goto(`${url.pathname}${url.search}`);
		} finally {
			isLoading = false;
		}
	}

	function chooseOdd(fixture: FixtureCardData, selection: FixtureOddSelection) {
		if (!data.account) {
			void goto('/login');
			return;
		}

		const existingSelectionIndex = betSlipSelections.findIndex(
			(item) =>
				item.fixture.id === fixture.id &&
				item.selection.marketName === selection.marketName &&
				item.selection.value === selection.value
		);
		if (existingSelectionIndex === -1) {
			betSlipSelections = [...betSlipSelections, { fixture, selection }];
			return;
		}

		betSlipSelections = betSlipSelections.filter((_, index) => index !== existingSelectionIndex);
	}

	async function toggleWatchlist(fixtureId: number) {
		if (!data.account) return void goto('/login');
		const response = await fetch(`/api/watchlist/${fixtureId}`, { method: 'POST' });
		if (!response.ok) return;
		const { starred } = await response.json() as { starred: boolean };
		watchlistedFixtureIds = starred ? [...watchlistedFixtureIds, fixtureId] : watchlistedFixtureIds.filter((id) => id !== fixtureId);
	}

	async function watchAllTodaysBets() {
		if (!data.account) return void goto('/login');
		const fixtureIds = unwatchedTodaysBetFixtureIds;
		if (fixtureIds.length === 0) return;
		isWatchingAllTodaysBets = true;
		try {
			const response = await fetch('/api/watchlist', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ fixtureIds })
			});
			if (!response.ok) return;
			watchlistedFixtureIds = [...new Set([...watchlistedFixtureIds, ...fixtureIds])];
		} finally {
			isWatchingAllTodaysBets = false;
		}
	}

	async function unwatchAllTodaysBets() {
		if (!data.account) return void goto('/login');
		if (todaysBetFixtureIds.length === 0) return;
		isWatchingAllTodaysBets = true;
		try {
			const response = await fetch('/api/watchlist', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ fixtureIds: todaysBetFixtureIds })
			});
			if (!response.ok) return;
			watchlistedFixtureIds = watchlistedFixtureIds.filter(
				(fixtureId) => !todaysBetFixtureIds.includes(fixtureId)
			);
		} finally {
			isWatchingAllTodaysBets = false;
		}
	}

	async function toggleAccumulatorWatchlist(fixtureIds: number[]) {
		if (!data.account) return void goto('/login');
		const uniqueFixtureIds = [...new Set(fixtureIds)];
		const isWatchingEveryFixture = uniqueFixtureIds.every((fixtureId) => watchlistedFixtureIds.includes(fixtureId));
		const response = await fetch('/api/watchlist', {
			method: isWatchingEveryFixture ? 'DELETE' : 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ fixtureIds: uniqueFixtureIds })
		});
		if (!response.ok) return;

		watchlistedFixtureIds = isWatchingEveryFixture
			? watchlistedFixtureIds.filter((fixtureId) => !uniqueFixtureIds.includes(fixtureId))
			: [...new Set([...watchlistedFixtureIds, ...uniqueFixtureIds])];
	}

</script>

<svelte:head>
	<title>Black Diamond · Fixtures</title>
	<meta name="description" content="Football fixtures, team form, stats and odds by date." />
</svelte:head>

<main class="min-h-screen bg-slate-100">
	<div class="mx-auto max-w-[1800px] px-4 py-6 sm:px-6 sm:py-8">
		<header class="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
			<div class="min-w-0">
				<h1 class="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
					Fixtures <span class="text-slate-500">({data.totalFixtureCount})</span>
				</h1>
				<p class="mt-1 mb-3 text-sm text-slate-600">{data.today} · All times UK</p>
				<FixtureDatePicker date={data.date} onDateChange={changeDate} />
			</div>

			{#if leagues.length > 0}
				<div class="flex shrink-0 flex-wrap items-end gap-3">
					<FixtureStatusFilter {showFinished} onChange={setShowFinished} />
					<LeagueFilter
						groups={leaguesByCountry}
						{selectedLeagueCount}
						totalLeagueCount={leagues.length}
						{isLeagueSelected}
						{areAllCountryLeaguesSelected}
						{areSomeCountryLeaguesSelected}
						onToggleLeague={toggleLeague}
						onToggleCountry={toggleCountry}
						onSelectAll={() => setSelectedLeagueIds(null)}
						onDeselectAll={() => setSelectedLeagueIds([])}
						bind:isOpen={leagueFilterOpen}
					/>
				</div>
			{/if}
		</header>

		<div
			class={`grid items-start gap-6 ${showTodaysBets ? 'min-[1100px]:grid-cols-[14rem_minmax(0,1fr)]' : ''}`}
		>
			{#if showTodaysBets}
				<aside class="min-[1100px]:order-1">
			<section class="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm sm:px-4" aria-labelledby="todays-bets-heading" aria-busy={isLoading}>
				{#if isLoading}
					<div class="py-10 text-center" role="status">
						<span class="mx-auto block size-5 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-700"></span>
						<p class="mt-2 text-xs font-medium text-slate-600">Loading bets…</p>
					</div>
				{:else}
				<div>
					<button
						type="button"
						class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left"
						aria-expanded={todaysBetsExpanded}
						aria-controls="todays-bets-content"
						onclick={() => (todaysBetsExpanded = !todaysBetsExpanded)}
					>
					<span id="todays-bets-heading" class="text-sm font-semibold text-slate-950">
						{betsHeading} ({data.todaysBets.length})
					</span>
					<span class="flex items-center gap-2 text-[11px] font-medium tabular-nums text-slate-600">
							{todaysBetWins}/{todaysSettledBets} · {todaysBetsToPlay} to play
						{#if todaysUnmatchedBets > 0} · {todaysUnmatchedBets} unmatched{/if}
						<span>
							P/L
							<span class:text-emerald-700={todaysProfit > 0} class:text-rose-700={todaysProfit < 0}>
								{todaysProfit > 0 ? '+' : ''}{formatMoney(todaysProfit)}
							</span>
						</span>
						<svg
							aria-hidden="true"
							viewBox="0 0 20 20"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							class="size-3 transition-transform"
							class:rotate-180={todaysBetsExpanded}
						><path d="m5 7.5 5 5 5-5" /></svg>
					</span>
					</button>
				</div>

				{#if todaysBetsExpanded}
					<div id="todays-bets-content" class="mt-2 border-t border-slate-100 pt-2">
						{#if unwatchedTodaysBetFixtureIds.length > 0}
							<div class="mb-2 border-b border-slate-100 pb-2">
								<button type="button" class="flex w-full items-center justify-between text-left text-[11px] font-medium text-slate-600 transition hover:text-amber-700 disabled:cursor-wait disabled:opacity-60" onclick={watchAllTodaysBets} disabled={isWatchingAllTodaysBets}>
									<span>{isWatchingAllTodaysBets ? 'Watching fixtures…' : `Watch all ${unwatchedTodaysBetFixtureIds.length} fixtures`}</span>
									<span class="flex size-4 items-center justify-center text-base leading-none text-slate-500">☆</span>
								</button>
							</div>
						{:else if todaysBetFixtureIds.length > 0}
							<div class="mb-2 border-b border-slate-100 pb-2">
								<button type="button" class="flex w-full items-center justify-between text-left text-[11px] font-medium text-slate-600 transition hover:text-amber-700 disabled:cursor-wait disabled:opacity-60" onclick={unwatchAllTodaysBets} disabled={isWatchingAllTodaysBets}>
									<span>{isWatchingAllTodaysBets ? 'Removing watched fixtures…' : 'Unwatch all fixtures'}</span>
									<span class="flex size-4 items-center justify-center text-base leading-none text-amber-500">★</span>
								</button>
							</div>
						{/if}
						{#if data.todaysBets.length === 0}
							<p class="py-1 text-xs text-slate-600">No bets on these fixtures yet.</p>
						{:else}
							<ul class="divide-y divide-slate-100">
								{#each data.todaysBets as bet (bet.id)}
									<li class="py-2 first:pt-0 last:pb-0">
										<div class="flex items-center justify-between gap-3">
											<div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
												{#if bet.selections.length === 1}
													<span class="font-semibold tabular-nums text-slate-800">{formatBetTime(bet.selections[0].timestamp)}</span>
													{#if formatFixtureStatus(bet.selections[0].status, bet.selections[0].elapsed)}<span class="rounded bg-slate-100 px-1 py-0.5 font-semibold">{formatFixtureStatus(bet.selections[0].status, bet.selections[0].elapsed)}</span>{/if}
												{:else}
													<span class="font-semibold text-slate-800">{bet.selections.length}-fold</span>
												{/if}
												{#if bet.status !== 'pending' || bet.matchStatus === 'unmatched' || bet.selections.some((selection) => isFixtureLive(selection.status))}<span
													class="rounded px-1 py-0.5 font-medium"
													class:bg-amber-100={bet.status === 'pending'}
													class:text-amber-800={bet.status === 'pending'}
													class:bg-emerald-100={bet.status === 'won'}
													class:text-emerald-800={bet.status === 'won'}
													class:bg-rose-100={bet.status === 'lost'}
													class:text-rose-800={bet.status === 'lost'}
													class:bg-slate-100={bet.status === 'void' || bet.matchStatus === 'unmatched'}
													class:text-slate-700={bet.status === 'void' || bet.matchStatus === 'unmatched'}
												>
													{bet.status === 'pending' && bet.matchStatus === 'unmatched' ? 'Unmatched' : bet.status === 'pending' ? 'In play' : bet.status}
												</span>{/if}
											</div>
											{#if bet.selections.length > 1}
												<button
													type="button"
													class="shrink-0 text-lg leading-none text-amber-500 hover:text-amber-600 disabled:cursor-not-allowed disabled:text-slate-300"
													class:text-slate-300={getWatchableFixtureIds(bet.selections).length === 0 || !getWatchableFixtureIds(bet.selections).every((fixtureId) => watchlistedFixtureIds.includes(fixtureId))}
													disabled={getWatchableFixtureIds(bet.selections).length === 0}
													onclick={() => void toggleAccumulatorWatchlist(getWatchableFixtureIds(bet.selections))}
													aria-label={getWatchableFixtureIds(bet.selections).length === 0 ? 'All accumulator fixtures are finished' : getWatchableFixtureIds(bet.selections).every((fixtureId) => watchlistedFixtureIds.includes(fixtureId)) ? 'Remove unfinished accumulator fixtures from watchlist' : 'Watch unfinished accumulator fixtures'}
												>{getWatchableFixtureIds(bet.selections).every((fixtureId) => watchlistedFixtureIds.includes(fixtureId)) ? '★' : '☆'}</button>
											{/if}
										</div>
										<div class="mt-2 text-[11px] tabular-nums text-slate-700">
											<div class="flex items-center justify-between gap-x-2">
												{#if bet.selections.length === 1}
													<span>{bet.selections[0].marketName === 'Both Teams Score' ? (bet.selections[0].market === 'Yes' ? 'BTTS' : 'BTNTS') : bet.selections[0].market}</span>
												{/if}
												<span class:ml-auto={bet.selections.length === 1} class="whitespace-nowrap"><span class="text-slate-500">Odds</span> {bet.placedOdds}</span>
											</div>
											<div class="mt-1 flex items-center justify-between gap-x-2">
												<span class="whitespace-nowrap"><span class="text-slate-500">Stake</span> {formatMoney(bet.stake)}</span>
												{#if bet.status !== 'pending' && bet.profit !== null}
													<span class="whitespace-nowrap" class:text-emerald-700={bet.profit > 0} class:text-rose-700={bet.profit < 0}><span class="text-slate-500">P/L</span> {bet.profit > 0 ? '+' : ''}{formatMoney(bet.profit)}</span>
												{/if}
											</div>
											{#each bet.selections as selection}
											<div class="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 text-xs">
												<a class="min-w-0 rounded-sm text-slate-800 transition hover:bg-slate-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600" class:row-start-2={bet.selections.length > 1} class:col-start-1={bet.selections.length > 1} href={`/fixtures/${selection.fixtureId}`} aria-label={`View ${selection.homeTeamName} versus ${selection.awayTeamName}`}>
													{#if selection.homeGoals !== null && selection.awayGoals !== null}
														<span class="mt-0.5 grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 text-slate-600">
															<span class:font-semibold={selection.homeGoals > selection.awayGoals} class:text-slate-900={selection.homeGoals > selection.awayGoals}>{selection.homeTeamName}</span>
															<strong class="rounded px-1.5 py-0.5 tabular-nums text-slate-800" class:bg-emerald-100={selection.homeGoals > selection.awayGoals}>{selection.homeGoals}</strong>
															<span class:font-semibold={selection.awayGoals > selection.homeGoals} class:text-slate-900={selection.awayGoals > selection.homeGoals}>{selection.awayTeamName}</span>
															<strong class="rounded px-1.5 py-0.5 tabular-nums text-slate-800" class:bg-emerald-100={selection.awayGoals > selection.homeGoals}>{selection.awayGoals}</strong>
														</span>
													{:else}
														<span class="mt-0.5 block text-slate-600">{selection.homeTeamName} <span class="mx-1">v</span> {selection.awayTeamName}</span>
													{/if}
												</a>
												{#if bet.selections.length > 1}
													<span class="col-span-2 row-start-1 flex items-center gap-1.5 text-[10px] tabular-nums text-slate-500">
														<span class="font-semibold text-slate-800">{formatBetTime(selection.timestamp)}</span>
														{#if formatFixtureStatus(selection.status, selection.elapsed)}<span class="rounded bg-slate-100 px-1 py-0.5 font-semibold text-slate-600">{formatFixtureStatus(selection.status, selection.elapsed)}</span>{/if}
														<span class="text-slate-600">{formatBetType(selection.marketName, selection.market)}</span>
														{#if selection.result}<span class:text-emerald-700={selection.result === 'won'} class:text-rose-700={selection.result === 'lost'}>{selection.result === 'won' ? 'Won' : 'Lost'}</span>{/if}
													</span>
												{/if}
												{#if bet.selections.length === 1}
													<button type="button" class="text-lg leading-none text-amber-500 hover:text-amber-600 disabled:cursor-not-allowed disabled:text-slate-300" class:text-slate-300={isFixtureCompleted(selection.status) || !watchlistedFixtureIds.includes(selection.fixtureId)} disabled={isFixtureCompleted(selection.status)} onclick={() => void toggleWatchlist(selection.fixtureId)} aria-label={isFixtureCompleted(selection.status) ? `${selection.homeTeamName} versus ${selection.awayTeamName} is finished` : watchlistedFixtureIds.includes(selection.fixtureId) ? `Remove ${selection.homeTeamName} versus ${selection.awayTeamName} from watchlist` : `Add ${selection.homeTeamName} versus ${selection.awayTeamName} to watchlist`}>{watchlistedFixtureIds.includes(selection.fixtureId) ? '★' : '☆'}</button>
												{/if}
											</div>
										{/each}
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}
				{/if}
			</section>
				</aside>
			{/if}

			<div class="min-[1100px]:order-2" aria-busy={isLoading}>
				{#key fixtureFilterKey}
					<FixtureGrid
						fixtures={filteredFixtures}
						hasFixtures={data.hasFixtures}
						noLeaguesSelected={data.appliedLeagueIds?.length === 0}
						isLoading={isLoading || !filterResultIsCurrent}
						placedSelectionKeys={data.placedBetSelectionKeys}
						onSelectOdd={chooseOdd}
						{watchlistedFixtureIds}
						onToggleWatchlist={toggleWatchlist}
						trendsByFixtureId={data.trendsByFixtureId}
					/>
					{#if filterResultIsCurrent && filteredFixtures.length < data.totalFixtureCount}
						<div class="mt-5 text-center">
							<p class="mb-2 text-xs tabular-nums text-slate-500">
								Showing {filteredFixtures.length} of {data.totalFixtureCount} fixtures
							</p>
							<button
								type="button"
								class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
								onclick={loadMoreFixtures}
								disabled={isLoadingMore}
							>
								{isLoadingMore
									? 'Loading more…'
									: `Load ${Math.min(10, data.totalFixtureCount - filteredFixtures.length)} more`}
							</button>
						</div>
					{/if}
				{/key}
			</div>
		</div>
	</div>
</main>

{#if betSlipSelections.length > 0 && data.account}
	<BetSlip
		selections={betSlipSelections}
		date={data.date}
		balance={data.account.currentBalance}
		currency={data.account.currency}
		onRemove={(index) => (betSlipSelections = betSlipSelections.filter((_, itemIndex) => itemIndex !== index))}
		onClose={() => (betSlipSelections = [])}
		onPlaced={() => (betSlipSelections = [])}
	/>
{/if}
