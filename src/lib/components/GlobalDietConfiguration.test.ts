import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from '$lib/state.svelte';
import { createDefaultWeekConfig } from '$lib/utils';
import GlobalDietConfiguration from './GlobalDietConfiguration.svelte';

describe('GlobalDietConfiguration', () => {
  beforeEach(() => {
    appState.weekConfig = createDefaultWeekConfig();
    appState.parsedData = {
      diets: [
        { name: 'DIETA 1', intro: '', meals: [] },
        { name: 'DIETA 2', intro: '', meals: [] },
      ],
    };
  });

  afterEach(cleanup);

  it('renders both global editors and completes through its callback', async () => {
    const onComplete = vi.fn();
    render(GlobalDietConfiguration, { onComplete });

    expect(screen.getByRole('heading', { name: 'DIETA 1' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'DIETA 2' })).toBeTruthy();
    const dietOnePanel = screen.getByRole('heading', { name: 'DIETA 1' }).closest('details');
    const dietTwoPanel = screen.getByRole('heading', { name: 'DIETA 2' }).closest('details');
    expect(dietOnePanel?.open).toBe(false);
    expect(dietTwoPanel?.open).toBe(false);
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios de dieta' }));
    expect(onComplete).toHaveBeenCalledOnce();
  });

  it('expands both diet panels together on desktop', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    render(GlobalDietConfiguration, { onComplete: vi.fn() });

    const dietOnePanel = screen.getByRole('heading', { name: 'DIETA 1' }).closest('details')!;
    const dietTwoPanel = screen.getByRole('heading', { name: 'DIETA 2' }).closest('details')!;
    await fireEvent.click(dietOnePanel.querySelector('summary')!);

    expect(dietOnePanel.open).toBe(true);
    await waitFor(() => expect(dietTwoPanel.open).toBe(true));
    vi.unstubAllGlobals();
  });

  it('opened from "Modificar día", changes apply to that day only', async () => {
    render(GlobalDietConfiguration, { onComplete: vi.fn(), initialDayIndex: 2 });
    expect((screen.getByRole('checkbox', { name: 'Excepción para este día' }) as HTMLInputElement).checked).toBe(true);
  });
});
