# Connor J. Page — portfolio

Static HTML, CSS, JavaScript and local media. No build, package installation or
remote asset service is required to serve the site.

## Local preview and validation

From the repository root, run `caddy run --config .github/Caddyfile --adapter caddyfile`.
Open http://127.0.0.1:8097/ConnorPageWebsite/ and press Ctrl+C to stop the server.
The configuration binds to loopback and serves the public paths under the same
prefix as the hosted site. The extra response headers are specific to Caddy.

Use `brew bundle check --file=.github/Brewfile` to check optional Mac tools.
For local checks, run these commands from the root:

```sh
node .github/scripts/check-site.mjs
node .github/scripts/check-links.mjs
vnu --errors-only index.html exp.html Security_Plus.html Other/BrowserArt-main/index.html 404.html
```

After script changes, update the corresponding HTML integrity attribute and
version query. Compute the SHA-256 digest of the exact file with
`openssl dgst -sha256 -binary assets/js/navigation.js | openssl base64 -A`.
The value in HTML starts with `sha256-`. The checker validates both scripts.

Run `.github/scripts/check-browser.py` with the configured Python interpreter
and `-B` (tested with CPython 3.11.15 and Playwright 1.62.0 with Chromium
and WebKit). It serves a temporary loopback preview and blocks external asset
requests. For WCAG checks, pass `--axe /path/to/axe.min.js` with a trusted
local copy of axe-core 4.14.1 (MPL-2.0). Tested file SHA-256:
`29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c`.
Automated validation does not replace manual keyboard and visual checks.

## Hosted paths

For another host, use the same project prefix or adjust 404 links, canonical
URLs, social cards, sitemap, robots.txt and the preview/checker base paths.
A crawler reads robots.txt at the **origin root**, not inside a project path.
Keep original photos, private documents, audit outputs and local state outside
the published tree. Use `cwebp -metadata none` for photo exports and ExifTool
to confirm no EXIF, GPS, IPTC or XMP data remains.

## Third-party notices

- [Open Sans](https://github.com/googlefonts/opensans), Latin variable normal
  400–800, Google Fonts v44. [SIL OFL 1.1](../assets/webfonts/OpenSans-OFL.txt).
- [Lucide 1.8.0](https://lucide.dev/) UI icons, embedded as SVG:
  menu, x, arrow-down, laptop, shield-check, chart-line, code-xml and mail.
  [ISC and Feather MIT notices](../assets/Lucide-LICENSE.txt).
- [Font Awesome Free 5.15.4](https://github.com/FortAwesome/Font-Awesome/tree/5.15.4)
  by Fonticons, Inc. LinkedIn, Instagram and GitHub glyph paths converted
  to inline SVG and oriented for browser coordinates. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Brand names and logos belong to their respective owners.
- The [Browser Art license](../Other/BrowserArt-main/LICENSE) covers that project.

The third-party notices do not grant a license to the portfolio text or photographs.
