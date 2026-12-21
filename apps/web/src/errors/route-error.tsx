import { type ApiFailure, apiFailure } from '@c3/web-data-access/errors';
import { m } from '@c3/web-i18n';
import { Button } from '@c3/web-ui/button';
import { ErrorPage } from '@c3/web-ui/error-page';
import { useQueryClient } from '@tanstack/react-query';
import {
  type ErrorComponentProps,
  Link,
  useRouteContext,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { useEffect } from 'react';

import { safeReturnPath } from '../auth/return-path';

import { Forbidden } from './forbidden';

interface Message {
  readonly title: string;
  readonly description: string;
}

/** Shown in place of a route whose loader or component threw. */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  // From the router, because it mounts this component anew while it loads.
  const isRetrying = useRouterState({ select: ({ isLoading }) => isLoading });
  const failure = apiFailure(error);

  if (failure?.kind === 'forbidden') {
    return <Forbidden requestId={failure.requestId} />;
  }

  if (failure?.kind === 'unauthorized') {
    return <UnauthorizedFallback />;
  }

  const { title, description } = messageFor(failure);

  return (
    <ErrorPage title={title} description={description} requestId={failure?.requestId}>
      <Button
        type="button"
        disabled={isRetrying}
        onClick={() => {
          void router.invalidate();
        }}
      >
        {isRetrying ? m.route_error_retrying() : m.route_error_retry()}
      </Button>
    </ErrorPage>
  );
}

function UnauthorizedFallback() {
  const { auth } = useRouteContext({ from: '__root__' });
  const router = useRouter();
  const queryClient = useQueryClient();
  const returnPath = useRouterState({
    select: ({ location }) => safeReturnPath(location.href),
  });

  useEffect(() => {
    auth.clearLocalSession();
    queryClient.clear();
    void router.navigate({
      to: '/sign-in',
      search: { redirect: returnPath },
      replace: true,
    });
  }, [auth, queryClient, returnPath, router]);

  return (
    <ErrorPage
      title={m.route_error_unauthorized_title()}
      description={m.route_error_unauthorized_description()}
    >
      <Button asChild>
        <Link to="/sign-in" search={{ redirect: returnPath }}>
          {m.route_error_sign_in()}
        </Link>
      </Button>
    </ErrorPage>
  );
}

function messageFor(
  failure: Exclude<ApiFailure, { readonly kind: 'forbidden' | 'unauthorized' }> | undefined,
): Message {
  switch (failure?.kind) {
    case 'server':
      return {
        title: m.route_error_server_title(),
        description: m.route_error_server_description(),
      };
    case 'network':
      return {
        title: m.route_error_network_title(),
        description: m.route_error_network_description(),
      };
    // Also what is no failure of the API at all.
    case undefined:
    case 'not-found':
    case 'conflict':
    case 'invalid':
    case 'precondition-required':
    case 'rate-limited':
    case 'rejected':
      return {
        title: m.route_error_unexpected_title(),
        description: m.route_error_unexpected_description(),
      };
    default: {
      const _exhaustive: never = failure;
      return _exhaustive;
    }
  }
}
