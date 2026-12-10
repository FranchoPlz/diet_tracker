<script lang="ts">
  import { appState } from '$lib/state.svelte';
  import { scheduleWorkspaceAutosave, selectActiveTab } from '$lib/workspace-controller';
  import { persistCurrentList } from '$lib/list-controller';
  import { SHOPPING_CATEGORIES, normalizeShoppingItem } from '$lib/shopping';
  import { downloadShoppingPdf } from '$lib/shopping-export';
  import { formatQuantity } from '$lib/utils';
  import type { ShoppingCategory, ShoppingListItem } from '$lib/types';
  import ListLibrary from './ListLibrary.svelte';

  let search = $state('');
  let pendingOnly = $state(false);
  let editingId = $state<string | null>(null);

  const checkedCount = $derived(appState.shoppingList.filter(item => item.checked).length);
  const nothingShown = $derived(SHOPPING_CATEGORIES.every(category => visibleItems(category).length === 0));

  function visibleItems(category: ShoppingCategory) {
    return appState.shoppingList.filter(item => item.category === category
      && item.name.toLowerCase().includes(search.trim().toLowerCase())
      && (!pendingOnly || !item.checked));
  }

  function updateItem<K extends keyof ShoppingListItem>(id: string, field: K, value: ShoppingListItem[K]) {
    const item = appState.shoppingList.find(candidate => candidate.id === id);
    if (!item) return;
    item[field] = value;
    scheduleWorkspaceAutosave();
  }

  let nameBeforeEdit = '';

  function startEditing(item: ShoppingListItem) {
    finishEditing();
    editingId = item.id;
    nameBeforeEdit = item.name;
  }

  // A product never ends up without a name: an empty one gets back the name it had.
  function finishEditing() {
    const item = appState.shoppingList.find(candidate => candidate.id === editingId);
    if (item && item.name !== item.name.trim()) updateItem(item.id, 'name', item.name.trim());
    if (item && !item.name) updateItem(item.id, 'name', nameBeforeEdit);
    editingId = null;
  }

  function setQuantity(item: ShoppingListItem, value: string) {
    const quantity = value === '' ? null : Number(value);
    if (quantity === null || (Number.isFinite(quantity) && quantity >= 0)) updateItem(item.id, 'quantity', quantity);
  }

  function addItem() {
    const item = normalizeShoppingItem({ name: 'Nuevo producto', quantity: 1, unit: 'unidad', count: 1, custom: true });
    appState.shoppingList = [...appState.shoppingList, item];
    startEditing(item);
    scheduleWorkspaceAutosave();
  }

  function removeItem(id: string) {
    appState.shoppingList = appState.shoppingList.filter(item => item.id !== id);
    scheduleWorkspaceAutosave();
  }

  async function saveList() {
    try {
      await persistCurrentList();
    } catch (error) {
      appState.error = error instanceof Error ? error.message : String(error);
    }
  }
</script>

