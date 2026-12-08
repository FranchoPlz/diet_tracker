import { beforeEach, describe, expect, it } from 'vitest';

import { appState } from './state.svelte';
import { recordedSince, reopenableWeek, reopenPreviousWeek, repetitionTargets, seriesCount, setActiveDay, setProgressValue, setSteps, startNextWeek, syncActiveDay } from './week-tracker';

describe('week tracker', () => {
  beforeEach(() => {
    appState.activePlanId = null;
    appState.autoDay = true;
    appState.weekTracker = { startedAt: '2026-09-01T12:00:00.000Z', activeDayIndex: 0, weekNumber: 1, trainingWeights: {}, trainingRepetitions: {} };
    appState.weekHistory = [];
  });

  it('follows the local weekday and reports when the calendar week changes', () => {
    expect(syncActiveDay(new Date('2026-09-04T12:00:00.000Z'))).toBe(false);
    expect(appState.weekTracker.activeDayIndex).toBe(4);
    expect(syncActiveDay(new Date('2026-09-08T12:00:00.000Z'))).toBe(true);
    expect(appState.weekTracker.activeDayIndex).toBe(1);
  });

  it('leaves a manually selected day unchanged when automatic tracking is disabled', () => {
    appState.autoDay = false;
    appState.weekTracker.activeDayIndex = 5;
    expect(syncActiveDay(new Date('2026-09-08T12:00:00.000Z'))).toBe(false);
    expect(appState.weekTracker.activeDayIndex).toBe(5);
  });

  it('in manual tracking, counts the week from the chosen day', () => {
    appState.autoDay = false;
    setActiveDay(4, new Date('2026-09-04T12:00:00.000Z'));
    expect(appState.weekTracker.startedAt).toBe('2026-08-31T12:00:00.000Z');
    expect(appState.weekTracker.activeDayIndex).toBe(4);
  });

  it('keeps a day chosen today through screen locks and restarts, and moves to today once on a new date', () => {
    syncActiveDay(new Date('2026-09-02T09:00:00.000Z'));
    setActiveDay(1, new Date('2026-09-02T19:00:00.000Z'));
    expect(syncActiveDay(new Date('2026-09-02T19:05:00.000Z'))).toBe(false);
    expect(syncActiveDay(new Date('2026-09-02T21:00:00.000Z'))).toBe(false);
    expect(appState.weekTracker.activeDayIndex).toBe(1);

    syncActiveDay(new Date('2026-09-03T07:45:00.000Z'));
    expect(appState.weekTracker.activeDayIndex).toBe(3);
    setActiveDay(2, new Date('2026-09-03T07:46:00.000Z'));
    syncActiveDay(new Date('2026-09-03T07:47:00.000Z'));
    expect(appState.weekTracker.activeDayIndex).toBe(2);
  });

  it('does not close the week when the user looks at a later day', () => {
    syncActiveDay(new Date('2026-09-02T18:55:00.000Z')); // the app opens
    const startedAt = appState.weekTracker.startedAt;
    setActiveDay(6, new Date('2026-09-02T19:00:00.000Z'));
    expect(appState.weekTracker.startedAt).toBe(startedAt);
    expect(syncActiveDay(new Date('2026-09-02T19:05:00.000Z'))).toBe(false);
    expect(appState.weekTracker.activeDayIndex).toBe(6);
  });

  it('starts another week and optionally retains training weights', () => {
    appState.weekTracker.trainingWeights = { '0:0': ['25'] };
    startNextWeek(false, new Date('2026-09-08T12:00:00.000Z'));
    expect(appState.weekTracker).toEqual({
      startedAt: '2026-09-08T12:00:00.000Z', activeDayIndex: 1, autoDayDate: '2026-09-08', weekNumber: 2, trainingWeights: { '0:0': ['25'] }, trainingRepetitions: {},
    });
  });

  it('derives a safe number of weight fields from the series label', () => {
    expect(seriesCount('4')).toBe(4);
    expect(seriesCount('3 series')).toBe(3);
    expect(seriesCount('')).toBe(1);
  });

  it('records completed repetitions for each series', () => {
    setProgressValue('0:1', 'repetitions', 2, '9');
    expect(appState.weekTracker.trainingRepetitions?.['0:1']).toEqual([undefined, undefined, '9']);
  });

  it('maps ordinal and superseries repetition targets to each series', () => {
    expect(repetitionTargets('1º - 10\n2º - 10\n3º - 8\n4º - 8', 4)).toEqual(['10', '10', '8', '8']);
    expect(repetitionTargets('12 - 12 - 10 - 8\n10 - 10 - 10 - 10', 4)).toEqual(['12 / 10', '12 / 10', '10 / 10', '8 / 10']);
    expect(repetitionTargets('12', 3)).toEqual(['12', '12', '12']);
  });

  describe('closed weeks', () => {
    const closeWeekWith = (resetTraining: boolean) => {
      appState.weekTracker.activeDayIndex = 6;
      appState.weekTracker.trainingWeights = { '0:0': ['30', '32'] };
      appState.weekTracker.stepsByDay = { '1:6': '9000' };
      startNextWeek(resetTraining, new Date('2026-09-07T20:00:00.000Z'));
    };

    it('keeps a copy of every closed week, most recent first, up to twelve', () => {
      closeWeekWith(true);
      expect(appState.weekHistory).toEqual([expect.objectContaining({
        weekNumber: 1, activeDayIndex: 6, trainingWeights: { '0:0': ['30', '32'] }, stepsByDay: { '1:6': '9000' }, closedAt: '2026-09-07T20:00:00.000Z',
      })]);
      for (let week = 0; week < 15; week++) startNextWeek();
      expect(appState.weekHistory).toHaveLength(12);
      expect(appState.weekHistory[0].weekNumber).toBe(16);
    });

    it('reopens the previous week exactly as it was closed', () => {
      closeWeekWith(true);
      expect(reopenableWeek()?.weekNumber).toBe(1);
      expect(reopenPreviousWeek()).toBe(true);
      expect(appState.weekTracker).toEqual(expect.objectContaining({
        weekNumber: 1, activeDayIndex: 6, trainingWeights: { '0:0': ['30', '32'] }, stepsByDay: { '1:6': '9000' },
      }));
      expect(appState.weekTracker).not.toHaveProperty('closedAt');
      expect(appState.weekHistory).toEqual([]);
      expect(reopenableWeek()).toBeNull();
    });

    it('notices what was recorded in the new week, whether the training was reset or carried over', () => {
      closeWeekWith(true);
      const previous = appState.weekHistory[0];
      expect(recordedSince(previous)).toBe(false);
      setSteps(0, '4500');
      expect(recordedSince(previous)).toBe(true);

      appState.weekHistory = [];
      appState.weekTracker = { startedAt: '2026-09-01T12:00:00.000Z', activeDayIndex: 0, weekNumber: 1, trainingWeights: {}, trainingRepetitions: {} };
      closeWeekWith(false);
      const carried = appState.weekHistory[0];
      expect(recordedSince(carried)).toBe(false);
      setProgressValue('0:0', 'weight', 0, '35');
      expect(recordedSince(carried)).toBe(true);
    });

    it('keeps a week with records as undone instead of dropping it', () => {
      closeWeekWith(true);
      setSteps(0, '4500');
      reopenPreviousWeek(new Date('2026-09-08T10:00:00.000Z'));
      expect(appState.weekTracker.weekNumber).toBe(1);
      expect(appState.weekHistory).toEqual([expect.objectContaining({ weekNumber: 2, undone: true, stepsByDay: expect.objectContaining({ '2:0': '4500' }) })]);
      expect(reopenableWeek()).toBeNull();
    });
  });
});
