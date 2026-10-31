import './style.css';
import { embed, extract, strip, visualize, type Method } from './watermark.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const embedForm = $<HTMLFormElement>('#embed-form');
const embedOutput = $<HTMLTextAreaElement>('#embed-output');
const embedVisual = $<HTMLPreElement>('#embed-visual');
const embedStatus = $<HTMLParagraphElement>('#embed-status');

const extractForm = $<HTMLFormElement>('#extract-form');
const extractInput = extractForm.elements.namedItem('text') as HTMLTextAreaElement;
const extractOutput = $<HTMLPreElement>('#extract-output');
const extractStatus = $<HTMLParagraphElement>('#extract-status');

function setStatus(el: HTMLElement, text: string, ok: boolean) {
  el.textContent = text;
  el.className = `status ${ok ? 'ok' : 'error'}`;
}

embedForm.addEventListener('submit', e => {
  e.preventDefault();
  const data = new FormData(embedForm);
  const cover = String(data.get('cover'));
  const message = String(data.get('message'));
  const method = data.get('method') as Method;

  try {
    const result = embed(cover, message, method);
    embedOutput.value = result;
    embedVisual.textContent = visualize(result);
    setStatus(embedStatus, `Embedded ${message.length} character(s) using ${method}.`, true);
  } catch (err) {
    embedOutput.value = '';
    embedVisual.textContent = '';
    setStatus(embedStatus, (err as Error).message, false);
  }
});

$<HTMLButtonElement>('#copy-btn').addEventListener('click', async () => {
  if (!embedOutput.value) return;
  await navigator.clipboard.writeText(embedOutput.value);
  setStatus(embedStatus, 'Copied to clipboard.', true);
});

extractForm.addEventListener('submit', e => {
  e.preventDefault();
  const results = extract(extractInput.value);
  if (results.length === 0) {
    extractOutput.textContent = '';
    setStatus(extractStatus, 'No watermark found.', false);
    return;
  }
  extractOutput.textContent = results.map(r => `[${r.method}] ${r.message}`).join('\n');
  setStatus(extractStatus, `Found ${results.length} watermark(s).`, true);
});

$<HTMLButtonElement>('#strip-btn').addEventListener('click', () => {
  extractInput.value = strip(extractInput.value);
  extractOutput.textContent = '';
  setStatus(extractStatus, 'Removed zero-width characters, non-breaking spaces and look-alike letters.', true);
});
