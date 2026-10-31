export type Method = 'zero-width' | 'whitespace' | 'homoglyph' | 'homoglyph+whitespace';

// Payload bit layout (all methods): 8-bit magic, 16-bit byte length, UTF-8 bytes.
const MAGIC = 0xa5;
const HEADER_BITS = 24;

const ZW_START = '\u2062'; // INVISIBLE TIMES
const ZW_END = '\u2063'; // INVISIBLE SEPARATOR
const ZW_ZERO = '\u200B'; // ZERO WIDTH SPACE
const ZW_ONE = '\u200C'; // ZERO WIDTH NON-JOINER
const ZW_ALL = new RegExp(`[${ZW_START}${ZW_END}${ZW_ZERO}${ZW_ONE}]`, 'g');
const ZW_BLOCK = new RegExp(`${ZW_START}([${ZW_ZERO}${ZW_ONE}]*)${ZW_END}`);

const WS_ZERO = ' ';
const WS_ONE = '\u00A0'; // NO-BREAK SPACE
const WS_ANY = /[ \u00A0]/g;

// Latin letter -> visually identical Cyrillic/Greek letter.
const HOMOGLYPHS = new Map<string, string>([
  ['a', '\u0430'], ['c', '\u0441'], ['e', '\u0435'], ['i', '\u0456'], ['j', '\u0458'],
  ['o', '\u043E'], ['p', '\u0440'], ['s', '\u0455'], ['x', '\u0445'], ['y', '\u0443'],
  ['A', '\u0410'], ['B', '\u0412'], ['C', '\u0421'], ['E', '\u0415'], ['H', '\u041D'],
  ['I', '\u0406'], ['J', '\u0408'], ['K', '\u041A'], ['M', '\u041C'], ['N', '\u039D'],
  ['O', '\u041E'], ['P', '\u0420'], ['S', '\u0405'], ['T', '\u0422'], ['X', '\u0425'],
  ['Y', '\u03A5'], ['Z', '\u0396'],
]);
const LATIN_OF = new Map([...HOMOGLYPHS].map(([latin, alt]) => [alt, latin]));
const WORD = /\p{L}+/gu;

// Only words anchored by a Latin letter without a look-alike carry homoglyph bits,
// so genuine Cyrillic/Greek words are never read or rewritten.
const isLatinAnchored = (word: string) =>
  [...word].some(c => /[A-Za-z]/.test(c) && !HOMOGLYPHS.has(c));

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

function toBits(message: string): string {
  const bytes = encoder.encode(message);
  if (bytes.length > 0xffff) throw new Error('Watermark message is too long.');
  const header = [MAGIC, bytes.length >> 8, bytes.length & 0xff];
  return [...header, ...bytes].map(b => b.toString(2).padStart(8, '0')).join('');
}

function fromBits(bits: string): string | null {
  if (bits.length < HEADER_BITS) return null;
  const byteAt = (i: number) => parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  if (byteAt(0) !== MAGIC) return null;
  const length = (byteAt(1) << 8) | byteAt(2);
  if (bits.length < HEADER_BITS + length * 8) return null;
  const bytes = Uint8Array.from({ length }, (_, i) => byteAt(i + 3));
  try {
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

interface Slot {
  index: number;
  zero: string;
  one: string;
  bit: '0' | '1';
}

type SlotMethod = Exclude<Method, 'zero-width'>;
const SLOT_METHODS: SlotMethod[] = ['whitespace', 'homoglyph', 'homoglyph+whitespace'];

function slots(text: string, method: SlotMethod): Slot[] {
  const found: Slot[] = [];
  if (method !== 'homoglyph') {
    for (const m of text.matchAll(WS_ANY)) {
      found.push({ index: m.index, zero: WS_ZERO, one: WS_ONE, bit: m[0] === WS_ONE ? '1' : '0' });
    }
  }
  if (method !== 'whitespace') {
    for (const m of text.matchAll(WORD)) {
      if (!isLatinAnchored(m[0])) continue;
      for (let i = 0; i < m[0].length; i++) {
        const c = m[0][i];
        const latin = LATIN_OF.get(c) ?? c;
        const alt = HOMOGLYPHS.get(latin);
        if (alt) found.push({ index: m.index + i, zero: latin, one: alt, bit: c === alt ? '1' : '0' });
      }
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

export function strip(text: string): string {
  return text
    .replace(ZW_ALL, '')
    .replaceAll(WS_ONE, WS_ZERO)
    .replace(WORD, word =>
      isLatinAnchored(word) ? [...word].map(c => LATIN_OF.get(c) ?? c).join('') : word,
    );
}

export function capacity(text: string, method: Method): number {
  if (method === 'zero-width') return Infinity;
  return Math.max(0, Math.floor((slots(strip(text), method).length - HEADER_BITS) / 8));
}

export function embed(text: string, message: string, method: Method): string {
  const clean = strip(text);
  const bits = toBits(message);

  if (method === 'zero-width') {
    const block = ZW_START + [...bits].map(b => (b === '1' ? ZW_ONE : ZW_ZERO)).join('') + ZW_END;
    // Insert after the first code point so the mark survives trimming.
    const first = [...clean][0] ?? '';
    return first + block + clean.slice(first.length);
  }

  const available = slots(clean, method);
  if (available.length < bits.length) {
    throw new Error(
      `Not enough room: need ${bits.length} bits, text has ${available.length}. ` +
        `This text can hold about ${capacity(clean, method)} byte(s) using ${method}.`,
    );
  }
  // All slot characters are single UTF-16 code units, so index-based replacement is safe.
  const units = clean.split('');
  available.slice(0, bits.length).forEach((slot, i) => {
    units[slot.index] = bits[i] === '1' ? slot.one : slot.zero;
  });
  return units.join('');
}

export interface ExtractResult {
  method: Method;
  message: string;
}

export function extract(text: string): ExtractResult[] {
  const results: ExtractResult[] = [];

  const block = text.match(ZW_BLOCK);
  if (block) {
    const bits = [...block[1]].map(c => (c === ZW_ONE ? '1' : '0')).join('');
    const message = fromBits(bits);
    if (message !== null) results.push({ method: 'zero-width', message });
  }

  for (const method of SLOT_METHODS) {
    const message = fromBits(slots(text, method).map(s => s.bit).join(''));
    if (message !== null) results.push({ method, message });
  }

  return results;
}

const VISIBLE: Record<string, string> = {
  [ZW_START]: '⟦',
  [ZW_END]: '⟧',
  [ZW_ZERO]: '0',
  [ZW_ONE]: '1',
  [WS_ONE]: '·',
};

export function visualize(text: string): string {
  return [...text]
    .map(c => {
      const latin = LATIN_OF.get(c);
      // Underline look-alike letters with COMBINING LOW LINE.
      return latin ? `${latin}\u0332` : (VISIBLE[c] ?? c);
    })
    .join('');
}
