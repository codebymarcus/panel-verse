# Comic Reader

Offline Chrome extension for local CBZ comics. Files stay on this device. The reader never uploads or modifies originals.

## Local setup

Developed with Node v26.13.0, npm 11.20.0 and Git 2.47.0.windows.2.
Run `npm ci`, then `npm run build`. Enable Developer mode in `chrome://extensions`, choose Load unpacked and select `dist`. Click the extension to open a reader tab.

New tabs start in **Two pages** mode until you choose another layout. Chrome remembers your layout, reading direction and fit locally. The opening screen and toolbar show the version and the first seven characters of the Git commit at build time. Builds without Git metadata display `local`.

## Release checklist

Use the extension version in `public/manifest.json` as the starting point. Keep the npm package and lockfile versions aligned with it.

1. Choose a higher `MAJOR.MINOR.PATCH` version. Use a patch for fixes, a minor for new features and a major for breaking changes. Check existing tags with `git tag --list` and never reuse or move a release tag.
2. Set `version` in `public/manifest.json` and run `npm version X.Y.Z --no-git-tag-version` with the same number to update `package.json` and `package-lock.json`. Leave `manifest_version` unchanged.
3. Move the relevant [Unreleased changes](CHANGELOG.md#unreleased) into a new section headed `## [X.Y.Z] - YYYY-MM-DD`. Describe user-visible changes and any migration steps. Keep an Unreleased heading for future work.
4. Run `npm ci`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that `dist/manifest.json` reports the new version and smoke-test the unpacked extension in Chrome.
5. Commit the version files and changelog together with `git commit -m "Release vX.Y.Z"`. Rebuild and verify the displayed ID matches the release commit. Tag that verified commit with `git tag -a vX.Y.Z -m "Release vX.Y.Z"`. Check the tag and its commit with `git show --stat vX.Y.Z`. Keep the release local unless publishing is explicitly requested.
