// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NoticeRegion } from '../../src/ui/notices/NoticeRegion';
import { createNoticeStore } from '../../src/ui/notices/store';

afterEach(cleanup);

function setup() {
  const store = createNoticeStore();
  const view = render(
    <div>
      <textarea aria-label="editor" />
      <NoticeRegion store={store} />
    </div>,
  );
  return { store, view, region: () => screen.getByTestId('notice-region') };
}

describe('notices', () => {
  test('US-094-AC1: a notice appears in the fixed corner region, announced politely, without moving focus', () => {
    const { store, region } = setup();
    const editor = screen.getByLabelText('editor') as HTMLTextAreaElement;
    editor.focus();
    fireEvent.change(editor, { target: { value: 'FADE IN' } });
    act(() => void store.show({ text: 'Saved a recovery file' }));
    expect(region().getAttribute('aria-live')).toBe('polite');
    expect(region().getAttribute('role')).toBe('status');
    expect(region().className).toContain('notice-region');
    expect(region().textContent).toContain('Saved a recovery file');
    expect(document.activeElement).toBe(editor);
    // Nothing in the region can take focus by itself.
    expect(region().querySelector('[autofocus]')).toBeNull();
  });

  test('US-094-AC2: the close button dismisses a notice', () => {
    const { store, region } = setup();
    act(() => void store.show({ text: 'File not found' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notice: File not found' }));
    expect(region().textContent).not.toContain('File not found');
    expect(store.list()).toEqual([]);
  });

  test('US-094-AC2: a notice with the key of a visible one replaces it instead of stacking', () => {
    const { store, region } = setup();
    act(() => void store.show({ key: 'save', text: 'Could not save (1)' }));
    act(() => void store.show({ key: 'save', text: 'Could not save (2)' }));
    expect(store.list()).toHaveLength(1);
    expect(region().textContent).toContain('Could not save (2)');
    expect(region().textContent).not.toContain('Could not save (1)');
  });

  test('US-094-AC3: at most 3 notices are visible; the rest collapse into "+n more" which expands', () => {
    const { store, region } = setup();
    act(() => {
      for (let i = 1; i <= 5; i++) store.show({ text: `Notice ${i}` });
    });
    expect(region().querySelectorAll('.notice')).toHaveLength(3);
    const more = screen.getByRole('button', { name: '+2 more' });
    fireEvent.click(more);
    expect(region().querySelectorAll('.notice')).toHaveLength(5);
  });
});
