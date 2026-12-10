// Notices (US-094): messages that never interrupt typing.
export interface NoticeAction {
  label: string;
  run(): void;
}

export interface NoticeInput {
  /** A notice raised with the key of a visible one replaces it. */
  key?: string;
  text: string;
  tone?: 'info' | 'error';
  action?: NoticeAction;
}

export interface Notice extends NoticeInput {
  id: string;
}

export interface NoticeStore {
  /** Shows a notice; returns its id. Never moves focus. */
  show(input: NoticeInput): string;
  dismiss(id: string): void;
  dismissKey(key: string): void;
  /** Oldest first. */
  list(): readonly Notice[];
  subscribe(listener: () => void): () => void;
}

export function createNoticeStore(): NoticeStore {
  let notices: readonly Notice[] = [];
  let counter = 0;
  const listeners = new Set<() => void>();
  const set = (next: readonly Notice[]) => {
    notices = next;
    listeners.forEach((l) => l());
  };
  return {
    show(input) {
      const existing = input.key !== undefined ? notices.find((n) => n.key === input.key) : undefined;
      if (existing) {
        set(notices.map((n) => (n === existing ? { ...input, id: existing.id } : n)));
        return existing.id;
      }
      counter += 1;
      const id = `n${counter}`;
      set([...notices, { ...input, id }]);
      return id;
    },
    dismiss(id) {
      if (notices.some((n) => n.id === id)) set(notices.filter((n) => n.id !== id));
    },
    dismissKey(key) {
      if (notices.some((n) => n.key === key)) set(notices.filter((n) => n.key !== key));
    },
    list: () => notices,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
