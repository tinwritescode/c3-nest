import { localizeHref } from '@c3/web-i18n';
import { ClerkProvider, Show, SignIn, useAuth, UserButton } from '@clerk/tanstack-react-start';
import { useQueryClient } from '@tanstack/react-query';
import { useRouteContext, useRouter } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef } from 'react';

import { publicEnv } from '../../env/public-env';
import { isSignInPathname } from '../return-path';
import type { ClerkSignInProps } from '../session-types';

/** Mounts Clerk's provider with the request's CSP nonce and localized URLs. */
export function ClerkAppProvider({ children }: { readonly children: ReactNode }) {
  const router = useRouter();
  const { PUBLIC_CLERK_PUBLISHABLE_KEY } = publicEnv();
  const nonce = router.options.ssr?.nonce;
  return (
    <ClerkProvider
      publishableKey={PUBLIC_CLERK_PUBLISHABLE_KEY}
      {...(nonce === undefined ? {} : { nonce })}
      signInUrl={localizeHref('/sign-in')}
      signInFallbackRedirectUrl={localizeHref('/notes')}
    >
      <ClerkAuthSyncBridge />
      {children}
    </ClerkProvider>
  );
}

/** Propagates Clerk sign-in/sign-out/account-switch transitions across tabs and clears cached Notes. */
function ClerkAuthSyncBridge() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { authSync } = useRouteContext({ from: '__root__' });
  const router = useRouter();
  const queryClient = useQueryClient();
  const previousRef = useRef<{ isSignedIn: boolean; userId: string | null } | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }
    const current = { isSignedIn, userId: userId ?? null };
    const previous = previousRef.current;
    previousRef.current = current;
    if (previous === undefined) {
      return;
    }
    if (previous.isSignedIn && !current.isSignedIn) {
      authSync.notifySignedOut();
      void (async () => {
        await queryClient.cancelQueries();
        try {
          const { pathname } = router.state.location;
          if (!isSignInPathname(pathname)) {
            await router.navigate({ to: '/sign-in', replace: true });
          }
        } finally {
          queryClient.clear();
        }
      })().catch(() => {});
    } else if (
      (!previous.isSignedIn && current.isSignedIn) ||
      (current.isSignedIn && previous.userId !== current.userId)
    ) {
      queryClient.clear();
      authSync.notifySignedIn();
      void router.invalidate().catch(() => {});
    }
  }, [authSync, isLoaded, isSignedIn, queryClient, router, userId]);

  return null;
}

/** Clerk's hosted SignIn component configured for path routing and localized return URLs. */
export function ClerkSignInWidget({ path, redirectUrl }: ClerkSignInProps) {
  return (
    <SignIn
      routing="path"
      path={path}
      forceRedirectUrl={redirectUrl}
      fallbackRedirectUrl={redirectUrl}
    />
  );
}

/** Clerk's signed-in Owner menu for the header. */
export function ClerkUserControl() {
  return (
    <Show when="signed-in">
      <UserButton />
    </Show>
  );
}
