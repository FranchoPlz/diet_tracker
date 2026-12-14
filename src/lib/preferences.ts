import { appState } from './state.svelte';
import { followCalendar } from './week-tracker';

export function initializePreferences(): void {
  appState.compactView = localStorage.getItem('compactView') === 'true';
  appState.askToModifyDiet = localStorage.getItem('askToModifyDiet') !== 'false';
  appState.autoDay = localStorage.getItem('autoDay') !== 'false';
  appState.alwaysShowExerciseIllustrations = localStorage.getItem('alwaysShowExerciseIllustrations') !== 'false';
  setDarkMode(localStorage.getItem('darkMode') !== 'false', false);
  // The installed app and a browser tab share the setting: a window still in automatic mode
  // would read the manual week start as an old week and offer to close it.
  window.addEventListener('storage', (event) => {
    if (event.key === 'autoDay') appState.autoDay = event.newValue !== 'false';
  });
}

export function setCompactView(enabled: boolean): void {
  appState.compactView = enabled;
  localStorage.setItem('compactView', String(enabled));
}

export function setAskToModifyDiet(enabled: boolean): void {
  appState.askToModifyDiet = enabled;
  localStorage.setItem('askToModifyDiet', String(enabled));
}

export function setAutoDay(enabled: boolean): void {
  appState.autoDay = enabled;
  localStorage.setItem('autoDay', String(enabled));
  if (enabled && appState.parsedData) followCalendar();
}

export function setAlwaysShowExerciseIllustrations(enabled: boolean): void {
  appState.alwaysShowExerciseIllustrations = enabled;
  localStorage.setItem('alwaysShowExerciseIllustrations', String(enabled));
}

export function setDarkMode(enabled: boolean, persist = true): void {
  appState.darkMode = enabled;
  document.documentElement.classList.toggle('dark', enabled);
  if (persist) localStorage.setItem('darkMode', String(enabled));
}
