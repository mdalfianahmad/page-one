// Opening the panel (CONTRACTS.md 11.8): the View menu command and the notice's Review action call
// `openAssistantPanel()`; the panel mounted in App listens. Only this writer action moves focus to it.
const listeners = new Set<() => void>();

export function openAssistantPanel(): void {
  listeners.forEach((l) => l());
}

export function onOpenAssistantPanel(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
