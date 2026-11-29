# Bird's eye view – Figma plugin

Reads the prototype connections on the current page and lists the screens the flow is missing: validation, error states and empty states. Click an item to jump to its frame.

It's read-only. It never edits your file and makes no network requests.

## Try it locally

1. In the Figma desktop app, go to Plugins → Development → **Import plugin from manifest…**
2. Pick `figma-plugin/manifest.json`.
3. Open a file that has prototype connections, then run **Bird's eye view**.

## Publish to the Figma Community

Only the account owner can publish. In the desktop app, go to Plugins → Development → Manage plugins in development → **Bird's eye view → Publish**.

At that step Figma gives the plugin a real `id`. Put it in `manifest.json` and commit it.
