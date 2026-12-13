<script lang="ts">
	import { defineMessages, useTranslations } from '$lib/i18n';

	interface Props {
		selected?: boolean;
		onClick?: () => void;
	}
	let { selected = false, onClick = () => {} }: Props = $props();

	const t = useTranslations(
		defineMessages({
			th: { select: 'เลือก' },
			en: { select: 'Select' }
		})
	);

	const handleClick = () => {
		onClick();
	};
</script>

<button
	onclick={handleClick}
	class={`rounded-button h-9 w-22 rotate-0 gap-1 border-[1.5px] pt-0.5 pr-5 pl-4 opacity-100 ${
		selected ? 'dark:border-primary border-[#4A70C6]' : 'border-[#EDEDF1] dark:border-neutral-200'
	}`}
>
	<div class="flex items-center gap-1">
		<p
			class={`text-button2 align-middle font-[FC_Orbit] font-medium tracking-[0.15px] ${
				selected ? 'dark:text-primary text-[#4A70C6]' : 'text-on-surface'
			}`}
		>
			{t('select')}
		</p>

		{#if selected}
			<svg
				width="13"
				height="10"
				viewBox="0 0 13 10"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				class="dark:[&>path]:stroke-primary shrink-0"
			>
				<path
					d="M11.6667 1L4.33333 8.33333L1 5"
					stroke="#4A70C6"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{:else}
			<svg
				width="16"
				height="16"
				viewBox="0 0 16 16"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				class="dark:[&>path]:stroke-on-surface shrink-0"
			>
				<path
					d="M3.33301 8.00016H12.6663M7.99967 3.3335V12.6668"
					stroke="#324376"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{/if}
	</div>
</button>
