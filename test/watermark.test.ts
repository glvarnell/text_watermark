import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { capacity, embed, extract, strip, visualize, type Method } from 'text-watermark';

const COVER =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore ' +
  'et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut ' +
  'aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum ' +
  'dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui ' +
  'officia deserunt mollit anim id est laborum.';

const METHODS: Method[] = ['zero-width', 'whitespace', 'homoglyph', 'homoglyph+whitespace'];

describe('embed and extract', () => {
  for (const method of METHODS) {
    it(`round-trips a message using ${method}`, () => {
      const marked = embed(COVER, 'Hi ©', method);
      assert.notEqual(marked, COVER);
      assert.deepEqual(
        extract(marked).filter(r => r.method === method),
        [{ method, message: 'Hi ©' }],
      );
    });

    it(`leaves the visible text unchanged using ${method}`, () => {
      assert.equal(strip(embed(COVER, 'hi', method)), COVER);
    });
  }

  it('keeps the text the same length for methods that only swap characters', () => {
    for (const method of ['whitespace', 'homoglyph', 'homoglyph+whitespace'] as const) {
      assert.equal(embed(COVER, 'hi', method).length, COVER.length);
    }
  });

  it('replaces an existing watermark instead of stacking a second one', () => {
    const twice = embed(embed(COVER, 'first', 'zero-width'), 'second', 'homoglyph');
    assert.deepEqual(extract(twice), [{ method: 'homoglyph', message: 'second' }]);
  });
});

describe('extract', () => {
  it('finds nothing in unmarked text', () => {
    assert.deepEqual(extract(COVER), []);
  });

  it('survives surrounding whitespace being trimmed (zero-width)', () => {
    const marked = embed(`  ${COVER}  `, 'trim me', 'zero-width');
    assert.deepEqual(extract(marked.trim()), [{ method: 'zero-width', message: 'trim me' }]);
  });
});

describe('capacity', () => {
  it('is unlimited for zero-width', () => {
    assert.equal(capacity('a', 'zero-width'), Infinity);
  });

  it('matches what embed will accept', () => {
    const room = capacity(COVER, 'whitespace');
    assert.ok(room > 0);
    assert.doesNotThrow(() => embed(COVER, 'x'.repeat(room), 'whitespace'));
    assert.throws(() => embed(COVER, 'x'.repeat(room + 1), 'whitespace'), /Not enough room/);
  });

  it('explains how much fits when the text is too short', () => {
    assert.throws(() => embed('too short', 'message', 'whitespace'), /can hold about 0 byte/);
  });
});

describe('strip', () => {
  it('removes every kind of mark', () => {
    for (const method of METHODS) {
      assert.deepEqual(extract(strip(embed(COVER, 'gone', method))), []);
    }
  });

  it('never rewrites genuine Cyrillic words', () => {
    const mixed = `${COVER} Привет, мир.`;
    const marked = embed(mixed, 'hi', 'homoglyph');
    assert.ok(marked.endsWith('Привет, мир.'));
    assert.ok(strip(marked).endsWith('Привет, мир.'));
  });
});

describe('visualize', () => {
  it('makes zero-width marks and non-breaking spaces visible', () => {
    assert.match(visualize(embed(COVER, 'a', 'zero-width')), /^L⟦[01]+⟧orem/);
    assert.match(visualize(embed(COVER, 'a', 'whitespace')), /·/);
  });
});
