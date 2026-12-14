<script lang="ts">
  import { onMount } from 'svelte';
  import { appState } from '$lib/state.svelte';
  import { completeConfiguration, flushWorkspaceAutosave, reloadIfChangedElsewhere, selectActiveTab } from '$lib/workspace-controller';
  import AppTabs from '$lib/components/AppTabs.svelte';
  import { calculateActivePlan } from '$lib/plan-controller';
  import type { AppTab } from '$lib/types';
  import DayNavigator from '$lib/components/DayNavigator.svelte';
  import CurrentDayDiet from '$lib/components/CurrentDayDiet.svelte';
  import DietPdfExportButton from '$lib/components/DietPdfExportButton.svelte';
  import GlobalDietConfiguration from '$lib/components/GlobalDietConfiguration.svelte';
  import HomeOverview from '$lib/components/HomeOverview.svelte';
  import PdfUpload from '$lib/components/PdfUpload.svelte';
  import ShoppingList from '$lib/components/ShoppingList.svelte';
  import SettingsMenu from '$lib/components/SettingsMenu.svelte';
  import ListLibrary from '$lib/components/ListLibrary.svelte';
  import { getSwipedTab } from '$lib/swipe';
  import TrainingView from '$lib/components/TrainingView.svelte';
  import TrainingPlanner from '$lib/components/TrainingPlanner.svelte';
  import WeekCloseDialog from '$lib/components/WeekCloseDialog.svelte';
  import { downloadTrainingPdf } from '$lib/training-export';
  import { hideToast, showToast } from '$lib/toast';
  import { canCloseWeek, closesAfterLastDay, recordedSince, reopenableWeek, reopenPreviousWeek, setActiveDay, startNextWeek, syncActiveDay, weekIsOver } from '$lib/week-tracker';
  import { cloneData } from '$lib/utils';

  let gestureStart = $state<{ x: number; y: number; target: EventTarget | null } | null>(null);
  let syncedPlanId = $state<string | null>(null);
  let dietEditDayIndex = $state<number | null>(null);
  // The week the close dialog was opened for. If it changes underneath (another window closed
  // it, or a newer save was loaded), the dialog goes away instead of offering the next week.
  let closingWeek = $state<number | null>(null);
  // "Ahora no" on the week close dialog: ask again when the app comes back, not every minute.
  let weekCloseSnoozed = false;

  $effect(() => {
    if (closingWeek !== null && closingWeek !== appState.weekTracker.weekNumber) closingWeek = null;
  });

  $effect(() => {
    if (!appState.persistenceReady || !appState.parsedData || appState.activePlanId === syncedPlanId) return;
    syncedPlanId = appState.activePlanId;
    syncCurrentDay();
  });

  function setTab(tab: AppTab) {
    void flushWorkspaceAutosave();
    void selectActiveTab(tab);
  }

  function startGesture(event: TouchEvent) {
    if (!appState.parsedData || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (touch) gestureStart = { x: touch.clientX, y: touch.clientY, target: event.target };
  }

  function endGesture(event: TouchEvent) {
    if (!gestureStart) return;
    const start = gestureStart;
    gestureStart = null;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const next = getSwipedTab(appState.activeTab, start, { x: touch.clientX, y: touch.clientY });
    if (next) setTab(next);
  }

  function cancelGesture() {
    gestureStart = null;
  }

  onMount(() => {
    const options = { passive: true, capture: true };
    const resume = async () => {
      weekCloseSnoozed = false;
      await reloadIfChangedElsewhere();
      syncCurrentDay();
    };
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') void resume();
      else void flushWorkspaceAutosave();
    };
    const flush = () => { void flushWorkspaceAutosave(); };
    window.addEventListener('touchstart', startGesture, options);
    window.addEventListener('touchend', endGesture, options);
    window.addEventListener('touchcancel', cancelGesture, options);
    window.addEventListener('focus', resume);
    window.addEventListener('blur', flush);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', syncWhenVisible);
    const daySyncTimer = window.setInterval(syncCurrentDay, 60_000);

    return () => {
      window.removeEventListener('touchstart', startGesture, options);
      window.removeEventListener('touchend', endGesture, options);
      window.removeEventListener('touchcancel', cancelGesture, options);
      window.removeEventListener('focus', resume);
      window.removeEventListener('blur', flush);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      window.clearInterval(daySyncTimer);
    };
  });

  function syncCurrentDay() {
    if (appState.parsedData && syncActiveDay() && !weekCloseSnoozed) closeWeek();
  }

  function closeWeek() {
    if (canCloseWeek()) closingWeek = appState.weekTracker.weekNumber;
    else showToast(`La semana ${appState.weekTracker.weekNumber} todavía no ha empezado`);
  }

  // "Ahora no" keeps the week. If the calendar already moved on, the app asks again when it comes
  // back: say so, or the dialog looks like it ignored the answer.
  function postponeWeek() {
    closingWeek = null;
    weekCloseSnoozed = true;
    const week = appState.weekTracker.weekNumber;
    if (weekIsOver()) showToast(`Sigues en la semana ${week}, estamos en la ${week + 1}. Te lo volveremos a preguntar al volver a la app.`, { label: 'Cambiar ahora', run: closeWeek });
  }

  function startWeek({ modifyDiet, exportTraining, resetTraining }: { modifyDiet: boolean; exportTraining: boolean; resetTraining: boolean }) {
    // Once, and only for the week the dialog was opened for: not after a second tap, nor when
    // another window already closed it.
    if (closingWeek === null || closingWeek !== appState.weekTracker.weekNumber) return;
    closingWeek = null;
    const closed = cloneData(appState.weekTracker);
    startNextWeek(resetTraining);
    if (exportTraining && appState.parsedData?.training) downloadTrainingPdf(appState.parsedData.training, closed, appState.activePlanName);
    showToast(`Semana ${appState.weekTracker.weekNumber} empezada`, { label: 'Deshacer', run: reopenWeek });
    if (modifyDiet) void selectActiveTab('diet');
  }

  function reopenWeek() {
    const previous = reopenableWeek();
    if (!previous) return;
    const active = appState.weekTracker.weekNumber;
    if (recordedSince(previous) && !confirm(`Ya hay registros en la semana ${active}. Volverás a la semana ${previous.weekNumber} y la ${active} quedará en Semanas anteriores.`)) return;
    reopenPreviousWeek();
    // The calendar may already be in the next week: do not ask to close it again until the app comes back.
    weekCloseSnoozed = true;
    showToast(`Has vuelto a la semana ${appState.weekTracker.weekNumber}`);
  }

  function selectDay(dayIndex: number) {
    if (appState.weekTracker.activeDayIndex === 6 && dayIndex === 0 && closesAfterLastDay()) closeWeek();
    else setActiveDay(dayIndex);
  }

  function nextDay() {
    if (appState.weekTracker.activeDayIndex === 6 && closesAfterLastDay()) closeWeek();
    else setActiveDay((appState.weekTracker.activeDayIndex + 1) % 7);
  }

  async function saveConfiguration() {
    if (!appState.parsedData) return;
    calculateActivePlan();
    await completeConfiguration();
    showToast('Dieta guardada');
    dietEditDayIndex = null;
  }

  function openException(dayIndex: number) {
    setActiveDay(dayIndex);
    dietEditDayIndex = dayIndex;
    void selectActiveTab('diet');
  }
