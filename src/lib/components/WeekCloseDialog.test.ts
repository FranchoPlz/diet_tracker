import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from '$lib/state.svelte';
import WeekCloseDialog from './WeekCloseDialog.svelte';

describe('WeekCloseDialog', () => {
  beforeEach(() => {
    appState.parsedData = { diets: [], training: { days: [], tips: [], defaultRestSeconds: null } } as never;
    appState.weekTracker = { startedAt: '2026-09-01T12:00:00.000Z', activeDayIndex: 6, weekNumber: 3, trainingWeights: {} };
  });

  afterEach(cleanup);

  it.each([
    ['the "Ahora no" button', () => fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['a tap outside', () => fireEvent.click(screen.getByRole('presentation'))],
  ])('postpones without starting a new week on %s', async (_, dismiss) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(WeekCloseDialog, { onConfirm, onCancel });
    await dismiss();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('starts the next week only when asked', async () => {
    const onConfirm = vi.fn();
    render(WeekCloseDialog, { onConfirm, onCancel: vi.fn() });
    await fireEvent.click(screen.getByRole('button', { name: 'Empezar semana 4' }));
    expect(onConfirm).toHaveBeenCalledWith({ modifyDiet: false, exportTraining: true, resetTraining: true });
  });
});
