<script lang="ts">
	import { defineMessages, useLocale, useTranslations } from '$lib/i18n';

	import { MediaQuery } from 'svelte/reactivity';

	import { getBuildingFullName } from '@cugetreg/utils/buildings';

	import type { ClassInfo, SectionTableData, TeacherInfo } from '.';

	import { Chip } from '../../atoms/chip';
	import { SelectorButton } from '../../atoms/selector-button';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../atoms/table';
	import * as Tooltip from '../tooltip';

	interface Props {
		class?: string;
		boxed?: boolean;
		tableData: Array<SectionTableData>;
		selectedSection?: string | null;
		onSelectSection?: (section: string) => void;
	}

	let {
		tableData,
		class: className = undefined,
		boxed = true,
		selectedSection = null,
		onSelectSection = () => {}
	}: Props = $props();

	const locale = useLocale();
	const t = useTranslations(
		defineMessages({
			th: {
				section: 'Section {section}',
				sectionHeader: 'เซคชัน',
				seats: 'จำนวนที่รับ',
				instructor: 'ผู้สอน',
				schedule: 'วันเวลาเรียน',
				room: 'ห้องเรียน',
				type: 'รูปแบบ',
				closed: 'ปิด',
				buildingRoom: '{building} ห้อง {room}',
				viewInGoogleMaps: 'ดูใน Google Maps'
			},
			en: {
				section: 'Section {section}',
				sectionHeader: 'Section',
				seats: 'Seats',
				instructor: 'Instructor',
				schedule: 'Schedule',
				room: 'Room',
				type: 'Type',
				closed: 'Closed',
				buildingRoom: '{building}, Room {room}',
				viewInGoogleMaps: 'View in Google Maps'
			}
		})
	);

	const isClosed = (row: SectionTableData) => row.closed ?? row.seats === 'ปิด';
	const seatLabel = (row: SectionTableData) => (isClosed(row) ? t('closed') : row.seats);

	const getSeatColor = (row: SectionTableData) => {
		if (isClosed(row)) return 'bg-surface-container-highest text-white dark:text-neutral-100';
		const value = row.seats;
		if (value.includes('/')) {
			const [taken, total] = value.split('/').map((n) => parseInt(n.trim()));
			if (taken < total) return 'bg-[#D1FEB6] text-[#4B991C] dark:bg-success dark:text-neutral-200';
			return 'bg-[#FDDBDB] text-[#B10C0C] dark:bg-error dark:text-neutral-900';
		}
		return 'bg-surface-container-high text-on-surface-var';
	};

	const isMobile = new MediaQuery('max-width: 767px', false);
	// phones and touch screens like tablets open teacher tooltips on tap
	const tapToOpen = new MediaQuery('(max-width: 767px), (hover: none)', false);
	// only one tooltip open at a time for rooms and teachers
	let openTooltipId = $state<string | null>(null);

	// english names come in all caps
	const titleCase = (name: string) =>
		name.toLowerCase().replace(/(^|[\s-])\S/g, (letter) => letter.toUpperCase());

	const teacherName = (name: TeacherInfo['names'][number]) =>
		locale.current === 'en' ? titleCase(name.en) || name.th : name.th || titleCase(name.en);
</script>

