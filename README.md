# ChocolateSHPcookie

ChocolateSHPcookie is a browser-based SHP editor for working with game sprites. It includes a canvas editor, batch resizing, palette tools, recoloring, GIF export, and SHP project import/export.

## Run locally

```sh
npm ci
npm run dev
```

## GitHub Pages

The site is built and deployed from the `main` branch by the **Deploy to GitHub Pages** workflow. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. After the workflow succeeds, the site is available at:

https://hollandts.github.io/batch_shp_tools/

## AI sprite editing

The AI sprite-editing feature calls Gemini directly from the browser and requires an API key. A static GitHub Pages build cannot keep that key secret, so the Pages workflow intentionally does not embed one. To make AI editing available to site visitors, route requests through a backend that protects the key; do not add a Gemini key as a frontend build secret.