</script>

<svelte:head><title>Mi semana · DG Nutrición</title></svelte:head>

<main class="w-full min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))]">
  {#if !appState.persistenceReady}
    <div class="mx-auto grid min-h-64 max-w-[1480px] place-items-center px-4 sm:px-6 lg:px-8" role="status">
      <p class="font-bold text-stone-500">Recuperando tu plan…</p>
    </div>
  {:else}
    {#if !appState.parsedData && appState.activeListId}
      <div class="mx-auto max-w-3xl space-y-4 px-3 sm:px-6 lg:px-8">
        <div class="flex justify-end"><PdfUpload compact actionLabel="Cargar dieta" /></div>
        <ShoppingList />
      </div>
    {:else if !appState.parsedData}
      <div class="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8">
        <header class="mb-8 max-w-3xl">
          <p class="mb-2 text-xs font-black uppercase tracking-[0.28em] text-warm">Plan semanal</p>
          <h1 class="text-4xl font-black tracking-[-0.04em] text-stone-950 dark:text-white sm:text-6xl">Del menú al carro,<br /><span class="text-stone-400">sin hacer cuentas.</span></h1>
          <p class="mt-4 max-w-2xl text-base leading-relaxed text-stone-600 dark:text-stone-400">Carga tu dieta para configurar tus comidas, consultar el entrenamiento y preparar la compra.</p>
        </header>
        <div class="mb-4 flex justify-end"><ListLibrary /></div>
        <PdfUpload actionLabel="Seleccionar PDF" />
      </div>
    {:else}
      <AppTabs active={appState.activeTab} onChange={setTab} shoppingCount={appState.shoppingList.length} />

      <div id="panel-{appState.activeTab}" aria-labelledby="tab-{appState.activeTab}" class="mx-auto mt-4 max-w-[1480px] touch-pan-y space-y-4 px-3 sm:px-6 lg:px-8" role="tabpanel" tabindex="0">
        {#if appState.activeTab === 'home'}
          <div class="space-y-4"><HomeOverview onResetWeek={closeWeek} onReopenWeek={reopenWeek} /><DayNavigator onSelect={selectDay} onNext={nextDay} /><CurrentDayDiet onEdit={openException} /></div>
        {:else if appState.activeTab === 'diet'}
          <div class="space-y-5">
            {#key dietEditDayIndex}
              <GlobalDietConfiguration initialDayIndex={dietEditDayIndex} onComplete={() => void saveConfiguration()} />
            {/key}
            <div class="flex justify-center"><DietPdfExportButton /></div>
          </div>
        {:else if appState.activeTab === 'training'}
          <div class="space-y-4"><DayNavigator onSelect={selectDay} onNext={nextDay} /><TrainingPlanner /><TrainingView /></div>
        {:else if appState.activeTab === 'shopping'}
          <div class="mx-auto max-w-3xl">
            <ShoppingList />
          </div>
        {:else}
          <SettingsMenu />
        {/if}
      </div>
    {/if}
  {/if}
  {#if closingWeek !== null && closingWeek === appState.weekTracker.weekNumber}
    <WeekCloseDialog
      onConfirm={startWeek}
      onCancel={postponeWeek}
    />
  {/if}
  {#if appState.toast}
    <div class="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm flex-wrap items-center justify-center gap-x-3 rounded-2xl bg-stone-950 px-4 py-3 text-center font-black text-white shadow-2xl" role="status" aria-live="polite">
      <span class="min-w-0 grow basis-48">{appState.toast}</span>
      {#if appState.toastAction}
        {@const action = appState.toastAction}
        <button type="button" class="min-h-11 shrink-0 whitespace-nowrap rounded-xl px-3 font-black text-orange-300 underline" onclick={() => { const { run } = action; hideToast(); run(); }}>{action.label}</button>
      {/if}
    </div>
  {/if}
</main>
