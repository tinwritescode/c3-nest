import type { Budgets } from '@c3/web-util/bundle-budget';

/**
 * What a first visit to a route may download: scripts and styles after gzip, in kB of 1000 bytes.
 * `bunx nx run web:budget:check` prints what each route downloads now.
 */
export default {
  // Every route, a new one too. The largest was 174 kB on 2026-12-21; the rest is room for the
  // app's own code, and too little for a package like Lodash.
  base: 190,

  // Dependencies that are planned, so this file need not change when they arrive. A route may be
  // larger by what the package weighs, up to this. Measured on 2026-12-21, plus about 15%.
  packages: {
    '@clerk': 30,
    // Errors and page load traces, without Session Replay.
    '@sentry': 60,
    '@openfeature': 10,
    '@tanstack/form-core': 13,
    // A dialog and a menu, and what positions them.
    '@radix-ui': 30,
    '@floating-ui': 8,
    sonner: 11,
  },

  // A route that needs more than `base`, by route id: '/notes/$noteId': 230. Say why.
  routes: {
    // Composes the infinite NoteList (search/sort) and CreateNoteForm (@tanstack/react-form plus
    // its helper packages @tanstack/pacer-lite and @tanstack/devtools-event-client outside
    // @tanstack/form-core).
    '/notes/': 200,
    // Bundles the CSV/JSON import parser on top of the shared entry (including offline shell
    // registration and IndexedDB persistence hooks).
    '/notes/import': 195,
  },
} satisfies Budgets;
