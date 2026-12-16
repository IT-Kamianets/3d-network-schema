# Contributing

## Local setup

1. Fork and clone the repository.
2. `npm install` (Node.js 24).

## Scripts

- `npm test`: compiles every schema (Ajv 2020-12, strict) and validates every example.
- `npm run format`, `npm run format:check`: Prettier for scripts, JSON config and workflows. The `schema/` and
  `examples/` folders are never reformatted.
- `npm run changeset`: add a changeset interactively.

## From pull request to release

1. **Branch** from `master` (`fix/<topic>`, `feat/<topic>`). Never commit to `master`.
2. **Change and test.** Update an example when the schema changes (see `AI.md`).
3. **Add a changeset** (`.changeset/<topic>.md`): the bump and a summary for app developers. A pull request that
   releases nothing but touches shipped files gets `npx changeset --empty`.
4. **Open the pull request** and fill in the template. The title is a conventional commit.
5. **CI** checks the changeset and the format, runs the tests and a release dry run, and publishes a pkg.pr.new
   preview.
6. **Review and merge** (squash). The changesets wait on `master`.
7. **Release pull request.** The Release workflow opens or updates "chore(release): publish" with the version bump
   and `CHANGELOG.md`.
8. **Release.** Merging it publishes the package (npm trusted publishing, with provenance), tags it
   (`@wawjs/3d-network-schema@1.1.0`) and creates a GitHub release.

## Versions

The package version is the `schemaVersion` of the newest schema directory. An additive schema change is a
`minor` of both, a breaking change is a new `schema/v{n}/` directory and a `major`. Documentation fixes are
a `patch`. See `AI.md`.
