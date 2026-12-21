import { m } from '@c3/web-i18n';
import { Button } from '@c3/web-ui/button';
import { useQueryClient } from '@tanstack/react-query';
import { useRouteContext, useRouter } from '@tanstack/react-router';
import { useState } from 'react';

/** Header account control: Clerk's `<UserButton />` in Clerk mode, or a Sign out button in dev mode. */
export function AuthControls() {
  const { auth, signedIn } = useRouteContext({ from: '__root__' });
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (auth.getMode() === 'clerk') {
    const ClerkUserControl = auth.ClerkUserControl;
    return ClerkUserControl === undefined ? null : <ClerkUserControl />;
  }

  if (!signedIn) {
    return null;
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await auth.signOut();
      queryClient.clear();
      await router.navigate({ to: '/sign-in', replace: true });
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={isSigningOut}
      onClick={() => {
        void handleSignOut();
      }}
    >
      {isSigningOut ? m.auth_controls_signing_out() : m.auth_controls_sign_out()}
    </Button>
  );
}
