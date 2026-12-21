import { definePlugin } from '@oxlint/plugins';

import { noEnvOutsideModule } from './rules/no-env-outside-module.ts';
import { noHandWrittenContract } from './rules/no-hand-written-contract.ts';
import { requireDisableReason } from './rules/require-disable-reason.ts';
import { routeFilesCompose } from './rules/route-files-compose.ts';
import { sliceLayers } from './rules/slice-layers.ts';

/** Local oxlint rules, configured as `c3/<rule>` in .oxlintrc.jsonc. See tools/oxc/README.md. */
export default definePlugin({
  meta: { name: 'c3' },
  rules: {
    'no-env-outside-module': noEnvOutsideModule,
    'no-hand-written-contract': noHandWrittenContract,
    'require-disable-reason': requireDisableReason,
    'route-files-compose': routeFilesCompose,
    'slice-layers': sliceLayers,
  },
});
