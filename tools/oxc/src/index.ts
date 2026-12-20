import { definePlugin } from '@oxlint/plugins';

import { requireDisableReason } from './rules/require-disable-reason.ts';

/** Local oxlint rules, configured as `c3/<rule>` in .oxlintrc.jsonc. See tools/oxc/README.md. */
export default definePlugin({
  meta: { name: 'c3' },
  rules: {
    'require-disable-reason': requireDisableReason,
  },
});
