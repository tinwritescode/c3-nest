---
title: Web offline and installability
description: IndexedDB query cache persistence, static-assets-only service worker, and installable web manifest.
---

Offline reading splits responsibilities cleanly: TanStack Query persists API data in IndexedDB (`@c3/web-data-access/persister`), while the service worker (`apps/web/src/offline/`) caches only built static assets and a data-free offline app shell.

## service-worker-static-only

Cache only same-origin static assets (`/assets/*`, `/icons/*`, `/favicon.svg`, `/manifest.webmanifest`, and the data-free `/offline-shell.html`) in the service worker. Never cache API responses, server functions (`/_serverFn`), cross-origin requests, or SSR HTML containing Owner data.

**Reason:** Caching API data or SSR HTML in the service worker duplicates the query cache, serves stale or another Owner's Notes after sign-out, and replays expired CSP nonces.

**Enforcer:** `test:apps/web/src/offline/sw-policy.spec.ts#allows only same-origin static assets and rejects API, server functions, SSR pages, and cross-origin URLs`, `test:apps/web-e2e/src/offline/offline-read.spec.ts#service worker caches static assets only and never API data`

**Bad**

```js
self.addEventListener('fetch', (event) => {
  if (event.request.url.includes('/api/v1/notes')) {
    event.respondWith(caches.match(event.request).then((c) => c || fetch(event.request)));
  }
});
```

**Good**

```ts
if (!isCacheableStaticAsset(url, self.location.origin)) {
  return;
}
```

## persist-cache-in-indexeddb

Persist TanStack Query's cache to IndexedDB with `attachQueryCachePersistence` from `@c3/web-data-access/persister`, restoring on load without overwriting fresher SSR data and wiping the persisted store immediately whenever `queryClient.clear()` runs on sign-out or `401`.

**Reason:** Keeping offline Notes inside TanStack Query's persisted IndexedDB cache preserves one source of truth for freshness, invalidation, and sign-out cleanup on shared devices.

**Enforcer:** `test:libs/web-data-access/src/persister/persister.browser.spec.ts#persists queries to IndexedDB, restores on load, and clears storage when the cache is cleared`, `test:apps/web-e2e/src/offline/offline-read.spec.ts#an Owner can read previously seen Notes while offline`

**Bad**

```ts
const notes = await listNotes({ client });
localStorage.setItem('notes', JSON.stringify(notes));
```

**Good**

```ts
attachQueryCachePersistence({
  queryClient,
  persister: createIndexedDbPersister(),
});
```

## installable-manifest

Link `/manifest.webmanifest` from `apps/web/src/routes/__root.tsx` with `name`, `short_name`, `start_url`, `display: "standalone"`, `theme_color`, and raster `192x192` and `512x512` PNG icons (including a maskable icon).

**Reason:** Browsers require a valid linked web app manifest with 192px and 512px PNG icons and a registered service worker before offering home-screen installation.

**Enforcer:** `test:apps/web/src/offline/manifest.spec.ts#web manifest is valid and references existing installable icons`, `test:apps/web-e2e/src/offline/offline-read.spec.ts#the app serves a valid installable web manifest and registers the service worker`

**Bad**

```json
{
  "name": "C3 Notes",
  "icons": [{ "src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml" }]
}
```

**Good**

```json
{
  "name": "C3 Notes",
  "short_name": "C3 Notes",
  "start_url": "/notes",
  "display": "standalone",
  "theme_color": "#f59e0b",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    {
      "src": "/icons/icon-maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
}
```