{#if boxed}
	<div class={`flex flex-col gap-4 ${className ?? ''}`}>
		{#each tableData as row, i (i)}
			<div
				class={`rounded-xl border p-4 transition-colors ${
					selectedSection === row.section ? 'border-section-heading' : 'border-section-border'
				} bg-surface-bright`}
			>
				<div class="mb-4 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<p class="text-on-surface text-lg font-semibold">
							{t('section', { section: row.section })}
						</p>
						<Chip closable={false} class={getSeatColor(row)}>
							{seatLabel(row)}
						</Chip>
					</div>
					<SelectorButton
						selected={selectedSection === row.section}
						onClick={() => onSelectSection(row.section)}
					/>
				</div>

				<div class="w-full">
					<div class="w-full">
						<div
							class="text-section-muted mb-2 grid w-full grid-cols-[32fr_98fr_60fr_38fr] gap-2 text-[12px] font-semibold"
						>
							<div class="pr-0">{t('instructor')}</div>
							<div class="pr-0">{t('schedule')}</div>
							<div class="pr-0">{t('room')}</div>
							<div>{t('type')}</div>
						</div>

						<div class="flex flex-col">
							{#each row.classes as cls, j (j)}
								<div
									class={`font-sarabun text-body2 grid w-full grid-cols-[32fr_98fr_60fr_38fr] gap-2 py-2 ${isClosed(row) ? 'text-section-muted' : 'text-on-surface'}`}
								>
									<div class="pr-0">{@render teacherList(cls, `boxed-${i}-${j}`)}</div>
									<div class="pr-0">{cls.schedule}</div>
									<div class="pr-0">{@render classLocation(cls.room, `boxed-${i}-${j}`)}</div>
									<div>{cls.type}</div>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>
		{/each}
	</div>
{:else}
	<Table class={`w-full border-separate border-spacing-0 text-left ${className ?? ''}`}>
		<TableHeader class="bg-surface-container-lowest">
			<TableRow class="text-xs font-semibold tracking-[0.15px] sm:text-base">
				<TableHead class="border-section-header-border text-section-heading"
					>{t('sectionHeader')}</TableHead
				>
				<TableHead class="border-section-header-border text-section-heading">{t('seats')}</TableHead
				>
				<TableHead class="border-section-header-border text-section-heading"
					>{t('instructor')}</TableHead
				>
				<TableHead class="border-section-header-border text-section-heading"
					>{t('schedule')}</TableHead
				>
				<TableHead class="border-section-header-border text-section-heading">{t('room')}</TableHead>
				<TableHead class="border-section-header-border text-section-heading border-r-0"
					>{t('type')}</TableHead
				>
				<TableHead
					class="border-section-header-border text-section-heading border-r-0 border-l-0 text-right"
				></TableHead>
			</TableRow>
		</TableHeader>

		<TableBody>
			{#each tableData as row, i (i)}
				{#each row.classes as cls, j (j)}
					<TableRow class="[&>td]:border-section-border [&>td]:border-b last:[&>td]:border-b-0">
						{#if j === 0}
							<TableCell
								rowspan={row.classes.length}
								class={`text-body2 py-5 ${isClosed(row) ? 'text-section-muted' : 'text-section-foreground'}`}
							>
								{row.section}
							</TableCell>

							<TableCell rowspan={row.classes.length} class="py-5">
								<Chip closable={false} class={getSeatColor(row)}>
									{seatLabel(row)}
								</Chip>
							</TableCell>
						{/if}

						<TableCell
							class={`text-body2 py-5 ${isClosed(row) ? 'text-section-muted' : 'text-section-foreground'}`}
						>
							{@render teacherList(cls, `table-${i}-${j}`)}
						</TableCell>

						<TableCell
							class={`text-body2 py-5 ${isClosed(row) ? 'text-section-muted' : 'text-section-foreground'}`}
						>
							{cls.schedule}
						</TableCell>

						<TableCell
							class={`text-body2 py-5 ${isClosed(row) ? 'text-section-muted' : 'text-section-foreground'}`}
						>
							{@render classLocation(cls.room, `table-${i}-${j}`)}
						</TableCell>

						<TableCell
							class={`text-body2 py-5 ${isClosed(row) ? 'text-section-muted' : 'text-section-foreground'}`}
						>
							{cls.type}
						</TableCell>

						{#if j === 0}
							<TableCell rowspan={row.classes.length} class="py-5 text-right">
								<SelectorButton
									selected={selectedSection === row.section}
									onClick={() => onSelectSection(row.section)}
								/>
							</TableCell>
						{/if}
					</TableRow>
				{/each}
			{/each}
		</TableBody>
	</Table>
{/if}

{#snippet classLocation(location: string, locationId: string)}
	{@const locations = location.trim().split(' ')}
	{@const building = locations[0]}
	{@const roomNumber = locations[1]}

	{@const buildingInfo = getBuildingFullName(building)}
	{@const hoverTitle = t('buildingRoom', {
		building: locale.current === 'en' ? buildingInfo.name_en : buildingInfo.name_th,
		room: roomNumber
	})}

	<Tooltip.Root
		open={openTooltipId === locationId}
		disableCloseOnTriggerClick={isMobile.current}
		onOpenChange={(open) => {
			if (open) openTooltipId = locationId;
			else if (openTooltipId === locationId) openTooltipId = null;
		}}
	>
		<Tooltip.Trigger
			class={`cursor-pointer p-0 text-left ${
				buildingInfo.map_url
					? 'text-blue-500 underline'
					: isMobile.current
						? 'underline decoration-dotted underline-offset-2'
						: 'hover:underline'
			}`}
			onclick={() => {
				if (isMobile.current) {
					openTooltipId = openTooltipId === locationId ? null : locationId;
				}
			}}
		>
			{building}
			{roomNumber}
		</Tooltip.Trigger>
		<Tooltip.Content
			sideOffset={6}
			class="bg-surface-container-lowest text-on-surface max-w-64 shadow-lg"
			arrowClasses="bg-surface-container-lowest"
		>
			{hoverTitle}
			{#if buildingInfo.map_url}
				<a
					href={buildingInfo.map_url}
					target="_blank"
					rel="noopener noreferrer"
					class="block text-blue-500 underline"
				>
					{t('viewInGoogleMaps')}
				</a>
			{/if}
		</Tooltip.Content>
	</Tooltip.Root>
{/snippet}

{#snippet teacherList(cls: ClassInfo, rowId: string)}
	{#if cls.teachers?.length}
		{#each cls.teachers as teacher, k (k)}
			<!-- inline flex keeps the comma right after the name -->
			<span class="inline-flex after:content-[','] last:after:content-none">
				{#if teacher.names.length}
					{@const tooltipId = `teacher-${rowId}-${k}`}
					<!-- ignore tap focus or one tap opens and closes it right away -->
					<Tooltip.Root
						open={openTooltipId === tooltipId}
						disableCloseOnTriggerClick={tapToOpen.current}
						ignoreNonKeyboardFocus
						onOpenChange={(open) => {
							if (open) openTooltipId = tooltipId;
							else if (openTooltipId === tooltipId) openTooltipId = null;
						}}
					>
						<!-- dotted underline so people know they can hover or tap -->
						<Tooltip.Trigger
							class="cursor-pointer p-0 text-left underline decoration-dotted underline-offset-2 hover:decoration-solid"
							onclick={() => {
								if (tapToOpen.current) {
									openTooltipId = openTooltipId === tooltipId ? null : tooltipId;
								}
							}}
						>
							{teacher.abbr}
						</Tooltip.Trigger>
						<Tooltip.Content
							sideOffset={6}
							class="bg-surface-container-lowest text-on-surface max-w-64 shadow-lg"
							arrowClasses="bg-surface-container-lowest"
						>
							{#each teacher.names as name, n (n)}
								<span class="block">{teacherName(name)}</span>
							{/each}
						</Tooltip.Content>
					</Tooltip.Root>
				{:else}
					{teacher.abbr}
				{/if}
			</span>
		{/each}
	{:else}
		{cls.teacher}
	{/if}
{/snippet}
