import { tv } from 'tailwind-variants';
export { default as StudyProgramChip } from './studyprogram-chip.svelte';

export const chipVariants = tv({
	base: 'border border-neutral-700 text-neutral-700 bg-transparent rounded-full px-3 py-1 text-sm font-medium dark:border-primary dark:text-primary'
});
