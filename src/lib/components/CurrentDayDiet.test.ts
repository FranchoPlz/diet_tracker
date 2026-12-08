import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from '$lib/state.svelte';
import { createDefaultWeekConfig } from '$lib/utils';
import CurrentDayDiet from './CurrentDayDiet.svelte';

describe('CurrentDayDiet', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 10)); // Monday 7 Dec 2026, local time
    appState.autoDay = true;
    appState.weekTracker.startedAt = new Date(2026, 11, 7, 9).toISOString();
    appState.weekTracker.activeDayIndex = 0;
    appState.weekConfig = createDefaultWeekConfig();
    appState.parsedData = {
      diets: [{
        name: 'DIETA 1',
        intro: '',
        meals: [{ type: 'COMIDA', options: [{ name: 'Arroz', description: 'Cocinar a fuego lento.', ingredient_lines: [] }] }],
      }],
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('says "hoy" only for today and names the day otherwise', () => {
    render(CurrentDayDiet, { onEdit: vi.fn() });
    expect(screen.getByRole('heading', { name: 'Hoy toca DIETA 1' })).toBeTruthy();
    cleanup();
    appState.weekTracker.activeDayIndex = 2;
    render(CurrentDayDiet, { onEdit: vi.fn() });
    expect(screen.getByRole('heading', { name: 'el miércoles toca DIETA 1' })).toBeTruthy();
  });

  it('shows every meal collapsed and expands each one independently', async () => {
    render(CurrentDayDiet, { onEdit: vi.fn() });
    expect(screen.queryByText('Día 1')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Hoy toca DIETA 1' })).toBeTruthy();
    const toggle = screen.getByRole('button', { name: /COMIDA Arroz/ });

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Cocinar a fuego lento.')).toBeNull();
    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Cómo prepararlo')).toBeTruthy();
    const recipeDetails = screen.getByText('Cómo prepararlo').closest('details')!;
    expect(recipeDetails.open).toBe(false);
    await fireEvent.click(recipeDetails.querySelector('summary')!);
    expect(recipeDetails.open).toBe(true);
    expect(screen.getByText('Cocinar a fuego lento.')).toBeTruthy();
  });
});
