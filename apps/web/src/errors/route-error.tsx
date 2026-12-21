import { type ApiFailure, apiFailure } from '@c3/web-data-access/errors';
import { Button } from '@c3/web-ui/button';
import { ErrorPage } from '@c3/web-ui/error-page';
import { type ErrorComponentProps, useRouter, useRouterState } from '@tanstack/react-router';

interface Message {
  readonly title: string;
  readonly description: string;
}

const UNEXPECTED: Message = {
  title: 'Something went wrong',
  description: 'This page could not be shown. Trying again may help.',
};

/** Shown in place of a route whose loader or component threw. */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  // From the router, because it mounts this component anew while it loads.
  const isRetrying = useRouterState({ select: ({ isLoading }) => isLoading });
  const failure = apiFailure(error);
  const { title, description } = failure === undefined ? UNEXPECTED : messageFor(failure);

  return (
    <ErrorPage title={title} description={description} requestId={failure?.requestId}>
      <Button
        disabled={isRetrying}
        onClick={() => {
          void router.invalidate();
        }}
      >
        {isRetrying ? 'Trying again…' : 'Try again'}
      </Button>
    </ErrorPage>
  );
}

function messageFor(failure: ApiFailure): Message {
  switch (failure.kind) {
    case 'server':
      return {
        title: 'Something went wrong on our side',
        description: 'The server could not answer. Try again in a moment.',
      };
    case 'network':
      return {
        title: 'We could not reach the server',
        description: 'Check your connection, or try again in a moment.',
      };
    case 'unauthorized':
    case 'forbidden':
    case 'not-found':
    case 'conflict':
    case 'invalid':
    case 'precondition-required':
    case 'rate-limited':
    case 'rejected':
      return UNEXPECTED;
    default: {
      const _exhaustive: never = failure;
      return _exhaustive;
    }
  }
}
