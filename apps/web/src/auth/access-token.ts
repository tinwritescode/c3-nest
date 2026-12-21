import { createIsomorphicFn } from '@tanstack/react-start';

import { devTokenInBrowser } from './dev-token/browser';
import { devTokenForRequest } from './dev-token/request.server';

/** The signed-in Owner's token for the API, on the server and in the browser. */
export const accessToken = createIsomorphicFn()
  .server((): Promise<string> => devTokenForRequest())
  .client((): Promise<string> => devTokenInBrowser());
