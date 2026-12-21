import { getLocale, m } from '@c3/web-i18n';
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import type { RouterContext } from '../app-router';
import { AuthControls } from '../auth/auth-controls';
import { AuthProvider } from '../auth/auth-provider';
import { RateLimitBanner } from '../errors/rate-limit-banner';
import { LanguageSwitcher } from '../i18n/language-switcher';
import { OfflineBanner } from '../offline/offline-banner';
import { pageHead } from '../seo/page-head';

import appCss from '../styles/app.css?url';

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => ({
    signedIn: await context.auth.isSignedIn(),
  }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#f59e0b' },
      ...pageHead({
        title: m.layout_title(),
        description: m.layout_description(),
      }).meta,
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'apple-touch-icon', href: '/icons/icon-192.png' },
    ],
  }),
  shellComponent: Document,
  component: Layout,
});

function Layout() {
  const { auth } = Route.useRouteContext();
  return (
    <AuthProvider auth={auth}>
      <OfflineBanner />
      <header className="flex items-center justify-end gap-2 px-6 py-3">
        <AuthControls />
        <LanguageSwitcher />
      </header>
      <RateLimitBanner />
      <Outlet />
    </AuthProvider>
  );
}

function Document({ children }: { readonly children: ReactNode }) {
  return (
    <html lang={getLocale()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
