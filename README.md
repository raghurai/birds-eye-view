# Bird's eye view

**Live demo: https://raghurai.github.io/birds-eye-view/**

See any prototype from above. Paste a link to a prototype built with Claude, Cursor, Lovable, v0 or Bolt (live or on localhost). Bird's eye view clicks through every screen, maps the flow, then tries the unhappy paths and shows only what's **missing**:

- **Error state** – what happens when data fails to load
- **Validation** – forms that accept empty fields
- **Error message** – submits that fail silently

It runs on your machine, so localhost prototypes work.

## Run it

Needs Node 18+.

```sh
git clone https://github.com/raghurai/birds-eye-view
cd birds-eye-view
npm install
npx playwright install chromium
npm start            # opens http://localhost:4317
```

Or scan a link straight away: `node src/cli.js http://localhost:3000`

### Try the samples

```sh
npm run sample       # serves two demo prototypes on :5173
```

Then scan `http://localhost:5173/dashboard` (an analytics dashboard) or `http://localhost:5173/app`. Each has 6 screens and 2 missing ones.

## Figma plugin

`figma-plugin/` holds a separate Figma plugin that reads a file's prototype connections and flags the same kinds of missing screens. See [figma-plugin/README.md](figma-plugin/README.md).

## Notes

- Links that open a sign-in page are detected and nothing is reported.
- Figma prototype links aren't supported by the local app. Use the plugin instead.

MIT licensed.
