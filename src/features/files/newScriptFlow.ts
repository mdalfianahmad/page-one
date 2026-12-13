// The New script flow once the beat source is chosen (US-010): the system dialog for the name and folder,
// then the new script opens in the Script view (US-010-AC4). The New script form and the assistant's
// `new_script` tool (US-111) both start it here.
import { showView } from '../../app/showView';
import type { AppContext } from '../../app/types';
import { filesFor } from './controller';

/**
 * True when a script was created and opened; false when the writer cancelled or creating failed.
 * `settled` runs once the dialog is answered, before the Script view is shown (the form closes its panel).
 */
export async function startNewScript(ctx: AppContext, templateId: string, settled?: () => void): Promise<boolean> {
  const files = filesFor(ctx);
  const before = files.state().path;
  await files.newScript(templateId);
  settled?.();
  const created = files.state().path !== before;
  if (created) showView('script');
  return created;
}
