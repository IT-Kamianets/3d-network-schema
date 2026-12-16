## What changes for apps

<!--
Written for the developers of games and apps that use the schema: what they get, what they need to do.
The changeset repeats it in one or two sentences; that text goes into CHANGELOG.md and the GitHub release.
-->

## Migration

<!-- Steps apps must take, or "None". A breaking change adds a new schema/v{n}/ directory and updates BREAKING.md. -->

None.

## How it was tested

<!-- npm test, the examples that cover the change, the pkg.pr.new preview installed in a consumer. -->

## Checklist

- [ ] A changeset describes the change for apps (`.changeset/<topic>.md`), or this pull request releases nothing or only adds the package.
- [ ] `npm test` and `npm run format:check` pass.
- [ ] The package version still matches the newest `schemaVersion` (`AI.md`), and `README.md`, `AI.md` and `BREAKING.md` are updated where needed.
