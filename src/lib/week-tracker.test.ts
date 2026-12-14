import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appState } from './state.svelte';
import { canCloseWeek, closesAfterLastDay, followCalendar, isViewingToday, recordedSince, reopenableWeek, reopenPreviousWeek, viewedDayName, repetitionTargets, seriesCount, setActiveDay, setProgressValue, setSteps, startNextWeek, syncActiveDay } from './week-tracker';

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
      startedAt: new Date(2026, 8, 8, 12).toISOString(), activeDayIndex: 1, autoDayDate: '2026-09-08', weekNumber: 2, trainingWeights: { '0:0': ['25'] }, trainingRepetitions: {},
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

  describe('closing a week moves one calendar week forward', () => {
    // Week 5 started on Monday 30 Nov 2026; times are local.
    const local = (value: string) => new Date(value);
    beforeEach(() => {
      appState.weekTracker = { startedAt: local('2026-11-30T09:00:00').toISOString(), activeDayIndex: 0, weekNumber: 5, trainingWeights: {} };
    });

    const followWeeks = () => {
      const asked: string[] = [];
      for (const morning of ['2026-12-07T08:00:00', '2026-12-08T08:00:00', '2026-12-14T08:00:00']) {
        if (syncActiveDay(local(morning))) {
          asked.push(morning.slice(0, 10));
          startNextWeek(true, local(morning));
        }
      }
      return asked;
    };

    it.each([
      ['on Sunday night with "Cerrar semana"', '2026-12-06T21:00:00'],
      ['on Saturday with "Reiniciar semana manualmente"', '2026-12-05T12:00:00'],
    ])('closed early %s, the next week starts on Monday and is not closed again', (_, closeAt) => {
      syncActiveDay(local(closeAt));
      startNextWeek(true, local(closeAt));
      expect(appState.weekTracker.weekNumber).toBe(6);
      expect(appState.weekTracker.activeDayIndex).toBe(0);
      expect(syncActiveDay(local(closeAt))).toBe(false);
      expect(followWeeks()).toEqual(['2026-12-14']);
      expect(appState.weekTracker.weekNumber).toBe(7);
    });

    it('closed when the calendar already moved on, the new week is the current one', () => {
      expect(syncActiveDay(local('2026-12-07T08:00:00'))).toBe(true);
      startNextWeek(true, local('2026-12-07T08:00:00'));
      expect(appState.weekTracker.weekNumber).toBe(6);
      expect(followWeeks()).toEqual(['2026-12-14']);
      expect(appState.weekTracker.weekNumber).toBe(7);
    });

    it('two early closes in a row move two weeks, never more', () => {
      startNextWeek(true, local('2026-12-06T21:00:00'));
      startNextWeek(true, local('2026-12-06T21:05:00'));
      expect(appState.weekTracker.weekNumber).toBe(7);
      expect(syncActiveDay(local('2026-12-07T08:00:00'))).toBe(false);
      expect(syncActiveDay(local('2026-12-14T08:00:00'))).toBe(false);
      expect(syncActiveDay(local('2026-12-21T08:00:00'))).toBe(true);
    });

    it('manual tracking is unchanged: the new week starts at day 1 now', () => {
      appState.autoDay = false;
      startNextWeek(true, local('2026-12-06T21:00:00'));
      expect(appState.weekTracker.startedAt).toBe(local('2026-12-06T21:00:00').toISOString());
      expect(appState.weekTracker.activeDayIndex).toBe(0);
    });
  });

  describe('switching from manual to automatic tracking', () => {
    it('follows the calendar from today instead of closing the week', () => {
      appState.autoDay = false;
      appState.weekTracker = { startedAt: new Date(2026, 10, 30, 9).toISOString(), activeDayIndex: 0, weekNumber: 3, trainingWeights: {} };
      setActiveDay(4, new Date(2026, 11, 8, 10)); // manual: Tuesday 8 Dec, picks day 5
      appState.autoDay = true;
      followCalendar(new Date(2026, 11, 8, 10, 1));
      expect(appState.weekTracker.activeDayIndex).toBe(1);
      expect(syncActiveDay(new Date(2026, 11, 8, 10, 5))).toBe(false);
      expect(appState.weekTracker.weekNumber).toBe(3);
    });
  });

  describe('naming the visible day', () => {
    beforeEach(() => {
      appState.autoDay = true;
      appState.weekTracker = { startedAt: new Date(2026, 11, 7, 9).toISOString(), activeDayIndex: 1, weekNumber: 3, trainingWeights: {} };
    });

    it('is today only on today\'s weekday of the current week', () => {
      const tuesday = new Date(2026, 11, 8, 10);
      expect(isViewingToday(tuesday)).toBe(true);
      appState.weekTracker.activeDayIndex = 3;
      expect(isViewingToday(tuesday)).toBe(false);
      expect(viewedDayName()).toBe('el jueves');
    });

    it('is not today when the week shown starts next Monday', () => {
      appState.weekTracker.startedAt = new Date(2026, 11, 14).toISOString();
      appState.weekTracker.activeDayIndex = 1;
      expect(isViewingToday(new Date(2026, 11, 8, 10))).toBe(false);
    });

    it('in manual tracking the chosen day is today', () => {
      appState.autoDay = false;
      appState.weekTracker.activeDayIndex = 5;
      expect(isViewingToday(new Date(2026, 11, 8, 10))).toBe(true);
      expect(viewedDayName()).toBe('el día 6');
    });
  });

  it('stores only real weights and repetition counts', () => {
    for (const weight of ['42.5', '42,5', '0', '999', '']) expect(setProgressValue('0:0', 'weight', 0, weight)).toBe(true);
    for (const weight of ['-10', '1e5', '1000', '12.345', 'abc']) expect(setProgressValue('0:0', 'weight', 0, weight)).toBe(false);
    expect(appState.weekTracker.trainingWeights['0:0']).toEqual(['']);
    for (const reps of ['8', '12', '']) expect(setProgressValue('0:0', 'repetitions', 1, reps)).toBe(true);
    for (const reps of ['8.5', '-3', '1e3', '1000']) expect(setProgressValue('0:0', 'repetitions', 1, reps)).toBe(false);
  });
  describe('a week is never closed twice', () => {
    // Week 5 started on Monday 30 Nov 2026; times are local.
    const local = (value: string) => new Date(value);
    beforeEach(() => {
      appState.weekTracker = { startedAt: local('2026-11-30T09:00:00').toISOString(), activeDayIndex: 0, weekNumber: 5, trainingWeights: {} };
    });
    afterEach(() => { vi.unstubAllEnvs(); });

    it('a week closed early shows day 1 until it starts and cannot be closed again before then', () => {
      startNextWeek(true, local('2026-12-05T20:00:00')); // Saturday: week 6 starts Monday 7th
      syncActiveDay(local('2026-12-06T10:00:00')); // Sunday
      expect(appState.weekTracker.activeDayIndex).toBe(0);
      expect(canCloseWeek(local('2026-12-06T10:00:00'))).toBe(false);
      expect(closesAfterLastDay(local('2026-12-06T10:00:00'))).toBe(false);
      expect(canCloseWeek(local('2026-12-07T08:00:00'))).toBe(true);
    });

    it('with automatic tracking, moving on from day 7 closes the week only on its Sunday or once it is over', () => {
      expect(closesAfterLastDay(local('2026-12-02T10:00:00'))).toBe(false); // Wednesday
      expect(closesAfterLastDay(local('2026-12-06T10:00:00'))).toBe(true); // Sunday
      expect(closesAfterLastDay(local('2026-12-09T10:00:00'))).toBe(true); // the calendar moved on
      appState.autoDay = false;
      expect(closesAfterLastDay(local('2026-12-02T10:00:00'))).toBe(true);
    });

    it.each(['Atlantic/Canary', 'Europe/Lisbon', 'Europe/London', 'America/New_York', 'Asia/Tokyo'])(
      'closed on Sunday in Madrid, the week is not closed again on Monday in %s', (zone) => {
        vi.stubEnv('TZ', 'Europe/Madrid');
        appState.weekTracker.startedAt = new Date(2026, 10, 30, 9).toISOString();
        startNextWeek(true, new Date(2026, 11, 6, 21));
        vi.stubEnv('TZ', zone);
        expect(syncActiveDay(new Date(2026, 11, 7, 8))).toBe(false);
        expect(syncActiveDay(new Date(2026, 11, 14, 8))).toBe(true);
      });

    it('turning automatic tracking off and on keeps a week that starts next Monday', () => {
      startNextWeek(true, local('2026-12-06T21:00:00'));
      const startedAt = appState.weekTracker.startedAt;
      followCalendar(local('2026-12-06T21:05:00'));
      expect(appState.weekTracker.startedAt).toBe(startedAt);
      expect(appState.weekTracker.activeDayIndex).toBe(0);
      expect(syncActiveDay(local('2026-12-07T08:00:00'))).toBe(false);
    });

    it('back after a gap on a Sunday, the new week starts on Monday instead of ending that day', () => {
      startNextWeek(true, local('2026-12-20T18:00:00')); // three weeks later, on a Sunday
      expect(appState.weekTracker.weekNumber).toBe(6);
      expect(appState.weekTracker.activeDayIndex).toBe(0);
      expect(syncActiveDay(local('2026-12-21T08:00:00'))).toBe(false);
      expect(syncActiveDay(local('2026-12-28T08:00:00'))).toBe(true);
    });

    it('back after a gap on a weekday, the new week is the current one', () => {
      startNextWeek(true, local('2026-12-16T18:00:00')); // Wednesday, two weeks later
      expect(appState.weekTracker.activeDayIndex).toBe(2);
      expect(syncActiveDay(local('2026-12-20T08:00:00'))).toBe(false);
      expect(syncActiveDay(local('2026-12-21T08:00:00'))).toBe(true);
    });
  });
});
