# AGENTS.md

Notas para agentes que trabajen en este repo. El README explica la app al usuario; esto explica cómo cambiarla sin romperla.

## Qué es

DG Nutrición: una PWA (SvelteKit 2 + Svelte 5 + Tailwind 4, `adapter-static`) que convierte un PDF de dieta en un plan semanal, una lista de la compra y un registro de entrenamiento. Todo ocurre en el dispositivo: el PDF se procesa en el navegador (`src/lib/pdf.ts`, `src/lib/diet-parser.ts`), los planes se guardan en IndexedDB (`src/lib/storage.ts`, base `diet-planner`) y las preferencias en `localStorage` (`src/lib/preferences.ts`). No hay servidor ni cuentas.

Ya no existe app de escritorio (Tauri/Python): no la reintroduzcas.

## Ramas y publicación

- `develop` es la rama de trabajo. Cada push a `develop` publica en GitHub Pages (`.github/workflows/pages.yml`: `npm ci`, `npm run check`, `npx vitest run`, build con `BASE_PATH=/diet_tracker`).
- `main` sigue a `develop`: tras publicar, se mergea `develop` en `main`. No se reescribe historial con `force push`.

## Comprobar un cambio

```bash
npm ci
npm run check            # svelte-check, debe dar 0 errores
npx vitest run           # tests (jsdom + fake-indexeddb)
TZ=UTC npx vitest run    # CI corre en UTC; la lógica de fechas debe pasar también en Europe/Madrid
npm run build && npx vite preview
```

Los tests de parsing usan los PDF de `samples/`. El formato esperado de los documentos de dieta está en `docs/diet-document-format.md`.

## Reglas del día activo y de la semana (`src/lib/week-tracker.ts`)

- Con día automático (`appState.autoDay`, activo por defecto), `syncActiveDay` mueve el día visible a hoy **solo la primera vez que ve una fecha nueva** (`weekTracker.autoDayDate`). Un día elegido a mano se mantiene el resto del día, también al bloquear la pantalla o reabrir la app. `syncActiveDay` se llama al volver a la app (`visibilitychange`, `focus`) y cada minuto (`src/routes/+page.svelte`), así que nunca debe sobrescribir sin más la elección del usuario.
- En automático, cerrar una semana avanza exactamente una semana de calendario (`startNextWeek`): si se cierra antes de que acabe (p. ej. el domingo con "Cerrar semana"), la nueva empieza el lunes siguiente y se ve en el día 1; si el calendario ya va por delante, la nueva es la actual. Si `startedAt` cayera dentro de la semana que se cierra, el lunes la app volvería a pedir cerrarla y la semana saltaría dos números.
- Una semana cerrada antes de tiempo empieza el lunes siguiente: hasta entonces se ve en el día 1 y no se puede volver a cerrar (`canCloseWeek`; "Reiniciar semana manualmente" avisa de que aún no ha empezado). Si se volviera a cerrar, la semana saltaría dos números.
- En automático, pasar del día 7 al 1 ("Cerrar semana" o el selector de días) solo cierra la semana el domingo de esa semana o si ya terminó (`closesAfterLastDay`); otro día solo cambia el día visible. En manual cierra siempre.
- Si al aceptar el cierre el calendario ya va por delante (la app estuvo días sin abrirse), la nueva semana es la actual, salvo en domingo: entonces empieza el lunes siguiente, para no cerrarla otra vez al día siguiente.
- `startedAt` se guarda a las 12:00 locales del día de inicio (`localNoon`), nunca a medianoche: una hora más al oeste (Canarias, Portugal, Reino Unido) la medianoche del lunes aún es domingo y la semana volvería a cerrarse.
- Activar el día automático (`setAutoDay(true)` → `followCalendar`) alinea la semana con el calendario desde hoy: el modo manual mueve `startedAt` con cada día elegido y, sin realinear, el calendario pediría cerrar la semana. Una semana que empieza el lunes siguiente conserva su inicio.
- Elegir un día (`setActiveDay`) solo cambia el día visible. `weekTracker.startedAt` solo se recalcula en modo manual; en automático sigue al calendario y decide cuándo cambia de semana.
- Cerrar el diálogo de fin de semana sin elegir ("Ahora no", tocar fuera, Escape) lo pospone; nunca empieza la semana siguiente. Si el calendario ya va por delante, un aviso explica que se sigue en la misma semana y que se volverá a preguntar al volver a la app, con "Cambiar ahora" para reabrir el diálogo. El diálogo recuerda la semana para la que se abrió (`closingWeek` en `src/routes/+page.svelte`): si esa semana cambia por debajo (otra ventana la cerró, se cargó una versión más nueva), desaparece, y "Empezar semana" solo cierra esa semana, una vez. Empezar semana sube `weekNumber`, y los pasos y el cardio se guardan por `semana:día` (`dayRecordKey`).
- Cada semana cerrada se guarda en `appState.weekHistory` (plan → `weekHistory`, las 12 más recientes primero). `reopenPreviousWeek` restaura la semana anterior tal como se cerró, de una en una; si la semana abandonada tiene registros (`recordedSince`) se pide confirmación y queda en el historial como `undone` (no se puede reabrir). Cualquier ruta que cree un plan o una semana desde cero debe vaciar también `weekHistory`.
- Los avisos se muestran con `showToast` (`src/lib/toast.ts`), que los oculta solo; no asignes `appState.toast` directamente.

## Varias ventanas

La app instalada y una pestaña del navegador comparten IndexedDB y `localStorage`. `persistCurrentPlan` no guarda si otra ventana guardó el plan después (`newerStoredPlan`): compara con el `updatedAt` de la versión que esta ventana cargó o guardó por última vez (`loadedVersion` en `src/lib/plan-controller.ts`), no con `appState.savedPlans`, que se refresca al abrir la biblioteca de planes. Si hay una versión más nueva, la carga y avisa. Al volver a la app (`focus`/`visibilitychange`) se recarga el plan si cambió fuera (`reloadIfChangedElsewhere`). No escribas planes en IndexedDB sin pasar por `persistCurrentPlan`. El ajuste de día automático se sincroniza entre ventanas con el evento `storage`.

## Actualizaciones

Un móvil puede tener la app abierta en segundo plano durante días con el código con el que se abrió. Al volver a la app, `src/hooks.client.ts` pregunta si hay una versión publicada más nueva (`updated.check()` de `$app/state`, que lee `_app/version.json` de la red) y, si la hay, guarda y recarga.
