# Text Watermark

A small browser app that hides a short message inside ordinary text without visibly changing it. You can embed a watermark or read one back from pasted text. Everything runs locally in the browser.

## Getting started

Requires Node 22 (pinned in `.tool-versions`).

```bash
npm install
npm run dev       # start the dev server
npm run build     # type-check and build to dist/
npm run preview   # serve the production build
npm test          # build the library and run its tests
```

## Using it as a library

The watermark code has no dependencies and works in browsers, Node 18+, Deno and Bun. Install it from GitHub; the library is built automatically on install:

```bash
npm install github:glvarnell/text_watermark
```

```ts
import { embed, extract, strip, capacity, type Method } from 'text-watermark';

const marked = embed(text, '© Gary 2026', 'homoglyph');
extract(marked); // [{ method: 'homoglyph', message: '© Gary 2026' }]
strip(marked); // the original text with every mark removed
capacity(text, 'whitespace'); // how many bytes of message the text can hold
```

- `embed(text, message, method)` returns the watermarked text. It throws if the text is too short for the message; check `capacity` first to avoid that.
- `extract(text)` tries every method and returns each message it finds, or an empty array.
- `embed` strips any existing marks first, so it also turns non-breaking spaces into normal spaces and converts look-alike letters in Latin words back to Latin.
- `visualize(text)` shows the hidden characters, for debugging.

## Methods

| Method | How it hides bits | Capacity |
|---|---|---|
| Zero-width characters | Inserts a block of invisible characters near the start of the text | Unlimited |
| Whitespace | Normal space = 0, non-breaking space = 1 | About 1 bit per word |
| Homoglyphs | Latin letter = 0, identical-looking Cyrillic/Greek letter = 1 (for example `a` vs. `а`) | About 2–2.5 bits per word |
| Homoglyphs + whitespace | Both of the above, read in text order | About 3–3.5 bits per word |

Every method stores the same payload: an 8-bit marker (`0xA5`), a 16-bit length, then the message as UTF-8. A message therefore needs `24 + 8 × bytes` bits. For example, `© Gary 2026` is 12 bytes, so it needs 120 bits.

Homoglyphs are only used in words that also contain a Latin letter with no look-alike (such as `t`, `n` or `r`). Real Cyrillic or Greek words are never read as part of a watermark or changed when stripping.

## Tradeoffs

- **Zero-width** marks are erased by any tool that removes invisible characters.
- **Whitespace** marks are erased by Unicode NFKC normalization and other text cleanup that turns non-breaking spaces into normal spaces.
- **Homoglyphs** survive NFKC normalization, but swapped words no longer match in search or spell check. If the reader's font lacks Cyrillic or Greek, those letters may be drawn from a fallback font and look slightly different. Tools that flag mixed-script words, or map look-alike characters back to Latin, can detect or remove them.

## Project layout

- `index.html`: page markup and the embed/read forms
- `src/watermark.ts`: encoding, extraction, stripping and capacity logic
- `src/main.ts`: wires the forms to the watermark functions
- `src/ripple.ts`: the water ripple effect on the title
- `src/style.css`: styles
- `test/watermark.test.ts`: library tests, run against the built package
- `tsconfig.lib.json`: builds `src/watermark.ts` into `lib/` for use as a library

## License

[MIT](LICENSE)
