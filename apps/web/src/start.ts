import { createStart } from '@tanstack/react-start';

import { apiErrorAdapter } from './errors/api-error-adapter';

export const startInstance = createStart(() => ({
  serializationAdapters: [apiErrorAdapter],
}));
