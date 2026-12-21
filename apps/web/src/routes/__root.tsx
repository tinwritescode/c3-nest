import { getLocale, m } from '@c3/web-i18n';
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import type { RouterContext } from '../app-router';
import { RateLimitBanner } from '../errors/rate-limit-banner';
import { LanguageSwitcher } from '../i18n/language-switcher';

import appCss from '../styles/app.css?url';

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.layout_title() },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
    ],
  }),
  shellComponent: Document,
  component: Layout,
});

function Layout() {
  return (
    <>
      <header className="flex justify-end px-6 py-3">
        <LanguageSwitcher />
      </header>
      <RateLimitBanner />
      <Outlet />
    </>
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