{#if appState.shoppingList.length > 0 || appState.activeListId}
  <section class="compact-shopping min-w-0 max-w-full rounded-3xl border border-stone-200 bg-white shadow-sm dark:border-stone-700 dark:bg-stone-900">
    <div class="compact-shopping-header border-b border-stone-200 p-5 dark:border-stone-700">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-brand-text">En el supermercado</p>
      <h2 class="mt-1 text-2xl font-black text-stone-900 dark:text-white">{appState.activeListName}</h2>
      <div class="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-stone-500 dark:text-stone-400">{checkedCount} de {appState.shoppingList.length} en el carro</p>
        <label class="flex items-center gap-2 text-xs font-bold text-stone-500">
          <input type="checkbox" bind:checked={pendingOnly} class="accent-teal-700" /> Solo pendientes
        </label>
      </div>
      <div class="mt-4 flex flex-wrap gap-2">
        <input bind:value={appState.activeListName} aria-label="Nombre de la lista" class="min-w-0 basis-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm font-bold outline-none focus:border-teal-600 dark:border-stone-700 dark:bg-stone-800 sm:flex-1 sm:basis-auto" />
        <button class="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white" onclick={() => void saveList()}>Guardar lista</button>
        <ListLibrary />
      </div>
      <div class="mt-4 flex gap-2">
        <input bind:value={search} type="search" placeholder="Buscar ingrediente" class="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm outline-none focus:border-teal-600 dark:border-stone-700 dark:bg-stone-800" />
        <button class="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-xl font-black text-white" onclick={addItem} aria-label="Añadir producto">+</button>
      </div>
    </div>

    <div class="overflow-visible md:max-h-[40rem] md:overflow-y-auto md:overscroll-contain">
      {#each SHOPPING_CATEGORIES as category}
        {@const items = visibleItems(category)}
        {#if items.length > 0}
          <details open class="border-b border-stone-100 last:border-0 dark:border-stone-800">
            <summary class="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 cursor-pointer bg-stone-50 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-stone-500 dark:bg-stone-800 dark:text-stone-300 md:top-0">{category} · {items.length}</summary>
            <div class="divide-y divide-stone-100 dark:divide-stone-800">
              {#each items as item (item.id)}
                <div class="compact-shopping-item flex min-w-0 items-start gap-2 px-4 py-3.5 sm:gap-3 sm:px-5">
                   <label class="grid min-h-11 min-w-11 shrink-0 place-items-center"><input type="checkbox" bind:checked={item.checked} onchange={() => scheduleWorkspaceAutosave()} class="size-5 accent-teal-700" aria-label="Marcar {item.name}" /></label>
                  <div class="min-w-0 flex-1">
                    {#if editingId === item.id}
                      <input value={item.name} oninput={(event) => updateItem(item.id, 'name', event.currentTarget.value)} class="w-full rounded-lg border border-stone-200 px-2 py-1 font-bold aria-invalid:border-red-500 dark:border-stone-700 dark:bg-stone-800" aria-label="Producto" aria-invalid={!item.name.trim()} />
                      {#if !item.name.trim()}<p class="mt-1 text-xs font-bold text-red-600 dark:text-red-400">El producto necesita un nombre.</p>{/if}
                      <div class="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
                        <input type="number" step="any" min="0" value={item.quantity ?? ''} oninput={(event) => setQuantity(item, event.currentTarget.value)} onblur={(event) => { event.currentTarget.value = String(item.quantity ?? ''); }} class="min-w-0 rounded-lg border border-stone-200 px-2 py-1 text-sm invalid:border-red-500 invalid:text-red-600 dark:border-stone-700 dark:bg-stone-800" aria-label="Cantidad" />
                        <input value={item.unit ?? ''} oninput={(event) => updateItem(item.id, 'unit', event.currentTarget.value || null)} class="min-w-0 rounded-lg border border-stone-200 px-2 py-1 text-sm dark:border-stone-700 dark:bg-stone-800" aria-label="Unidad" />
                        <select value={item.category} onchange={(event) => updateItem(item.id, 'category', event.currentTarget.value as ShoppingCategory)} class="col-span-2 min-w-0 max-w-full rounded-lg border border-stone-200 px-2 py-1 text-xs dark:border-stone-700 dark:bg-stone-800 sm:col-span-1" aria-label="Categoría">
                          {#each SHOPPING_CATEGORIES as choice}<option value={choice}>{choice}</option>{/each}
                        </select>
                      </div>
                    {:else}
                      <button class="w-full text-left" onclick={() => startEditing(item)}>
                        <span class="block truncate font-bold capitalize {item.checked ? 'text-stone-400 line-through' : 'text-stone-800 dark:text-stone-100'}">{item.name}</span>
                        <span class="text-xs text-stone-500">{formatQuantity(item.quantity, item.unit)}</span>
                      </button>
                    {/if}
                  </div>
                  <div class="flex shrink-0 flex-col gap-1 sm:flex-row">
                     <button class="min-h-11 min-w-11 rounded-lg px-2 text-xs font-bold text-brand-text hover:bg-teal-50" onclick={() => editingId === item.id ? finishEditing() : startEditing(item)}>{editingId === item.id ? 'Listo' : 'Editar'}</button>
                     <button class="min-h-11 min-w-11 rounded-lg px-2 text-xs font-bold text-red-500 hover:bg-red-50" onclick={() => removeItem(item.id)} aria-label="Eliminar {item.name}">×</button>
                  </div>
                </div>
              {/each}
            </div>
          </details>
        {/if}
      {/each}
      {#if nothingShown && appState.shoppingList.length > 0}
        <p class="px-5 py-8 text-center text-sm font-bold text-stone-500 dark:text-stone-400">
          {search.trim() ? `Ningún producto coincide con «${search.trim()}».` : 'No quedan productos pendientes.'}
        </p>
      {/if}
    </div>

  </section>
  <button class="mt-3 w-full rounded-2xl border border-stone-200 bg-white px-3 py-3 text-sm font-bold dark:border-stone-700 dark:bg-stone-900" onclick={() => downloadShoppingPdf(appState.activeListName, appState.shoppingList)}>Guardar PDF</button>
{:else}
  <section class="rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-sm dark:border-stone-700 dark:bg-stone-900">
    <p class="text-xs font-bold uppercase tracking-[0.2em] text-brand-text">En el supermercado</p>
    <h2 class="mt-1 text-xl font-black text-stone-900 dark:text-white">Aún no hay lista de la compra</h2>
    <p class="mt-2 text-sm text-stone-600 dark:text-stone-300">Guarda la dieta para calcularla con las comidas de la semana, o empieza una lista a mano.</p>
    <div class="mt-4 flex flex-wrap justify-center gap-2">
      {#if appState.parsedData}
        <button type="button" class="app-accent-button min-h-11 rounded-xl px-4 text-sm font-black" onclick={() => void selectActiveTab('diet')}>Configurar la dieta</button>
      {/if}
      <button type="button" class="min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-black dark:border-stone-600" onclick={addItem}>Añadir producto</button>
    </div>
  </section>
{/if}
