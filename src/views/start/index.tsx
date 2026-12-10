// The start screen, and the host of the open script: first in view order, so it is what launch shows.
import { useSyncExternalStore } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { filesFor } from '../../features/files/controller';
import { StartScreen } from './StartScreen';
import './start.css';

function StartView({ ctx }: { ctx: AppContext }) {
  const files = filesFor(ctx);
  useSyncExternalStore(files.subscribe, files.state);
  return <StartScreen ctx={ctx} />;
}

const view: ViewDef = { id: 'start', label: 'Start', order: 0, inSwitcher: false, Component: StartView };
export default view;
