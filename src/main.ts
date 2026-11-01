import './style.css';
import { embed, extract, visualize, type Method } from './watermark.ts';
import { attachRipple } from './ripple.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const embedForm = $<HTMLFormElement>('#embed-form');
const embedOutput = $<HTMLTextAreaElement>('#embed-output');
const embedVisual = $<HTMLPreElement>('#embed-visual');
const embedStatus = $<HTMLParagraphElement>('#embed-status');

const extractForm = $<HTMLFormElement>('#extract-form');
const extractInput = extractForm.elements.namedItem('text') as HTMLTextAreaElement;
const extractOutput = $<HTMLPreElement>('#extract-output');
const extractStatus = $<HTMLParagraphElement>('#extract-status');

const themeBtn = $<HTMLButtonElement>('#theme-btn');
const systemDark = matchMedia('(prefers-color-scheme: dark)');

const isDark = () =>
  document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : systemDark.matches;

function renderThemeBtn() {
  themeBtn.textContent = isDark() ? 'Light mode' : 'Dark mode';
}

themeBtn.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('theme', theme);
  renderThemeBtn();
});
systemDark.addEventListener('change', renderThemeBtn);
renderThemeBtn();

const RULE_SPACING = 28;
const title = $<HTMLHeadingElement>('#title');

title.addEventListener('pointerenter', () => {
  const top = title.getBoundingClientRect().top + scrollY;
  title.style.backgroundPositionY = `${-(top % RULE_SPACING)}px`;
});
attachRipple(title, document.querySelector<SVGFEImageElement>('#ripple-map')!);

const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

function selectTab(tab: HTMLButtonElement) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', e => {
    const i = tabs.indexOf(tab);
    const next = {
      ArrowRight: tabs[(i + 1) % tabs.length],
      ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length],
      Home: tabs[0],
      End: tabs[tabs.length - 1],
    }[e.key];
    if (!next) return;
    e.preventDefault();
    selectTab(next);
    next.focus();
  });
}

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