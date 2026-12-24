<script lang="ts">
  import Footer from '$lib/components/footer.svelte';
  import termsConditions from '$lib/markdowns/terms-and-conditions.md?raw';

  import SvelteMarkdown from 'svelte-markdown';
</script>

<div class="flex flex-col items-center justify-center pt-5">
  <div class="prose w-[90vw] pb-10 md:w-[60vw]">
    <SvelteMarkdown source={termsConditions} />
  </div>
  <Footer />
</div>
