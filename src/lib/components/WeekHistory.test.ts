import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from '$lib/state.svelte';
import WeekHistory from './WeekHistory.svelte';

const week = (weekNumber: number, extra = {}) => ({
  startedAt: '2026-11-30T09:00:00.000Z', activeDayIndex: 6, weekNumber, trainingWeights: {}, closedAt: `2026-12-0${weekNumber}T20:00:00.000Z`, ...extra,
});

describe('WeekHistory', () => {
  beforeEach(() => {
    appState.parsedData = { diets: [], training: { days: [], tips: [], defaultRestSeconds: null } } as never;
    appState.weekTracker = { startedAt: '2026-12-07T09:00:00.000Z', activeDayIndex: 0, weekNumber: 6, trainingWeights: {} };
    appState.weekHistory = [week(5), week(4)];
  });

  afterEach(cleanup);

  it('offers to reopen the week just closed and lists the closed weeks', async () => {
    const onReopen = vi.fn();
    render(WeekHistory, { onReopen });
    await fireEvent.click(screen.getByRole('button', { name: 'Volver a la semana 5' }));
    expect(onReopen).toHaveBeenCalledOnce();
    expect(screen.getByText('Semanas anteriores (2)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Descargar el PDF del entrenamiento de la semana 4' })).toBeTruthy();
  });

  it('does not offer to reopen an undone week, nor PDFs without a training plan', () => {
    appState.weekTracker.weekNumber = 5;
    appState.weekHistory = [week(6, { undone: true })];
    appState.parsedData = { diets: [] } as never;
    render(WeekHistory, { onReopen: vi.fn() });
    expect(screen.queryByRole('button', { name: /Volver a la semana/ })).toBeNull();
    expect(screen.getByText(/Deshecha el/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Descargar el PDF/ })).toBeNull();
  });
});
