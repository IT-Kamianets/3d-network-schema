// `npm test`: compiles every schema with Ajv 2020-12 (strict, but strictRequired off: message.schema.json requires `seq` inside
// if/then branches, which is valid JSON Schema) and validates every file under examples/ against the
// top-level schemas of its schemaVersion. Also checks that the package version follows the newest schema.
//
// Generic: the schemas are `schema/v<n>/*.schema.json` and the examples are `examples/*.json`. A top-level schema is
// one that declares a `schemaVersion` property (a document type: session, message, ...); the others (common) are only
// referenced. There is no single root schema, and no $schema or file name map: an example must match exactly one
// top-level schema of its major version. Zero matches or several matches fail the test. Each example also gets a
// negative check: the same document with a schemaVersion no schema allows must be rejected.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = file =>
	JSON.parse(readFileSync(path.join(rootDir, file), 'utf8').replace(/^﻿/, ''));
const pkg = readJson('package.json');
const errors = [];

const versions = readdirSync(path.join(rootDir, 'schema'))
	.map(name => /^v(\d+)$/.exec(name))
	.filter(Boolean)
	.map(match => Number(match[1]))
	.sort((a, b) => a - b);

if (!versions.length) {
	console.error('No schema/v<n> directory found.');
	process.exit(1);
}

// One Ajv per schema directory: the $ids ("message.schema.json") repeat between major versions.
// major -> [{ id, validate, versions }] for the top-level schemas of that directory.
const documents = new Map();
const declared = schema => {
	const property = schema.properties?.schemaVersion;

	return property ? (property.enum ?? (property.const ? [property.const] : [])) : null;
};
const compareVersions = (a, b) => {
	const [x, y] = [a, b].map(v => v.split('.').map(Number));

	return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

for (const major of versions) {
	const dir = `schema/v${major}`;
	const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true });
	addFormats(ajv);

	for (const file of readdirSync(path.join(rootDir, dir)).filter(f =>
		f.endsWith('.schema.json'),
	)) {
		try {
			ajv.addSchema(readJson(`${dir}/${file}`));
		} catch (error) {
			errors.push(`${dir}/${file}: ${error.message}`);
		}
	}

	try {
		const top = [];

		for (const file of readdirSync(path.join(rootDir, dir)).filter(f =>
			f.endsWith('.schema.json'),
		)) {
			const versions = declared(readJson(`${dir}/${file}`));

			if (!versions) continue;

			if (!versions.length)
				throw new Error(`${file} has a schemaVersion without const or enum`);

			top.push({ id: file, validate: ajv.getSchema(file), versions });
		}

		if (!top.length)
			throw new Error('no top-level schema (with a schemaVersion property) found');

		documents.set(major, top);
		console.log(
			`schema/v${major}: all schemas compile (Ajv 2020-12, strict); top-level: ${top.map(t => t.id).join(', ')}.`,
		);
	} catch (error) {
		errors.push(`${dir}: ${error.message}`);
	}
}

// Package version = newest schema version (major and minor; the patch is free for documentation fixes).
// While a changeset is pending the release pull request has not bumped the version yet, so the check waits for it:
// that pull request runs this test again with the bumped package.json.
const pending = readdirSync(path.join(rootDir, '.changeset')).filter(
	f => f.endsWith('.md') && f !== 'README.md',
);
const newest = versions[versions.length - 1];
const documented = (documents.get(newest) ?? [])
	.flatMap(t => t.versions)
	.sort(compareVersions)
	.at(-1);
const minorOf = version => version.split('.').slice(0, 2).join('.');

if (!documented) {
	errors.push(`schema/v${newest} has no top-level schema with a schemaVersion.`);
} else if (pending.length) {
	console.log(
		`Version check skipped: ${pending.length} pending changeset(s) will bump ${pkg.version}.`,
	);
} else if (minorOf(pkg.version) !== minorOf(documented)) {
	errors.push(
		`package.json version ${pkg.version} does not match the newest schemaVersion ${documented} (see AI.md).`,
	);
}

// The candidate with the fewest errors, to make a failing example readable.
function closest(candidates, example) {
	let best = null;

	for (const t of candidates) {
		t.validate(example);

		const list = (t.validate.errors ?? []).map(e => `${e.instancePath || '/'} ${e.message}`);

		if (!best || list.length < best.list.length) best = { id: t.id, list };
	}

	return `${best.id}: ${best.list.slice(0, 3).join('; ')}`;
}

for (const file of readdirSync(path.join(rootDir, 'examples')).filter(f => f.endsWith('.json'))) {
	const example = readJson(`examples/${file}`);
	const major = Number(String(example.schemaVersion).split('.')[0]);
	const candidates = documents.get(major);

	if (!candidates) {
		errors.push(
			`examples/${file}: no schema/v${major} for schemaVersion ${example.schemaVersion}.`,
		);
		continue;
	}

	const matches = candidates.filter(t => t.validate(example));

	if (matches.length !== 1) {
		const detail = matches.length
			? `matches ${matches.length} schemas (${matches.map(t => t.id).join(', ')}), it must match exactly one`
			: `matches no top-level schema. Closest: ${closest(candidates, example)}`;

		errors.push(`examples/${file}: ${detail}.`);
		continue;
	}

	// Negative check: a schemaVersion nobody allows must be rejected, or the schema does not pin the version.
	const broken = { ...example, schemaVersion: `${major}.999.999` };

	if (matches[0].validate(broken)) {
		errors.push(
			`examples/${file}: ${matches[0].id} accepts the unknown schemaVersion ${major}.999.999.`,
		);
		continue;
	}

	console.log(
		`examples/${file}: valid against ${matches[0].id} (schemaVersion ${example.schemaVersion}).`,
	);
}

if (errors.length) {
	console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
	process.exit(1);
}

console.log('\nAll schemas compile and all examples are valid.');
