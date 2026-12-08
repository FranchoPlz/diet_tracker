<script lang="ts">
  import { appState } from '$lib/state.svelte';
  import { downloadTrainingPdf } from '$lib/training-export';
  import { reopenableWeek } from '$lib/week-tracker';

  let { onReopen } = $props<{ onReopen: () => void }>();

  const previous = $derived(reopenableWeek());
  const training = $derived(appState.parsedData?.training);
  const day = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
</script>

{#if previous}
  <button
    type="button"
    class="min-h-11 w-full rounded-2xl border border-orange-400 px-4 py-3 text-sm font-black text-warm"
    onclick={onReopen}
  >Volver a la semana {previous.weekNumber}</button>
{/if}
{#if appState.weekHistory.length}
  <details class="app-surface rounded-2xl border px-4 py-1">
    <summary class="min-h-11 cursor-pointer py-3 text-sm font-black">Semanas anteriores ({appState.weekHistory.length})</summary>
    <ul class="divide-y divide-stone-200 pb-2 dark:divide-stone-700">
      {#each appState.weekHistory as week (week.closedAt)}
        <li class="flex items-center justify-between gap-3 py-2">
          <span class="min-w-0">
            <span class="block font-black">Semana {week.weekNumber}</span>
            <span class="block text-xs text-stone-500 dark:text-stone-400">{week.undone ? 'Deshecha' : 'Cerrada'} el {day(week.closedAt)}</span>
          </span>
          {#if training}
            <button
              type="button"
              class="min-h-11 rounded-xl border border-stone-300 px-3 text-sm font-black dark:border-stone-600"
              aria-label={`Descargar el PDF del entrenamiento de la semana ${week.weekNumber}`}
              onclick={() => downloadTrainingPdf(training, week, appState.activePlanName)}
            >PDF</button>
          {/if}
        </li>
      {/each}
    </ul>
  </details>
{/if}
