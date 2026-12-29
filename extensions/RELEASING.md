# Releasing extensions

All extensions share one pipeline:

| Workflow | Runs on | Does |
|---|---|---|
| `extension-ci.yml` | Pull requests, pushes to `master` | Checks and packages the extensions that changed, and keeps the zips for 14 days. On `master`, starts a release if the commits call for one. |
| `extension-release.yml` | Started by CI, a version tag, or by hand | Checks and packages one extension, creates the GitHub release, then submits to its stores. |
| `extension-build.yml` | Called by both | Unit tests, type check, Chrome and Firefox packages, Firefox lint, checksums. |

The live tests (`npm run e2e` and Playlist Bridge's `./instruction.sh e2e`) aren't in CI, because YouTube and Spotify treat
GitHub's servers differently from a home connection.

## Automatic releases
Commit messages on `master` decide what gets released, using [Conventional Commits](https://www.conventionalcommits.org):

| Message | Release |
|---|---|
| `fix(ultrawide-fullscreen): ...`, also `perf` and `revert` | Patch: 1.0.0 → 1.0.1 |
| `feat(ultrawide-fullscreen): ...` | Minor: 1.0.0 → 1.1.0 |
| `feat(ultrawide-fullscreen)!: ...`, or a `BREAKING CHANGE: ...` line in the body | Major: 1.0.0 → 2.0.0 |
| `docs`, `chore`, `test`, `refactor`, `ci`, or any other wording | None |

- The commit must also change something users install. Changes to only docs, tests, design or scripts never release.
- All commits since the extension's last release count, and the biggest one sets the version.
- **Each extension is released on its own.** The scope is its folder name, and only named extensions are released, even if
  the commit changes others. To release several, name them all: `fix(playlist-bridge,ultrawide-fullscreen): ...`.
- A commit that names no extension releases the one it changes. If it changes several, it releases none, and the run's
  summary says so.
- If you **squash** pull requests, the message that counts is the one you squash with, usually the pull request's title.

When the checks pass on `master`, the pipeline updates `package.json`, commits `chore(release): ...`, then tags and
publishes. The features and fixes become the release notes. Each run's summary page, including on pull requests, lists
what would be released and why.

Run the live tests before merging a `feat` or `fix`, because merging it publishes it. To hold a change back, use `refactor` or
`chore`; a later `fix` or `feat` will ship it.

An extension's first release uses the version already in `package.json`. If `master` is protected, allow GitHub Actions to push
to it, or the version commit is rejected and nothing is released.

## Release by hand
Useful for a first release or a specific version. Set `version` in `package.json` (plain `x.y.z`) and merge to `master`, then:
- **Actions tab → extension release → Run workflow**, and pick the extension. This creates the tag for you.
- Or push a tag from `master`: `git tag ultrawide-fullscreen-v1.0.0 && git push origin ultrawide-fullscreen-v1.0.0`

Tick **Dry run** to build and check everything without publishing. The release stops if the tag and `package.json`
disagree, the version is already released, or the commit isn't on `master`.

The tag format `<folder>-v<x.y.z>` must not change: installed copies of Playlist Bridge look for it to offer updates.

If a store fails, the GitHub release is still out. Fix the cause and choose **Re-run failed jobs**.

## Turn on a store
Stores are off until they're set in the extension's `release.json`. The IDs there aren't secret.

| Setting | Value |
|---|---|
| `chromeExtensionId` | The item's ID in the Chrome Web Store |
| `edgeProductId` | The product ID in Microsoft Partner Center |
| `firefoxChannel` | `"unlisted"`: Mozilla signs it and the `.xpi` is attached to the GitHub release. `"listed"`: submitted to addons.mozilla.org |

First create the environment: repo **Settings → Environments → New environment**, named `extension-stores`. Add
yourself as a required reviewer to approve each store submission. Then add the secrets for the stores you use:

| Store | Secrets | Where they come from |
|---|---|---|
| Chrome | `CHROME_PUBLISHER_ID`, `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL`, `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY` | Enable the Chrome Web Store API in a Google Cloud project, create a service account with a JSON key, and add its email under Account in the [developer dashboard](https://chrome.google.com/webstore/devconsole). [Google's guide](https://developer.chrome.com/docs/webstore/service-accounts) |
| Edge | `EDGE_CLIENT_ID`, `EDGE_API_KEY` | The Publish API page in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/) |
| Firefox | `FIREFOX_JWT_ISSUER`, `FIREFOX_JWT_SECRET` | [addons.mozilla.org API keys](https://addons.mozilla.org/developers/addon/api/key/) |

- **Chrome and Edge:** upload the first version by hand and fill in the listing. The pipeline can only update an
  existing item.
- **Firefox `listed`:** create the listing by hand first too. `unlisted` needs no listing.
- **Playlist Bridge on Chrome:** its manifest has a fixed `key`. Check how the store handles that before the first upload
  (its `SETUP.md` → Extension IDs).

## Add an extension
1. Create `extensions/<name>/` with the npm scripts `test`, `typecheck`, `zip`, `zip:firefox` and `lint:firefox`.
2. Add a `release.json` (copy an existing one).
3. Add the name to the `options` list in `extension-release.yml`.

`node --test .github/scripts/extensions.test.mjs` tells you if something is missing.
