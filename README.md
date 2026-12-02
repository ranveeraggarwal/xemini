# Xemini

Turn any public Gemini share link (`https://share.gemini.google/...` or `https://gemini.google.com/share/...`) into crisp, feed-ready social carousel images for **X** and **Threads** — no login required.

## Features
- **Zero-auth Gemini share extraction** via server-side `/api/parse` (`batchexecute` RPC) + CORS-safe `/api/image` proxy
- **Smart slide pagination** across `1:1` (`1080×1080`), `4:5` (`1080×1350`), `16:9` (`1600×900`), and `Auto` ratios
- **4 switchable themes** (Gemini Light, Gemini Dark, Editorial Paper, Midnight Studio) in pure Vanilla CSS
- **Per-turn curation & extras**: cherry-pick turns, inline text edits, toggle Gemini's internal *"Thinking"* summary, and add an `@handle` watermark
- **Fast export & posting**: 2x/3x PNG export, 1-click Copy PNG, Download All (`.zip`), mobile native Share Sheet, and direct X / Threads launch

## Getting Started

```bash
npm install
npm run dev
```

## Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
```
