import { createStart } from '@tanstack/react-start';

import { apiErrorAdapter } from './errors/api-error-adapter';
import { cspMiddleware } from './security/csp-middleware';

export const startInstance = createStart(() => ({
  serializationAdapters: [apiErrorAdapter],
  requestMiddleware: [cspMiddleware],
}));
