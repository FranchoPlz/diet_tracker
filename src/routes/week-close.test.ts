import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from '$lib/state.svelte';
import { persistCurrentPlan } from '$lib/plan-controller';
import { getPlan, savePlan } from '$lib/storage';
import type { ParseResult, WeekTracker } from '$lib/types';
import { createDefaultWeekConfig } from '$lib/utils';
import { flushWorkspaceAutosave } from '$lib/workspace-controller';
import Page from './+page.svelte';

// Times are local. Week 3 started on Monday 7 Dec 2026.
const local = (value: string) => new Date(value);
const diet = (name: string) => ({
  name, intro: '', meals: [{ type: 'COMIDA', options: [{
    name: 'Arroz', description: null, ingredient_lines: [{
      items: [{ name: 'Arroz', quantity: 80, unit: 'g', note: null }], is_alternatives: false, is_combination: false,
    }],
  }] }],
});
const parsedData = { diets: [diet('DIETA 1'), diet('DIETA 2')] } as unknown as ParseResult;

function week3(extra: Partial<WeekTracker> = {}): WeekTracker {
  return { startedAt: local('2026-12-07T09:00:00').toISOString(), activeDayIndex: 0, weekNumber: 3, trainingWeights: {}, trainingRepetitions: {}, ...extra };
}

/** What another window (installed app or browser tab, same storage) does when it closes week 3. */
async function otherWindowClosesWeek3() {
  const other = (await getPlan(appState.activePlanId!))!;
  other.weekHistory = [{ ...other.weekTracker!, closedAt: new Date().toISOString() }];
  other.weekTracker = { ...other.weekTracker!, weekNumber: 4, startedAt: new Date().toISOString(), activeDayIndex: 0, autoDayDate: '2026-12-14' };
  await savePlan(other);
}

const startButton = () => screen.queryByRole('button', { name: /Empezar semana/ });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  appState.activePlanId = null;
  appState.savedPlans = [];
  appState.autoDay = true;
  appState.parsedData = structuredClone(parsedData);
  appState.weekConfig = createDefaultWeekConfig();
  appState.weekHistory = [];
  appState.shoppingList = [];
  appState.activeListId = null;
  appState.activePlanName = 'Plan';
  appState.configured = true;
  appState.activeTab = 'home';
  appState.persistenceReady = true;
  appState.toast = null;
});

afterEach(async () => {
  // Let "the app came back" handlers and saves finish, so none of them runs on the next test's plan.
  await new Promise(resolve => setTimeout(resolve, 50));
  await flushWorkspaceAutosave();
  cleanup();
  vi.useRealTimers();
});

describe('closing the week from two windows', () => {
  it('an open dialog goes away when the other window already closed the week', async () => {
    vi.setSystemTime(local('2026-12-14T09:00:00')); // Monday
    appState.weekTracker = week3({ autoDayDate: '2026-12-13', activeDayIndex: 6 });
    await persistCurrentPlan();
    render(Page);
    await screen.findByRole('button', { name: 'Empezar semana 4' });
    await flushWorkspaceAutosave();

    vi.setSystemTime(local('2026-12-14T09:01:00'));
    await otherWindowClosesWeek3();
    vi.setSystemTime(local('2026-12-14T09:05:00'));
    window.dispatchEvent(new Event('focus'));

    await waitFor(() => expect(appState.weekTracker.weekNumber).toBe(4));
    await waitFor(() => expect(startButton()).toBeNull());
    expect(appState.weekTracker.weekNumber).toBe(4);
  });

  it('the dialog goes away when this window\'s own save finds the other window\'s newer week', async () => {
    vi.setSystemTime(local('2026-12-14T08:00:00'));
    appState.weekTracker = week3({ autoDayDate: '2026-12-13', activeDayIndex: 6 });
    await persistCurrentPlan();
    vi.setSystemTime(local('2026-12-14T08:30:00'));
    await otherWindowClosesWeek3();
    vi.setSystemTime(local('2026-12-14T09:00:00'));
    appState.activeTab = 'shopping';
    render(Page); // this window still holds week 3 and asks to close it

    await screen.findByRole('button', { name: 'Empezar semana 4' });
    await flushWorkspaceAutosave(); // the save finds the newer week and loads it
    expect(appState.weekTracker.weekNumber).toBe(4);
    await waitFor(() => expect(startButton()).toBeNull());
  });

  it('an out-of-date window on the home tab does not overwrite the other window\'s week', async () => {
    vi.setSystemTime(local('2026-12-14T08:00:00'));
    appState.weekTracker = week3({ autoDayDate: '2026-12-13', activeDayIndex: 6 });
    await persistCurrentPlan();
    vi.setSystemTime(local('2026-12-14T08:30:00'));
    await otherWindowClosesWeek3();
    vi.setSystemTime(local('2026-12-14T09:00:00'));
    render(Page); // the plan library on the home tab refreshes the list of saved plans
    await new Promise(resolve => setTimeout(resolve, 600));
    await flushWorkspaceAutosave();

    expect((await getPlan(appState.activePlanId!))!.weekTracker!.weekNumber).toBe(4);
    expect(appState.weekTracker.weekNumber).toBe(4);
  });
});

