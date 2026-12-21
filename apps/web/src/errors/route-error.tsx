import { type ApiFailure, apiFailure } from '@c3/web-data-access/errors';
import { m } from '@c3/web-i18n';
import { Button } from '@c3/web-ui/button';
import { ErrorPage } from '@c3/web-ui/error-page';
import { type ErrorComponentProps, useRouter, useRouterState } from '@tanstack/react-router';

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
  const { title, description } = messageFor(failure);

  return (
    <ErrorPage title={title} description={description} requestId={failure?.requestId}>
      <Button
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

function messageFor(failure: ApiFailure | undefined): Message {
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
    case 'unauthorized':
    case 'forbidden':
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
