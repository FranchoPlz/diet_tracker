import { appState } from './state.svelte';
import { scheduleWorkspaceAutosave } from './workspace-controller';
import type { CardioEntry, ClosedWeek, WeekTracker } from './types';
import { cloneData } from './utils';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_HISTORY_LIMIT = 12;

function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function localCalendarDay(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

function weekStartDay(date: Date): number {
  return localCalendarDay(date) - weekdayIndex(date);
}

// Week starts are stored at local noon: midnight is still the day before an hour further west
// (Canarias, Portugal, UK), which would put the week in the previous calendar week.
function localNoon(calendarDay: number): Date {
  const utc = new Date(calendarDay * DAY_MS);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), 12);
}

function trackedWeekStart(): number | null {
  const startedAt = new Date(appState.weekTracker.startedAt);
  return Number.isFinite(startedAt.getTime()) ? weekStartDay(startedAt) : null;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Automatic tracking moves to today only the first time it sees a new date, so a day the
// user picked stays put until tomorrow, through screen locks and app restarts.
// A week closed early starts next Monday and shows its first day until then.
export function syncActiveDay(now = new Date()): boolean {
  if (!appState.autoDay) return false;
  const tracked = trackedWeekStart();
  if (tracked === null) return false;
  const current = weekStartDay(now);
  const today = localDateKey(now);
  if (appState.weekTracker.autoDayDate !== today) {
    appState.weekTracker.autoDayDate = today;
    appState.weekTracker.activeDayIndex = tracked > current ? 0 : weekdayIndex(now);
    scheduleWorkspaceAutosave();
  }
  return current > tracked;
}

/** With automatic tracking, whether the calendar is already past the active week. */
export function weekIsOver(now = new Date()): boolean {
  const tracked = trackedWeekStart();
  return appState.autoDay && tracked !== null && weekStartDay(now) > tracked;
}

/** With automatic tracking, a week closed early cannot be closed again before it starts. */
export function canCloseWeek(now = new Date()): boolean {
  const tracked = trackedWeekStart();
  return !appState.autoDay || tracked === null || tracked <= weekStartDay(now);
}

/**
 * Whether moving on from day 7 closes the week. With automatic tracking only on the week's own
 * Sunday (or once it is over): any other day it is just browsing the days.
 */
export function closesAfterLastDay(now = new Date()): boolean {
  if (!appState.autoDay) return true;
  const tracked = trackedWeekStart();
  const current = weekStartDay(now);
  return tracked !== null && (tracked < current || (tracked === current && weekdayIndex(now) === 6));
}

const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/**
 * Switching to automatic tracking follows the calendar from today. Manual tracking moves the
 * week start with every chosen day, so keeping it could make the calendar close the week at once.
 * A week closed early keeps its start next Monday: moving it to today would close it again then.
 */
export function followCalendar(now = new Date()): void {
  const tracked = trackedWeekStart();
  const startsLater = tracked !== null && tracked > weekStartDay(now);
  if (!startsLater) appState.weekTracker.startedAt = localNoon(localCalendarDay(now)).toISOString();
  appState.weekTracker.activeDayIndex = startsLater ? 0 : weekdayIndex(now);
  appState.weekTracker.autoDayDate = localDateKey(now);
  scheduleWorkspaceAutosave(0);
}

/** Whether the visible day is today. In manual tracking the chosen day stands for today. */
export function isViewingToday(now = new Date()): boolean {
  if (!appState.autoDay) return true;
  const startedAt = new Date(appState.weekTracker.startedAt);
  return appState.weekTracker.activeDayIndex === weekdayIndex(now)
    && Number.isFinite(startedAt.getTime()) && weekStartDay(startedAt) === weekStartDay(now);
}

/** "el jueves" with automatic tracking, "el día 4" in manual tracking. */
export function viewedDayName(): string {
  const index = appState.weekTracker.activeDayIndex;
  return appState.autoDay ? `el ${WEEKDAY_NAMES[index]}` : `el día ${index + 1}`;
}

export function setActiveDay(dayIndex: number, now = new Date()): void {
  const nextDay = Math.max(0, Math.min(6, dayIndex));
  appState.weekTracker.activeDayIndex = nextDay;
  // Manual tracking counts the week from the chosen day; automatic tracking follows the calendar.
  if (!appState.autoDay) appState.weekTracker.startedAt = new Date(now.getTime() - nextDay * DAY_MS).toISOString();
  scheduleWorkspaceAutosave(0);
}

// With automatic tracking a closed week moves exactly one calendar week forward: closing on
// Sunday starts the next Monday, so the calendar does not close the new week again a day later.
// When the calendar is already further ahead, the new week is the current one, unless today is
// Sunday: that week ends today, so the new one starts on Monday.
function nextWeekStart(now: Date): { startedAt: Date; activeDayIndex: number } {
  if (!appState.autoDay) return { startedAt: now, activeDayIndex: 0 };
  const current = weekStartDay(now);
  const following = (trackedWeekStart() ?? current - 7) + 7;
  if (following > current) return { startedAt: localNoon(following), activeDayIndex: 0 };
  if (weekdayIndex(now) === 6) return { startedAt: localNoon(current + 7), activeDayIndex: 0 };
  return { startedAt: localNoon(localCalendarDay(now)), activeDayIndex: weekdayIndex(now) };
}

export function startNextWeek(resetTraining = true, now = new Date()): void {
  const closed: ClosedWeek = { ...cloneData(appState.weekTracker), closedAt: now.toISOString() };
  const next = nextWeekStart(now);
  appState.weekHistory = [closed, ...appState.weekHistory].slice(0, WEEK_HISTORY_LIMIT);
  appState.weekTracker = {
    startedAt: next.startedAt.toISOString(),
    activeDayIndex: next.activeDayIndex,
    autoDayDate: localDateKey(now),
    weekNumber: appState.weekTracker.weekNumber + 1,
    trainingWeights: resetTraining ? {} : appState.weekTracker.trainingWeights,
    trainingRepetitions: resetTraining ? {} : appState.weekTracker.trainingRepetitions,
    exerciseNotes: resetTraining ? {} : appState.weekTracker.exerciseNotes,
    cardioByDay: resetTraining ? {} : appState.weekTracker.cardioByDay,
    stepsByDay: resetTraining ? {} : appState.weekTracker.stepsByDay,
  };
  scheduleWorkspaceAutosave(0);
}

/** The week before the active one, if it was closed and can be reopened. */
export function reopenableWeek(): ClosedWeek | null {
  const previous = appState.weekHistory.find(week => !week.undone);
  return previous && previous.weekNumber === appState.weekTracker.weekNumber - 1 ? previous : null;
}

function filled(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.some(filled);
  return value !== null && typeof value === 'object' && Object.values(value).some(filled);
}

/** Whether anything was recorded in the active week since it started from `previous`. */
export function recordedSince(previous: WeekTracker, current = appState.weekTracker): boolean {
  const thisWeek = (records: Record<string, unknown> = {}) =>
    Object.entries(records).some(([key, value]) => key.startsWith(`${current.weekNumber}:`) && filled(value));
  const training = (tracker: WeekTracker) =>
    JSON.stringify([tracker.trainingWeights, tracker.trainingRepetitions ?? {}, tracker.exerciseNotes ?? {}]);
  const trainingChanged = filled([current.trainingWeights, current.trainingRepetitions, current.exerciseNotes])
    && training(current) !== training(previous);
  return thisWeek(current.stepsByDay) || thisWeek(current.cardioByDay) || trainingChanged;
}

/**
 * Reopens the most recently closed week exactly as it was closed. The active week is dropped,
 * or kept in the history as undone when something was already recorded in it.
 */
export function reopenPreviousWeek(now = new Date()): boolean {
  const previous = reopenableWeek();
  if (!previous) return false;
  const active = appState.weekTracker;
  const { closedAt: _closedAt, ...tracker } = cloneData(previous);
  const history = appState.weekHistory.filter(week => week !== previous);
  if (recordedSince(previous, active)) history.unshift({ ...cloneData(active), closedAt: now.toISOString(), undone: true });
  appState.weekTracker = tracker;
  appState.weekHistory = history.slice(0, WEEK_HISTORY_LIMIT);
  scheduleWorkspaceAutosave(0);
  return true;
}

export function seriesCount(value: string): number {
  const match = value.match(/\d+/);
  return Math.max(1, Math.min(20, Number(match?.[0]) || 1));
}

export function repetitionTargets(value: string, count: number): string[] {
  const ordinal = [...value.matchAll(/\d+[ºª]\s*[-:]?\s*(\d+(?:\s*[-–]\s*\d+)?)/gi)].map(match => match[1].replace(/\s+/g, ''));
  if (ordinal.length) return Array.from({ length: count }, (_, index) => ordinal[index] ?? ordinal.at(-1) ?? '—');

  const lines = value.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const sequences = lines.map(line => line.match(/\d+/g) ?? []);
  if (count > 1 && sequences.some(sequence => sequence.length >= count)) {
    return Array.from({ length: count }, (_, index) => sequences.map(sequence => sequence[index]).filter(Boolean).join(' / ') || '—');
  }
  const fallback = value.trim() || '—';
  return Array.from({ length: count }, () => fallback);
}

// Weight in kg up to 999 with two decimals; repetitions are whole numbers up to 999.
const PROGRESS_VALUE = { weight: /^\d{1,3}(?:[.,]\d{1,2})?$/, repetitions: /^\d{1,3}$/ };

/** Stores a weight or repetition count; returns false, storing nothing, for an invalid value. */
export function setProgressValue(key: string, field: 'weight' | 'repetitions', seriesIndex: number, value: string): boolean {
  value = value.trim();
  if (value !== '' && !PROGRESS_VALUE[field].test(value)) return false;
  const store = field === 'weight'
    ? appState.weekTracker.trainingWeights
    : (appState.weekTracker.trainingRepetitions ??= {});
  const values = [...(store[key] ?? [])];
  values[seriesIndex] = value;
  store[key] = values;
  scheduleWorkspaceAutosave();
  return true;
}

export function setExerciseNotes(key: string, value: string): void {
  appState.weekTracker.exerciseNotes ??= {};
  appState.weekTracker.exerciseNotes[key] = value;
  scheduleWorkspaceAutosave();
}

export function dayRecordKey(dayIndex: number): string {
  return `${appState.weekTracker.weekNumber}:${dayIndex}`;
}

export function setSteps(dayIndex: number, value: string): void {
  appState.weekTracker.stepsByDay ??= {};
  appState.weekTracker.stepsByDay[dayRecordKey(dayIndex)] = value.replace(/\D/g, '');
  scheduleWorkspaceAutosave();
}

export function setCardio(dayIndex: number, value: CardioEntry): void {
  appState.weekTracker.cardioByDay ??= {};
  appState.weekTracker.cardioByDay[dayRecordKey(dayIndex)] = { ...value };
  scheduleWorkspaceAutosave();
}
