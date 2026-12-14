<script lang="ts">
	import { defineMessages, useTranslations } from '$lib/i18n';

	interface ErrorDialogProps {
		open?: boolean;
		title?: string;
		message: string;
		onClose?: () => void;
	}

	let { open = $bindable(false), title, message, onClose = () => {} }: ErrorDialogProps = $props();

	const t = useTranslations(
		defineMessages({
			th: { title: 'เกิดข้อผิดพลาด', ok: 'ตกลง' },
			en: { title: 'Something went wrong', ok: 'OK' }
		})
	);

	function close() {
		open = false;
		onClose();
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
		role="presentation"
		onclick={(e) => e.target === e.currentTarget && close()}
		onkeydown={(e) => e.key === 'Escape' && close()}
	>
		<div
			class="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl bg-white p-8 text-center"
			role="alertdialog"
			aria-modal="true"
			tabindex="-1"
		>
			<h2 class="text-xl font-bold text-black">{title ?? t('title')}</h2>
			<p class="text-sm text-neutral-500">{message}</p>
			<button
				type="button"
				class="mt-2 w-full rounded-lg bg-blue-100 py-2.5 text-[16px] font-medium text-[#253A70] transition-colors hover:bg-blue-200"
				onclick={close}
			>
				{t('ok')}
			</button>
		</div>
	</div>
{/if}
