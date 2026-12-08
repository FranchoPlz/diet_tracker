import { appState } from './state.svelte';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows a short message; with an action (like "Deshacer") it stays long enough to tap it. */
export function showToast(message: string, action?: { label: string; run: () => void }): void {
  clearTimeout(timer);
  appState.toast = message;
  appState.toastAction = action ?? null;
  timer = setTimeout(hideToast, action ? 8000 : 3000);
}

export function hideToast(): void {
  clearTimeout(timer);
  appState.toast = null;
  appState.toastAction = null;
}
