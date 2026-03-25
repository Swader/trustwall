# TrustWall Generator

Static Bun app for generating "trusted by" logo walls for websites.

## Features

- Built-in logo library plus custom logo uploads
- Per-logo filters: brand color, grayscale, pure black, pure white
- Editable title with font family, weight, size, spacing, and drag positioning
- Solid, transparent, or uploaded-image backgrounds with pattern overlays
- Horizontal or vertical logo layouts with row/column controls and spacing sliders
- Live SVG preview with draggable title/logo placement
- PNG and SVG export at custom dimensions

## Development

```bash
bun install
bun run fetch:logos
bun run dev
```

## Production Build

```bash
bun run build
```

The production build is emitted to `dist/` and is ready for static hosting such as Cloudflare Pages.

## Refresh Built-In Logos

```bash
bun run fetch:logos
```

This downloads the curated company logo set from Wikimedia Commons PNG thumbnails and regenerates the built-in logo manifest.
