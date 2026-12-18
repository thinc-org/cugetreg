export { default as SectionTable } from './section-table.svelte';

export interface SectionTableData {
	section: string;
	seats: string;
	/** Marks the section as closed. Falls back to `seats === 'ปิด'` when omitted. */
	closed?: boolean;
	classes: ClassInfo[];
}

export interface TeacherInfo {
	/** As Reg Chula prints it, e.g. `NNN`. */
	abbr: string;
	/**
	 * Who the abbreviation is. Empty when unknown, and then only the abbreviation
	 * is shown. Can hold several people: one abbreviation is sometimes shared by
	 * two instructors in the same section.
	 */
	names: Array<{ th: string; en: string }>;
}

export interface ClassInfo {
	teacher: string;
	/** Per-abbreviation detail. When given, it is shown instead of `teacher`. */
	teachers?: TeacherInfo[];
	schedule: string;
	room: string;
	type: string;
}
