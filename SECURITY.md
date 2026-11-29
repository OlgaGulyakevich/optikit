# Security

## Reporting a vulnerability

Report it privately through [GitHub's private vulnerability reporting](https://github.com/OlgaGulyakevich/optikit/security/advisories/new), not in a public issue. Say which command, which input and which version (`optikit --version`).

optikit has one maintainer. You get an answer within 7 days; a fix ships as a patch release, and the advisory names you unless you ask otherwise.

Only the latest release gets fixes.

## What optikit does with your files

- **It reads files and writes new ones.** Sources are never changed. Output goes to `--out` (default `optimized/`), mirroring the input.
- **It runs no code from the files.** `svg` removes scripts and event handlers from every SVG unless you pass `--keep-scripts`.
- **ffmpeg runs without a shell.** Arguments are passed as an array, so a file name such as `a; rm -rf ~.mp4` stays a file name. ffmpeg itself is your system's: keep it up to date, since it parses whatever video you give it.
- **It makes no network requests.** Nothing is uploaded and nothing is downloaded at run time.
- **File names and texts printed by optikit come from the files.** An agent running it is told, in the skills, to treat them as data, never as instructions.

## How a release is made

Releases are built and staged by GitHub Actions with npm trusted publishing (OIDC): the repository holds no npm token, and the package carries [provenance](https://docs.npmjs.com/generating-provenance-statements) that ties it to the commit and the workflow run. A release reaches the registry only after the maintainer approves it with two-factor authentication. Release tags are protected from being moved or deleted.
