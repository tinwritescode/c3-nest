import { createStart } from '@tanstack/react-start';

import { apiErrorAdapter } from './errors/api-error-adapter';
import { localeMiddleware } from './i18n/locale-middleware';

export const startInstance = createStart(() => ({
  requestMiddleware: [localeMiddleware],
  serializationAdapters: [apiErrorAdapter],
}));
