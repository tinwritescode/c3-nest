import { getLocale, m } from '@c3/web-i18n';
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import type { RouterContext } from '../app-router';
import { LanguageSwitcher } from '../i18n/language-switcher';
import { pageHead } from '../seo/page-head';

import appCss from '../styles/app.css?url';

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ...pageHead({
        title: m.layout_title(),
        description: m.layout_description(),
      }).meta,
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
