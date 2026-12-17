# @wawjs/3d-network-schema: guide for coding agents

The engine-independent multiplayer data contract of the IT Kamianets 3D Engine (3D ITKP), as JSON Schema 2020-12:
who is in a session, what happened in it, and how it ended. The Unity package `3d-unity-network`, dedicated
servers in any language, web spectators and stats storage read the same files. It does not cover the per-tick
stream of positions and inputs. The package ships JSON only: no JavaScript, no types.

## What is in the package

| Path                                  | What it is                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| `schema/v1/session.schema.json`       | top-level document: a session (`sessionId`, `mode`, `state`, teams, players)          |
| `schema/v1/message.schema.json`       | top-level document: one message (envelope and a payload typed by `type`)             |
| `schema/v1/result.schema.json`        | the `Result` definition: how a session ended (reason, winners, scores)               |
| `schema/v1/replay.schema.json`        | top-level document: a finished session (the session, then every server message)      |
| `schema/v1/common.schema.json`        | shared primitives (`Id`, `Timestamp`, `GameName`, `Data`, `Metadata`)              |
| `examples/*.example.json`             | valid example documents (CI validates each one)                                      |
| `README.md`, `AI.md`, `BREAKING.md`   | docs                                                                                 |

There is no single root schema. Three schemas are top-level documents (each has a `schemaVersion` property);
`common.schema.json` and `result.schema.json` only hold definitions that the others reference. `npm test` validates every example against all top-level schemas and
requires exactly one match, so an example that fits no schema or two schemas fails.

Import a file by the export path: `@wawjs/3d-network-schema/v1/<name>.schema.json` (and
`@wawjs/3d-network-schema/examples/<name>.example.json`). The `$id` of each schema is its file name
(`message.schema.json`), and `$ref`s use file names too, so add all files of one `v<n>` folder to one Ajv instance
(`ajv/dist/2020.js` plus `ajv-formats`) and compile the schema of the document you validate. Never rewrite `$id`
or `$ref`.

## Validate

```text
npm install
npm test        compiles every schema (Ajv 2020-12, strict, `strictRequired` off), validates every file in examples/,
                checks that the package version matches the newest schemaVersion
```

## Change a schema

The schema files are the source of truth; the Unity C# models and the Three.js types follow them. Their paths on
GitHub are linked from the Unity side, so never move or rename a file.

- **Additive change** (a new optional field, a new enum value, a new type): edit the file in the current
  `schema/v{n}/`, add the new version to the `schemaVersion` of every top-level schema it touches (as an `enum` once more than one
  version is valid), update its description, add
  or extend an example, and raise the minor of `schemaVersion` and of the package together (1.0.0 to 1.1.0).
  Every older document must stay valid. Add a changeset with `minor`.
- **Breaking change** (a removed or renamed field, a narrower type): never edit `schema/v{n}/` in place. Copy it to
  `schema/v{n+1}/`, change the copy, start its `schemaVersion` at `{n+1}.0.0`, and release the package as the next
  major (`{n+1}.0.0`). Keep the old folder in the package. Describe the migration in `BREAKING.md`.
- **Rule:** the major and minor of the package version MUST equal the `schemaVersion` of the newest schema
  directory (the newest `schemaVersion` of its top-level schemas). `npm test` checks it, except while a
  changeset is pending: the release pull request bumps the package, so do not bump `package.json` by hand in a
  feature pull request. The patch is free for documentation and example fixes.
- Releases go through Changesets and a pull request (see `CONTRIBUTING.md`); agents never publish or tag. The
  version in `package.json` is set by hand for the first release only.
- Keep the schema files byte for byte as authored (`.prettierignore` covers `schema/` and `examples/`).
