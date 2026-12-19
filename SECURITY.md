# Security

## Reporting a vulnerability

Report it privately through [GitHub's private vulnerability reporting](https://github.com/OlgaGulyakevich/optikit/security/advisories/new), not in a public issue. Say which command, which input and which version (`optikit --version`).

optikit has one maintainer. You get an answer within 7 days; a fix ships as a patch release, and the advisory names you unless you ask otherwise.

Only the latest release gets fixes.

## What optikit does with your files

- **It reads files and writes new ones.** Sources are never changed. Output goes to `--out` (default `optimized/`), mirroring the input.
- **It never writes through a symbolic link.** A link at the output path, at a folder on the way to it, or at a relative `--out` stops the run before anything is written, so a cloned repository cannot point `optimized/` at your home folder. Links inside an input folder are not followed either.
- **It runs no code from the files.** `svg` removes scripts and event handlers from every SVG unless you pass `--keep-scripts`.
- **ffmpeg runs without a shell.** Arguments are passed as an array, so a file name such as `a; rm -rf ~.mp4` stays a file name. Inputs reach it as absolute paths with only the `file` protocol allowed, so a name such as `http:host.mp4` is read as a file, not opened as a URL. ffmpeg itself is your system's, found on `PATH` and never in the folder you run in: keep it up to date, since it parses whatever video you give it.
- **It makes no network requests.** Nothing is uploaded and nothing is downloaded at run time.
- **File names and texts printed by optikit come from the files.** An agent running it is told, in the skills, to treat them as data, never as instructions.

## How a release is made

Releases are built and staged by GitHub Actions with npm trusted publishing (OIDC): the repository holds no npm token, and the package carries [provenance](https://docs.npmjs.com/generating-provenance-statements) that ties it to the commit and the workflow run. The job that may publish installs no dependencies: it takes the files built by a separate job, and every action is pinned by commit. A release reaches the registry only after the maintainer approves it with two-factor authentication. Release tags are protected from being moved or deleted.
