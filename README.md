# TsSlideShow

TsSlideShow is a TypeScript and Vite browser client for MynaAPIServer's
slideshow, using Bootstrap and Bootstrap Icons. It displays the public pictures
and, when authenticated as a family user, family pictures provided by the API.

## Using the slideshow

Pictures advance at the interval supplied by the API. Use the controls to pause
or resume playback, move between pictures, or toggle random order. The arrow
keys and horizontal swipes also navigate pictures. By default, the full picture
is scaled to fit above the footer. Click the fit icon to display pictures at
their natural size, centered and cropped when larger than the screen, and click
it again to show the full picture. When both 4:3 and 16:9 formats are available, the format
closest to the screen's proportions is selected automatically in either view.
The selected view and shuffle setting are saved in the browser's local storage
and restored on the next visit. The last displayed picture and picture count
are not saved; each visit starts at the beginning.
In chronological order, newer dated pictures appear first; in random
order, the first picture is chosen randomly.
With random order disabled, the timeline button opens a scrollable timeline on
the right edge, grouped by year and month with the newest dates at the top.
Select a month to jump to its first picture; playback continues through the
complete slideshow. The current month is highlighted, and pictures without a
valid date appear under "Undated". Enabling random order closes and disables the
timeline. The timeline starts closed on each visit.
Click the background to hide or show the controls. Long
captions shrink to fit; if they still exceed the available space, scroll within
the footer to read them. Click or tap the upper-left corner three times, with
no more than one second between taps, to show the application version in the
upper-left corner for five seconds.

Random order is disabled by default. An explicit `?shuffle=false` or
`?shuffle=true` overrides and saves the shuffle setting for that visit. The
slideshow always runs without a navigation menu, cookie banner, or
user profile. Labels and dates use TsMynaPortal's current language in the same
tab and origin when available; otherwise they use the saved legacy language or
the browser language (English or German).

The client uses an existing portal session or attempts to renew a long-lived
token. If PIN or second-factor authentication is required, it stays on the
slideshow and requests public pictures without an authentication token; sign in
through the portal to see family pictures. Authentication and API failures are
shown on the page.

## Development

Use Node.js 24 and run:

```shell
npm ci
npm start
```

Open [http://localhost:8080](http://localhost:8080). For API access, start
MynaAPIServer on `localhost:5000`; Vite proxies `/api` and `/images` to it
during development. Adjust `vite.config.js` if the server uses another address.
For deployment, route same-origin `/api` and `/images` requests to the API
server; the Vite proxy only runs during development.

Run `npm test` for the authentication tests and `npm run build` to type-check
the application and generate the static site in `dist`. The build uses relative
asset paths, so it can also be hosted under a subdirectory.

The **Build TsSlideShow** GitHub Actions workflow can be run manually to build
and download the `dist` artifact.

## Third-party notices

See [third-party notices](docs/third-party-notices.md) for the principal
libraries, assets, and build tools used by the project.
