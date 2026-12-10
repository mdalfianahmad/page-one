// Helpers for the story shape tests.
import { within } from '@testing-library/react';
import { outline } from '../outline/support';

export const strip = () => within(outline()).getByRole('region', { name: 'Story shape' });
/** The scene blocks in screen order. */
export const blocks = () => [...strip().querySelectorAll<HTMLElement>('.shape-scene')];
/** Beat groups in screen order. */
export const groups = () => [...strip().querySelectorAll<HTMLElement>('.shape-beat')];
