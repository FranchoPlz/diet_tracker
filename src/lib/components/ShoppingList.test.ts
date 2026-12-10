import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { appState } from '$lib/state.svelte';
import { normalizeShoppingItem } from '$lib/shopping';
import ShoppingList from './ShoppingList.svelte';

describe('ShoppingList', () => {
  beforeEach(() => {
    appState.activeListId = null;
    appState.activeListName = 'Lista calculada';
    appState.shoppingList = [normalizeShoppingItem({ name: 'Arroz', quantity: 80, unit: 'g', count: 1 })];
    appState.activePlanName = 'Plan activo';
  });

  afterEach(cleanup);

  it('removes an item', async () => {
    render(ShoppingList);

    await fireEvent.click(screen.getByRole('button', { name: 'Eliminar Arroz' }));

    expect(appState.shoppingList).toEqual([]);
  });

  it('exposes list naming, saving, library, and sharing controls', async () => {
    render(ShoppingList);

    expect((screen.getByRole('textbox', { name: 'Nombre de la lista' }) as HTMLInputElement).value).toBe('Lista calculada');
    expect(screen.getByRole('button', { name: 'Guardar lista' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mis listas' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar PDF' })).toBeTruthy();
    for (const name of ['Mostrar QR', 'Importar']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Lista calculada' })).toBeTruthy();
  });

  it('keeps an item checked when its name changes', async () => {
    render(ShoppingList);

    await fireEvent.click(screen.getByRole('checkbox', { name: 'Marcar Arroz' }));
    await fireEvent.click(screen.getByRole('button', { name: /Arroz 80 g/ }));
    await fireEvent.input(screen.getByRole('textbox', { name: 'Producto' }), { target: { value: 'Arroz integral' } });

    expect((screen.getByRole('checkbox', { name: 'Marcar Arroz integral' }) as HTMLInputElement).checked).toBe(true);
  });

  it('explains an empty list and lets you start one', async () => {
    appState.shoppingList = [];
    render(ShoppingList);
    expect(screen.getByRole('heading', { name: 'Aún no hay lista de la compra' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Añadir producto' }));
    expect(appState.shoppingList).toHaveLength(1);
  });

  it('gives a product back its name if it is left empty', async () => {
    render(ShoppingList);
    await fireEvent.click(screen.getByRole('button', { name: /Arroz 80 g/ }));
    await fireEvent.input(screen.getByRole('textbox', { name: 'Producto' }), { target: { value: '   ' } });
    expect(screen.getByText('El producto necesita un nombre.')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(appState.shoppingList[0].name).toBe('Arroz');
  });

  it('only stores quantities of zero or more', async () => {
    render(ShoppingList);
    await fireEvent.click(screen.getByRole('button', { name: /Arroz 80 g/ }));
    const quantity = screen.getByRole('spinbutton', { name: 'Cantidad' });
    await fireEvent.input(quantity, { target: { value: '-5' } });
    expect(appState.shoppingList[0].quantity).toBe(80);
    await fireEvent.input(quantity, { target: { value: '120' } });
    expect(appState.shoppingList[0].quantity).toBe(120);
  });

  it('says when a search finds nothing or nothing is left to buy', async () => {
    render(ShoppingList);
    await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'pizza' } });
    expect(screen.getByText('Ningún producto coincide con «pizza».')).toBeTruthy();
    await fireEvent.input(screen.getByRole('searchbox'), { target: { value: '' } });
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Marcar Arroz' }));
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Solo pendientes' }));
    expect(screen.getByText('No quedan productos pendientes.')).toBeTruthy();
  });
});
