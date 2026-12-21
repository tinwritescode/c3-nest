import { localizeHref } from '@c3/web-i18n';
import { ClerkProvider, Show, SignIn, UserButton } from '@clerk/tanstack-react-start';
import { useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { publicEnv } from '../../env/public-env';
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
      {children}
    </ClerkProvider>
  );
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
