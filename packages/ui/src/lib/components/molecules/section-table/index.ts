export { default as SectionTable } from './section-table.svelte';

export interface SectionTableData {
	section: string;
	seats: string;
	/** Marks the section as closed. Falls back to `seats === 'ปิด'` when omitted. */
	closed?: boolean;
	classes: ClassInfo[];
}

export interface TeacherInfo {
	/** abbr like nnn */
	abbr: string;
	/** full names and empty means show the abbr only */
	names: Array<{ th: string; en: string }>;
}

export interface ClassInfo {
	teacher: string;
	/** shown instead of teacher when set */
	teachers?: TeacherInfo[];
	schedule: string;
	room: string;
	type: string;
}
