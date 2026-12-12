import { tv } from 'tailwind-variants';
export { default as YearSemesterChip } from './yearsemester-chip.svelte';

export const chipVariants = tv({
	base: 'border border-course-chip text-course-chip bg-transparent rounded-full px-3 py-1 text-sm font-medium'
});
