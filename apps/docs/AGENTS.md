# Docs site

The Starlight site. Two folders feed it: `src/content/docs/` and the repo's `docs/rules/`, which appears as the Rules section.

- Add a page under `src/content/docs/`, then add its slug to `sidebar` in `astro.config.mjs`. Rule files need neither step.
- State a convention once, in `docs/rules/`. A guide links to it, as in `/rules/api-migrations/#deprecate-before-drop`.
- Use the terms in `GLOSSARY.md`.
