// Mod+N shows File > New script… from anywhere in the window (Cmd on macOS, Ctrl on Windows).
import type { StartupDef } from '../app/types';
import newScript from '../commands/new-script';

const newScriptKey: StartupDef = {
  name: 'new-script-key',
  start(ctx) {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'n') return;
      e.preventDefault();
      void newScript.run(ctx);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  },
};

export default newScriptKey;
