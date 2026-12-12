<script lang="ts">
	import {
		defineMessages,
		semesterMessages,
		studyProgramMessages,
		useTranslations
	} from '$lib/i18n';

	import { cn } from '@cugetreg/utils';

	const t = useTranslations(
		defineMessages({
			th: {
				scheduling: 'คุณกำลังจัดตารางเรียน...',
				loginToPlan: 'กรุณาเข้าสู่ระบบเพื่อจัดตารางเรียน'
			},
			en: {
				scheduling: 'You are planning...',
				loginToPlan: 'Please log in to plan your timetable'
			}
		})
	);
	const tStudyProgram = useTranslations(studyProgramMessages);
	const tSemester = useTranslations(semesterMessages);

	function formatSemesterType(semesterType: string): string {
		switch (semesterType) {
			default:
				console.warn(`Invalid semesterType ${semesterType}`);
				return tStudyProgram('S');
			case 'S':
			case 'I':
			case 'T':
				return tStudyProgram(semesterType);
		}
	}

	function formatSemester(semester: 'FIRST' | 'SECOND' | 'SUMMER'): string {
		switch (semester) {
			default:
			case 'FIRST':
				return tSemester('FIRST');
			case 'SECOND':
			case 'SUMMER':
				return tSemester(semester);
		}
	}

	interface SelectTimetableProp {
		class?: string;
		options?: {
			name: string;
			id: string;
		}[];
		value?: string;
		semesterType?: 'S' | 'I' | 'T';
		academicYear?: number;
		semester?: 'FIRST' | 'SECOND' | 'SUMMER';
		/** When set, shows the logged-out state; clicking the box calls this. */
		onLoginClick?: () => void;
	}

	let {
		class: className = undefined,
		options,
		value = $bindable(),
		semesterType = 'S',
		semester = 'FIRST',
		academicYear = 2566,
		onLoginClick = undefined
	}: SelectTimetableProp = $props();
</script>

<div class={cn('flex', className)}>
	<div class="flex-1">
		<span class="text-xs text-neutral-400"> {t('scheduling')} </span>
		{#if onLoginClick}
			<button
				type="button"
				class="border-primary text-primary w-full cursor-pointer truncate rounded-lg border p-1 text-left"
				onclick={onLoginClick}
			>
				{t('loginToPlan')}
			</button>
		{:else}
			<div class="flex gap-2.5">
				<select
					class="border-primary text-primary flex-3 rounded-lg border p-1 focus:outline-none"
					bind:value
				>
					{#each options as item (item.id)}
						<option value={item.id}>{item.name}</option>
					{/each}
				</select>

				<!-- TODO: -->
				<div class="truncate rounded-lg border border-neutral-900 px-1 text-xs">
					<div class="text-xs">{formatSemesterType(semesterType)} {academicYear}</div>
					<div class="text-xs">{formatSemester(semester)}</div>
				</div>
			</div>
		{/if}
	</div>
</div>