describe('postponing the close', () => {
  it('when the calendar already moved on, says the week stays and that it will ask again', async () => {
    vi.setSystemTime(local('2026-12-16T10:00:00')); // Wednesday of the next week: Monday was missed
    appState.weekTracker = week3({ autoDayDate: '2026-12-11', activeDayIndex: 4 });
    await persistCurrentPlan();
    render(Page);

    await screen.findByRole('button', { name: 'Empezar semana 4' });
    expect(appState.weekTracker.activeDayIndex).toBe(2);
    await fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(startButton()).toBeNull();
    expect(appState.toast).toBe('Sigues en la semana 3, estamos en la 4. Te lo volveremos a preguntar al volver a la app.');
    expect(appState.weekTracker).toMatchObject({ weekNumber: 3, activeDayIndex: 2 });

    await fireEvent.click(screen.getByRole('button', { name: 'Cambiar ahora' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Empezar semana 4' }));
    expect(appState.weekTracker).toMatchObject({ weekNumber: 4, activeDayIndex: 2 });
  });

  it('a close opened by hand on Sunday is just dropped, with no notice', async () => {
    vi.setSystemTime(local('2026-12-13T20:00:00')); // Sunday of week 3
    appState.weekTracker = week3({ autoDayDate: '2026-12-13', activeDayIndex: 6 });
    await persistCurrentPlan();
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Cerrar semana' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Ahora no' }));
    expect(startButton()).toBeNull();
    expect(appState.toast).toBeNull();
  });
});

describe('closing the week by hand with automatic day tracking', () => {
  it('browsing the days mid-week never closes it', async () => {
    vi.setSystemTime(local('2026-12-09T10:00:00')); // Wednesday
    appState.weekTracker = week3({ autoDayDate: '2026-12-09', activeDayIndex: 2 });
    await persistCurrentPlan();
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Ir al día 7' }));
    expect(screen.queryByRole('button', { name: 'Cerrar semana' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Siguiente día' }));
    expect(appState.weekTracker.activeDayIndex).toBe(0);
    await fireEvent.click(screen.getByRole('button', { name: 'Ir al día 7' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Ir al día 1' }));
    expect(startButton()).toBeNull();
    expect(appState.weekTracker.weekNumber).toBe(3);
  });

  it('on Sunday "Cerrar semana" still closes it once, and the new week cannot be closed again before Monday', async () => {
    vi.setSystemTime(local('2026-12-13T20:00:00')); // Sunday
    appState.weekTracker = week3({ autoDayDate: '2026-12-13', activeDayIndex: 6 });
    await persistCurrentPlan();
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Cerrar semana' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Empezar semana 4' }));
    expect(appState.weekTracker.weekNumber).toBe(4);
    expect(appState.weekTracker.activeDayIndex).toBe(0);

    await fireEvent.click(screen.getByRole('button', { name: 'Ir al día 7' }));
    expect(screen.queryByRole('button', { name: 'Cerrar semana' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Ir al día 1' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Reiniciar semana manualmente' }));
    expect(startButton()).toBeNull();
    expect(appState.toast).toBe('La semana 4 todavía no ha empezado');

    await flushWorkspaceAutosave();
    vi.setSystemTime(local('2026-12-14T08:00:00')); // Monday: week 4 starts, nothing to close
    window.dispatchEvent(new Event('focus'));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(startButton()).toBeNull();
    expect(appState.weekTracker.weekNumber).toBe(4);
  });

  it('after "Reiniciar semana manualmente" on Saturday, Sunday shows day 1 of the new week, not day 7', async () => {
    vi.setSystemTime(local('2026-12-12T12:00:00')); // Saturday
    appState.weekTracker = week3({ autoDayDate: '2026-12-12', activeDayIndex: 5 });
    await persistCurrentPlan();
    render(Page);
    await fireEvent.click(screen.getByRole('button', { name: 'Reiniciar semana manualmente' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Empezar semana 4' }));
    await flushWorkspaceAutosave();

    vi.setSystemTime(local('2026-12-13T10:00:00')); // Sunday
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(appState.weekTracker.autoDayDate).toBe('2026-12-13'));
    expect(appState.weekTracker.activeDayIndex).toBe(0);
    expect(screen.queryByRole('button', { name: 'Cerrar semana' })).toBeNull();
  });
});
