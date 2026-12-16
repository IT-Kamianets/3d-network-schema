// Publishes the package when its version is not on npm yet. Run by .github/workflows/release.yml when the
// Changesets release pull request is merged; never by hand.
//
// `npm publish --provenance --access public` (trusted publishing: npm takes the identity from the workflow's OIDC
// token, no npm token is stored in the repository), then the tag `<name>@<version>` and a `git-tag` event in the
// file in CHANGESETS_OUTPUT, which changesets/action reads to push the tag and create a GitHub release.
//
// A version that is on npm but has no tag on origin (the first version is published by hand, or a rerun after
// tagging failed) gets its tag and GitHub release without being published again.
//
// `--dry-run` checks what would be published without publishing or tagging. There is nothing to build: the
// package ships JSON files.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

// On Windows npm is a .cmd file, which runs only through cmd.exe.
const run = (command, args, options = {}) => {
	const result = spawnSync(
		isWindows ? 'cmd.exe' : command,
		isWindows ? ['/d', '/s', '/c', command, ...args] : args,
		{ cwd: rootDir, encoding: 'utf8', ...options },
	);

	if (result.error) throw result.error;

	return result;
};

const readJson = file =>
	JSON.parse(readFileSync(path.join(rootDir, file), 'utf8').replace(/^﻿/, ''));

const isPublished = (name, version) => {
	const result = run(npm, ['view', `${name}@${version}`, 'version']);

	if (result.status === 0) return result.stdout.trim() === version;

	// Only a 404 means "not published": any other failure (authentication, rate limit, outage) stops the release,
	// so a version that is on npm is never published twice.
	if (/E404|404 Not Found/.test(result.stderr)) return false;

	console.error(`npm view ${name}@${version} failed (${result.status}): ${result.stderr.trim()}`);
	process.exit(1);
};

// Tags a release and tells changesets/action, which pushes the tag and creates the GitHub release.
const tagAndReport = (name, version) => {
	const tag = `${name}@${version}`;

	if (run('git', ['tag', '--list', tag]).stdout.trim() !== tag) run('git', ['tag', tag]);

	if (process.env.CHANGESETS_OUTPUT) {
		appendFileSync(
			process.env.CHANGESETS_OUTPUT,
			JSON.stringify({ type: 'git-tag', tag, packageName: name }) + '\n',
		);
	}

	console.log(`New tag: ${tag}`);

	return tag;
};

// Fails instead of guessing: an empty answer from a failed ls-remote would read as "no tag".
const tagIsPushed = tag => {
	const result = run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`]);

	if (result.status !== 0) {
		console.error(`git ls-remote failed (${result.status}): ${result.stderr.trim()}`);
		process.exit(1);
	}

	return result.stdout.trim() !== '';
};

// A pushed tag whose GitHub release is missing (creating it failed after the tag was pushed). Checked only in the
// release workflow, where gh has a token; elsewhere the answer is "not missing".
const releaseIsMissing = tag => {
	if (!process.env.CHANGESETS_OUTPUT || !process.env.GITHUB_REPOSITORY) return false;

	const result = run('gh', [
		'release',
		'view',
		tag,
		'--repo',
		process.env.GITHUB_REPOSITORY,
		'--json',
		'tagName',
	]);

	if (result.status === 0) return false;

	if (/release not found/i.test(result.stderr)) return true;

	console.error(`gh release view ${tag} failed (${result.status}): ${result.stderr.trim()}`);
	process.exit(1);
};

const published = [];
const { name, version } = readJson('package.json');

if (isPublished(name, version)) {
	// A version published by hand, or a rerun after tagging failed: finish its tag and release.
	if (!dryRun && !tagIsPushed(`${name}@${version}`)) {
		published.push(tagAndReport(name, version));
		console.log(`${name}@${version} was on npm without a tag; tagged it.`);
	} else if (!dryRun && releaseIsMissing(`${name}@${version}`)) {
		published.push(tagAndReport(name, version));
		console.log(`${name}@${version} was tagged without a GitHub release; reported it again.`);
	} else {
		console.log(`${name}@${version} is already on npm.`);
	}
} else if (dryRun) {
	console.log(`Would publish ${name}@${version}.`);
} else {
	console.log(`\n=== Publishing ${name}@${version} ===`);
	const publish = run(npm, ['publish', '--provenance', '--access', 'public'], {
		stdio: 'inherit',
	});

	if (publish.status !== 0) {
		console.error(`Publishing ${name}@${version} failed.`);
		process.exit(publish.status ?? 1);
	}

	published.push(tagAndReport(name, version));
}

console.log(
	dryRun
		? '\nDry run: nothing was published.'
		: published.length
			? `\nReleased: ${published.join(', ')}`
			: '\nNothing to publish.',
);
