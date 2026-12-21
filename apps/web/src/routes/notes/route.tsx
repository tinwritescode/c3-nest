import { createFileRoute, Outlet } from '@tanstack/react-router';

import { requireSignedIn } from '../../auth/route-guard';

export const Route = createFileRoute('/notes')({
  beforeLoad: ({ context, location }) => requireSignedIn({ context, location }),
  component: Outlet,
});
