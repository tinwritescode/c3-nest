import { type ApiFailure, apiFailure } from '@c3/web-data-access/errors';
import { useCountdownSeconds } from '@c3/web-data-access/query-client';
import { m } from '@c3/web-i18n';
import { Button } from '@c3/web-ui/button';
import { ErrorPage } from '@c3/web-ui/error-page';
import { type ErrorComponentProps, useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useSyncExternalStore } from 'react';

interface Message {
  readonly title: string;
  readonly description: string;
}

interface RateLimitState {
  readonly retryAt: number;
  retried: boolean;
}

const rateLimitByError = new WeakMap<object, RateLimitState>();
const noopSubscribe = () => () => undefined;

function rateLimitStateFor(error: unknown, retryAfterMs: number): RateLimitState | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const existing = rateLimitByError.get(error);
  if (existing !== undefined) {
    return existing;
  }
  const created: RateLimitState = { retryAt: Date.now() + retryAfterMs, retried: false };
  rateLimitByError.set(error, created);
  return created;
}

/** Shown in place of a route whose loader or component threw. */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  // From the router, because it mounts this component anew while it loads.
  const isRetrying = useRouterState({ select: ({ isLoading }) => isLoading });
  const failure = apiFailure(error);
  const rateLimitedMs = failure?.kind === 'rate-limited' ? failure.retryAfterMs : null;

  const retryAt = useSyncExternalStore(
    noopSubscribe,
    () =>
      rateLimitedMs === null ? null : (rateLimitStateFor(error, rateLimitedMs)?.retryAt ?? null),
    () => null,
  );
  const liveSeconds = useCountdownSeconds(retryAt);
  const seconds =
    rateLimitedMs === null
      ? 0
      : retryAt === null
        ? Math.max(0, Math.ceil(rateLimitedMs / 1000))
        : liveSeconds;

  useEffect(() => {
    if (rateLimitedMs === null || retryAt === null || isRetrying || liveSeconds > 0) {
      return;
    }
    const state = rateLimitStateFor(error, rateLimitedMs);
    if (state !== null && !state.retried) {
      state.retried = true;
      void router.invalidate();
    }
  }, [error, isRetrying, liveSeconds, rateLimitedMs, retryAt, router]);

  const { title, description } = messageFor(failure, seconds, isRetrying);
  const isCountingDown = rateLimitedMs !== null && seconds > 0;

  return (
    <ErrorPage title={title} description={description} requestId={failure?.requestId}>
      <Button
        type="button"
        disabled={isRetrying || isCountingDown}
        onClick={() => {
          void router.invalidate();
        }}
      >
        {buttonLabel(isRetrying, isCountingDown, seconds)}
      </Button>
    </ErrorPage>
  );
}

function buttonLabel(isRetrying: boolean, isCountingDown: boolean, seconds: number): string {
  if (isRetrying) {
    return m.route_error_retrying();
  }
  if (isCountingDown) {
    return m.route_error_retry_in({ seconds });
  }
  return m.route_error_retry();
}

function messageFor(
  failure: ApiFailure | undefined,
  seconds: number,
  isRetrying: boolean,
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
    case 'rate-limited':
      return {
        title: m.route_error_rate_limited_title(),
        description:
          isRetrying || seconds <= 0
            ? m.route_error_rate_limited_retrying()
            : m.route_error_rate_limited_description({ seconds }),
      };
    // Also what is no failure of the API at all.
    case undefined:
    case 'unauthorized':
    case 'forbidden':
    case 'not-found':
    case 'conflict':
    case 'invalid':
    case 'precondition-required':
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
