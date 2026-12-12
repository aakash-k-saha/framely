# framely.app static site

Two static files, no server code:

- `l/index.html` is the "Get Framely" page a shared layout link opens for someone without the app. It reads the layout from the `#` part of the link (never sent to the server) only to draw a preview and to fill in the "Open in Framely" button (`framely://layout#…`).
- `.well-known/apple-app-site-association` makes `https://framely.app/l/…` links open the app directly when it is installed (Universal Links). Replace `TEAMID` with the Apple Developer Team ID.

Before launch: point the domain in `LAYOUT_LINK_BASE` (`src/core/shareLayout.ts`) and `associatedDomains` (`app.json`) at the real domain, and put the real App Store link in `l/index.html`.
