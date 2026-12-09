import type { CheckDef } from '../../app/types';

/** Built-in check that fails only with `--self-test-fail`, to prove the self-test can fail. */
const forceFail: CheckDef = {
  name: 'force-fail',
  run(ctx) {
    if (ctx.forceFail) throw new Error('Failing on purpose (--self-test-fail)');
    return 'passes unless --self-test-fail is given';
  },
};

export default forceFail;
