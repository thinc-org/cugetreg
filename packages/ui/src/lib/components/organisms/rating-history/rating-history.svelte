<script lang="ts">
	import { goto } from '$app/navigation';
	import { defineMessages, genEdMessages, useTranslations } from '$lib/i18n';

	import { ChevronRight, Clock, NotebookPen, Star, StarHalf } from '@lucide/svelte';
	import { onMount } from 'svelte';

	import type { ReviewStatus } from '@cugetreg/zod-schemas/constants';

	import { RatingStar } from '../../atoms/rating-star';

	interface ReviewItem {
		code: string;
		name: string;
		tag: string | null;
		status: ReviewStatus;
		rating: number;
		term: string;
	}

	interface Props {
		overviewTitle?: string;
		latestTitle?: string;
		histogram?: number[];
		reviews?: ReviewItem[];
	}

	let {
		overviewTitle: overviewTitleProp,
		latestTitle: latestTitleProp,
		histogram = undefined,
		reviews = []
	}: Props = $props();

	const t = useTranslations(
		defineMessages({
			th: {
				overview: 'ภาพรวมรีวิว',
				latest: 'รีวิวล่าสุด',
				allReviews: 'ดูรีวิวทั้งหมด',
				emptyTitle: 'เริ่มเขียนรีวิวแรก',
				emptyBody:
					'เริ่มเขียนรีวิวแรกของคุณเพื่อแบ่งปันประสบการณ์ที่น่าจดจำกับวิชานั้น ๆ และดูภาพรวมตารางเรียนทั้งหมดที่คุณสร้างไว้ในหน้าโปรไฟล์นี้',
				pending: 'กำลังรออนุมัติ',
				rejected: 'ไม่อนุมัติ'
			},
			en: {
				overview: 'Review overview',
				latest: 'Latest reviews',
				allReviews: 'View all reviews',
				emptyTitle: 'Write your first review',
				emptyBody:
					'Write your first review to share your experience with a course, and see an overview of all the timetables you have created on this profile page',
				pending: 'Pending approval',
				rejected: 'Not approved'
			}
		})
	);

	const overviewTitle = $derived(overviewTitleProp ?? t('overview'));
	const latestTitle = $derived(latestTitleProp ?? t('latest'));

	let isMobile = $state(false);

	onMount(() => {
		const isMobileQuery = window.matchMedia('(max-width: 768px)');
		isMobile = isMobileQuery.matches;

		const handleMediaQueryChange = (event: MediaQueryListEvent) => {
			isMobile = event.matches;
		};

		isMobileQuery.addEventListener('change', handleMediaQueryChange);

		return () => {
			isMobileQuery.removeEventListener('change', handleMediaQueryChange);
		};
	});

	const histogramData = $derived.by(() => {
		if (histogram && histogram.length > 0) {
			return histogram;
		}

		const counts = new Array(10).fill(0);
		for (const review of reviews) {
			const ratingValue = Number(review.rating);
			if (Number.isNaN(ratingValue)) {
				continue;
			}
			const clamped = Math.min(5, Math.max(0, ratingValue));
			const index = Math.round(clamped * 2);
			counts[index - 1] += 1;
		}
		return counts;
	});

	const normalizeRating = (value: number) => Math.min(5, Math.max(0, Math.round(value * 2) / 2));

	const tagClass = (tag: string) => {
		// Tags may arrive in either language.
		const isGenEd = (key: 'SC' | 'HU' | 'SO') =>
			tag === genEdMessages.th[key] || tag === genEdMessages.en[key];
		if (isGenEd('SC')) {
			return 'border-orange-500 text-orange-700';
		}
		if (isGenEd('HU')) {
			return 'border-pink-500 text-pink-700';
		}
		if (isGenEd('SO')) {
			return 'border-green-500 text-green-700';
		}
		return 'border-purple-500 text-purple-700';
	};

	const maxValue = $derived(Math.max(...histogramData, 1));

	const visibleReviews = $derived(reviews.slice(0, 3));
</script>

<div
	class="border-surface-container-low bg-surface-container-lowest text-on-surface w-full max-w-md rounded-3xl border p-6 md:max-w-xl lg:max-w-lg"
>
	<div class="text-body2 flex items-center gap-2 font-semibold">
		<Star size="18" strokeWidth="2.5" />
		<p>{overviewTitle}</p>
	</div>

	<div class="mt-4 flex items-end justify-start gap-x-1.5">
		<div class="text-primary flex h-16 shrink-0 items-end">
			<Star strokeWidth={1.5} class="transition-y-[2px] absolute size-3.5 md:size-4" />
			<StarHalf
				fill="currentColor"
				strokeWidth={1.5}
				class="transition-y-[2px] absolute size-3.5 md:size-4"
			/>
		</div>
		<div class="ml-2 flex h-16 flex-1 items-end justify-center gap-x-1">
			{#each histogramData as value, i (i)}
				<div
					class="bg-surface-container-high w-1/14 md:w-1/12 lg:w-1/14 xl:w-1/12"
					style={`height: ${Math.max(8, (value / maxValue) * 64)}px`}
				></div>
			{/each}
		</div>
		<div class="text-primary flex h-16 shrink-0 items-end">
			<RatingStar rating={5} size={isMobile ? 14 : 16} gap={4} />
		</div>
	</div>

	<div class="border-surface-container-low mt-6 border-t pt-4">
		<div class="flex items-center justify-between">
			<div class="text-body2 flex items-center gap-2 font-semibold">
				<Clock size="18" strokeWidth="2.5" />
				<p>{latestTitle}</p>
			</div>
			{#if reviews.length}
				<button
					type="button"
					class="text-on-surface"
					onclick={() => goto('/reviews')}
					aria-label={t('allReviews')}
				>
					<ChevronRight size="18" strokeWidth="2.5" class="transition-transform" />
				</button>
			{/if}
		</div>

		{#if !reviews.length}
			<div class="flex items-center justify-center p-3">
				<NotebookPen size={52} strokeWidth={1.5} class="text-blue-500" />
			</div>

			<div class="flex w-full flex-col items-center gap-1.5 px-4">
				<h2 class="text-on-surface text-center text-lg font-bold tracking-wide">
					{t('emptyTitle')}
				</h2>
				<p class="text-on-surface-var w-full text-center text-xs leading-relaxed">
					{t('emptyBody')}
				</p>
			</div>
		{:else}
			<div class="mt-4 flex flex-col gap-4">
				{#each visibleReviews as review, i (i)}
					<div class="flex flex-col gap-2">
						<div class="flex items-center justify-between gap-3">
							<p class="text-body2 font-normal">
								{review.code}
								{review.name}
							</p>
							{#if review.tag}
								<span
									class={`text-caption rounded-full border px-3 py-1 font-semibold ${tagClass(
										review.tag
									)}`}
								>
									{review.tag}
								</span>
							{/if}
						</div>
						<div class="flex items-center gap-3">
							{#if review.status === 'PENDING'}
								<span
									class="text-caption rounded-full border border-amber-600 bg-amber-100 px-3 py-1 font-normal text-amber-600"
								>
									{t('pending')}
								</span>
							{:else if review.status === 'REJECTED'}
								<span
									class="text-caption rounded-full border border-red-600 bg-red-100 px-3 py-1 font-normal text-red-600"
								>
									{t('rejected')}
								</span>
							{/if}
							<RatingStar rating={normalizeRating(review.rating)} size={16} gap={4} />
							<p class="text-caption text-on-surface/60">
								{review.term}
							</p>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>
