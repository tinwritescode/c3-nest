import { clerkCspSources } from '../auth/clerk/csp-sources';
import type { PublicEnv } from '../env/schema';

/**
 * Directives a feature may add sources to. `script-src` is missing on purpose: a script runs because
 * it carries the page's nonce or was loaded by one that does, whatever its host.
 */
export type CspSources = Readonly<
  Partial<
    Record<
      | 'connect-src'
      | 'font-src'
      | 'form-action'
      | 'frame-src'
      | 'img-src'
      | 'media-src'
      | 'style-src'
      | 'worker-src',
      readonly string[]
    >
  >
>;

/**
 * Every other origin the app uses, one entry per feature, each read from the feature's own variable.
 * The app's own origin is always allowed, which covers its service worker and web manifest.
 */
export function cspSourcesOf(env: PublicEnv): readonly CspSources[] {
  return [apiSources(env), sentrySources(env), clerkCspSources(env)];
}

/** Requests, and the event stream: `connect-src` covers both. */
function apiSources({ PUBLIC_API_URL }: PublicEnv): CspSources {
  return { 'connect-src': [new URL(PUBLIC_API_URL).origin] };
}

/** Browser errors, traces and Web Vitals go to the Sentry DSN's origin. */
function sentrySources({ PUBLIC_SENTRY_DSN }: PublicEnv): CspSources {
  return PUBLIC_SENTRY_DSN === '' ? {} : { 'connect-src': [new URL(PUBLIC_SENTRY_DSN).origin] };
}
