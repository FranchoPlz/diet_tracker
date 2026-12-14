import { dev } from '$app/environment';
import { base } from '$app/paths';
import { updated } from '$app/state';
import { flushWorkspaceAutosave, initializeWorkspace } from '$lib/workspace-controller';

void initializeWorkspace();

// A phone can keep the app open in the background for days, still running the code it opened
// with. When it comes back and a newer version is published, save and reload into it.
if (!dev) {
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !await updated.check().catch(() => false)) return;
    await flushWorkspaceAutosave();
    location.reload();
  });
}

if (!dev && 'serviceWorker' in navigator) {
  const register = () => {
    void navigator.serviceWorker.register(`${base}/service-worker.js`, { type: 'classic' });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
