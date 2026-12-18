/**
 * Browser harness for persona and exploratory tests (ttc-persona-test skill).
 *
 * It opens the built app (vite preview on :4173) with the same offline answers as the
 * end-to-end tests, and gives compact views of a page that cost few tokens:
 * the accessibility tree, what live regions announced, axe violations, overflow.
 *
 * Library use (in a throwaway script run with `npx tsx`):
 *   import { openApp, snap, announced, axe, overflow, shot } from './scripts/ttc/browser';
 *
 * Command line (quick look at one page):
 *   npx tsx scripts/ttc/browser.ts snap '#/espace' [width] [height]
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { offline } from '../../tests/e2e/offline';

export const BASE = process.env.TTC_BASE_URL ?? 'http://localhost:4173/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

export interface OpenOptions {
  width?: number;
  height?: number;
  touch?: boolean;
  colorScheme?: 'light' | 'dark';
  reducedMotion?: 'reduce' | 'no-preference';
  /** extra localStorage entries set before the app starts (key → JSON string) */
  storage?: Record<string, string>;
  /** hash route to open, for example '#/espace' */
  hash?: string;
  /** browser offline after the first load */
  goOffline?: boolean;
}

export interface App {
  browser: Browser;
  page: Page;
  close: () => Promise<void>;
}

/** Opens the app like a visitor would, with recorded live-region announcements. */
export async function openApp(o: OpenOptions = {}): Promise<App> {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1280, height: o.height ?? 800 },
    hasTouch: o.touch ?? (o.width ?? 1280) < 600,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    colorScheme: o.colorScheme ?? 'light',
    reducedMotion: o.reducedMotion ?? 'no-preference',
  });
  const page = await context.newPage();
  await offline(page);
  // Plain JavaScript in a string: tsx compiles this file with esbuild's keepNames, which wraps named
  // functions in a `__name()` helper that does not exist in the page, so a compiled function here would
  // throw before the observer starts and nothing would ever be recorded (found in iteration-005).
  await page.addInitScript({
    content: `(() => {
      const storage = ${JSON.stringify(o.storage ?? {})};
      for (const k of Object.keys(storage)) localStorage.setItem(k, storage[k]);
      // record what a screen reader would hear from live regions (role=status/alert/log, aria-live)
      window.__announced = [];
      const seen = new WeakMap();
      function live(el) {
        for (let n = el; n; n = n.parentElement) {
          const role = n.getAttribute('role');
          const al = n.getAttribute('aria-live');
          if (al === 'off') return null;
          if (al || role === 'status' || role === 'alert' || role === 'log') return n;
        }
        return null;
      }
      new MutationObserver(function (muts) {
        for (const m of muts) {
          const target = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          const region = live(target);
          if (!region) continue;
          const text = (region.textContent || '').trim().replace(/\\s+/g, ' ');
          if (text && seen.get(region) !== text) {
            seen.set(region, text);
            window.__announced.push(text);
          }
        }
      }).observe(document, { subtree: true, childList: true, characterData: true });
    })();`,
  });
  await page.goto(BASE + (o.hash ?? ''));
  if (o.goOffline) await context.setOffline(true);
  return { browser, page, close: () => browser.close() };
}

/** Accessibility tree of the page (or a part of it), as a screen reader would traverse it. */
export async function snap(page: Page, selector = 'body'): Promise<string> {
  return page.locator(selector).first().ariaSnapshot();
}

/** Everything live regions announced since the page opened (or since the last call with clear). */
export async function announced(page: Page, clear = true): Promise<string[]> {
  return page.evaluate((c) => {
    const w = window as unknown as { __announced: string[] };
    const out = [...w.__announced];
    if (c) w.__announced = [];
    return out;
  }, clear);
}

/** axe-core WCAG 2.2 AA violations, one line each (the map canvas is excluded, as in CI). */
export async function axe(page: Page): Promise<string[]> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const res = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.maplibregl-canvas')
    .analyze();
  return res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Horizontal overflow in CSS px (0 = nothing scrolls sideways). */
export async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Which element has keyboard focus, described briefly. */
export async function focused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'body';
    const name = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 60) ?? '';
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${name}"`;
  });
}

/** Screenshot for evidence (only when a visual judgment needs it). */
export async function shot(page: Page, path: string): Promise<string> {
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
  return path;
}

/** Picks an address suggestion like a keyboard user: type, arrow down, enter. */
export async function pickPlace(page: Page, label: 'Départ' | 'Arrivée', text: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).fill(text);
  await page.getByRole('option').first().waitFor({ timeout: 10_000 });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
}

// command line: npx tsx scripts/ttc/browser.ts snap '#/espace' [width] [height]
if (process.argv[1]?.endsWith('browser.ts') && process.argv[2] === 'snap') {
  const [hash = '', w = '1280', h = '800'] = process.argv.slice(3);
  const app = await openApp({ hash, width: Number(w), height: Number(h) });
  await app.page.waitForTimeout(1500);
  console.log(await snap(app.page));
  console.log('overflow px:', await overflow(app.page));
  await app.close();
}
