# Server-page localization

`createLocale()` owns one page's language, date formatter and switcher. Arabic is the default; only the `masarat-language` preference is stored. Each page calls `tr()` on developer-owned literals before interpolating escaped user data. Do not translate rendered HTML or user content. HTML fragments are split into static tags and visible copy; tag attributes and submitted enum values are preserved. Static HTML uses `data-i18n` only on leaf elements containing interface copy.

Add reviewed Arabic-to-English entries to `dist/server-translations.mjs`. Keep explicit option values; never derive business values from translated labels. Re-evaluate label/error factories on render. The switcher rerenders locally and restores form values in memory; file inputs retain their original nodes. Pages must provide a busy guard, and completed recovery forms must remain completed.

Run `node --test tests/server-locale.test.mjs`. The tests cover all six pages, all catalog field labels/options, Oman timezone, unchanged user text and payload enums, unsent drafts/files, recovery tokens, consumed links, admin advertisements and unavailable browser storage. `qa/browser32.cjs` checks actual Chromium rendering and reset interactions at mobile width.

Still outside this increment: original local app, operational panels, server-generated detailed validation copy and email templates. Do not mark PRD N07 complete on the strength of this page subset.
