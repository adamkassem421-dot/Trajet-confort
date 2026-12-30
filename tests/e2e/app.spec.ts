import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { offline } from './offline';

async function pick(page: Page, label: string, text: string) {
  await page.getByRole('combobox', { name: label }).fill(text);
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
}

/** Opens the form again once results are shown (the search folds into a one-line summary). */
async function editTrip(page: Page) {
  const edit = page.getByRole('button', { name: 'Modifier le trajet' });
  if (await edit.isVisible()) await edit.click();
}

async function chooseMode(page: Page, label: string) {
  await page.locator('[aria-controls="mode-box"]').click();
  await page.getByRole('radio', { name: label, exact: true }).click();
  await expect(page.locator('[aria-controls="mode-box"]')).toContainText(label);
}

/** R-003: one route is shown; the others fold under « Voir l’autre trajet » / « Voir les N autres trajets ». */
const ROUTE_SHOWN = /^Le trajet (le plus adapté|choisi)$/;
async function openOthers(page: Page): Promise<boolean> {
  const more = page.getByRole('button', { name: /^Voir (l’autre trajet|les \d+ autres trajets)$/ });
  if (!(await more.count())) return false;
  await more.click();
  return true;
}

/** Accessibility modes are hidden by default: show them all for the tests that need one. */
async function allModes(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem('ttc:shownModes', JSON.stringify(['quotidien', 'presse', 'prendre-air', 'decouverte', 'effort-limite', 'poussette', 'fauteuil', 'mobilite-reduite', 'personnalise'])),
  );
}

async function plan(page: Page, from: string, to: string, mode = 'Mon quotidien') {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', from);
  await pick(page, 'Arrivée', to);
  if (mode !== 'Mon quotidien') await chooseMode(page, mode);
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toBeVisible({ timeout: 30_000 });
}

async function axe(page: Page) {
  // contrast is judged at rest: let entrance animations finish first
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('.maplibregl-canvas').analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await offline(page);
  // vibrations were removed (Sprint 4): any call fails the test
  await page.addInitScript(() => {
    (window as unknown as { __vibrations: number }).__vibrations = 0;
    Object.defineProperty(navigator, 'vibrate', { value: () => ((window as unknown as { __vibrations: number }).__vibrations++, true), configurable: true });
  });
});

/* ---------- planning and results ---------- */

test('UX-016: an everyday walk shows one route, short, with « Suivre le trajet »', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await expect(page.locator('#results-title')).toHaveText('Le trajet le plus adapté');
  await expect(page.locator('.route')).toHaveCount(1);
  const card = page.locator('.route');
  await expect(card.getByRole('link', { name: 'Suivre le trajet' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Détails' })).toBeVisible();
  await axe(page);
  await card.getByRole('link', { name: 'Détails' }).click();
  await page.getByRole('link', { name: /^Pourquoi ce trajet \?/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pourquoi');
  await axe(page);
});

test('UX-017: the details open on their own screen, and « Revenir au trajet » brings the result back', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse');
  await page.locator('.route').getByRole('link', { name: 'Détails' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Croix-Rousse');
  await expect(page.getByRole('heading', { name: 'Relief et marches' })).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: 'Revenir au trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN);
});

test('UX-001: on a 320 px phone the comparison keeps whole words and each criterion readable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await plan(page, 'Bellecour', 'Croix-Rousse');
  test.skip(!(await openOthers(page)), 'only one route proposed');
  await page.getByRole('button', { name: 'Comparer les trajets' }).click();
  const table = page.locator('.compare__table');
  await expect(table.locator('.compare__label').first()).toBeVisible();
  // no cell is narrower than its longest word
  const cut = await table.locator('td').evaluateAll((cells) => cells.filter((c) => c.scrollWidth > c.clientWidth + 1).length);
  expect(cut).toBe(0);
  // screen readers still get one header per row
  await expect(table.getByRole('rowheader').first()).toHaveText('Durée');
  await axe(page);
});

test('alternatives are named by what they do better, and the map legend names the route shown', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse');
  await openOthers(page);
  const titles = await page.locator('.route__title, .other__title').allInnerTexts();
  expect(titles.join(' ')).not.toContain('Autre possibilité');
  const legend = await page.locator('.map-legend__route').allInnerTexts();
  if (legend.length) expect(legend.map((t) => t.trim())).toEqual([(await page.locator('.route__title').innerText()).trim()]);
});

test('routes can be compared in figures', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse');
  test.skip(!(await openOthers(page)), 'only one route proposed');
  await page.getByRole('button', { name: 'Comparer les trajets' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('.compare__sentences li').first()).toContainText(/minute|pente|marches|grands axes|montée|pas de différence/);
  await axe(page);
});

test('a wheelchair trip up the Croix-Rousse falls back to accessible transport', async ({ page }) => {
  await allModes(page);
  await plan(page, 'Bellecour', 'Croix-Rousse', 'En fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté');
  await expect(page.getByRole('heading', { name: 'En transports en commun accessibles' })).toBeVisible();
  await axe(page);
});

test('UX-020 / UX-021: TCL steps say « Rejoignez » and each one shows itself on the map', async ({ page }, info) => {
  await allModes(page);
  await plan(page, 'Bellecour', 'Croix-Rousse', 'En fauteuil roulant');
  const panel = page.locator('.transit');
  await expect(panel.getByRole('button', { name: /^Rejoignez l’arrêt / })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Rejoignez votre destination' })).toBeVisible();
  await expect(panel).not.toContainText('Marchez');
  const ride = panel.getByRole('button', { name: /Prenez (le bus|le tramway|le métro|le funiculaire) / }).first();
  await ride.click();
  if (info.project.name === 'mobile') {
    await expect(page.getByRole('button', { name: 'Revenir à la liste' })).toBeVisible();
    await page.getByRole('button', { name: 'Revenir à la liste' }).click();
  }
  await expect(ride).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#map-pane .map-legend')).toContainText('Arrêt TCL');
  await axe(page);
});

test('changing mode updates the routes without searching again', async ({ page }) => {
  await allModes(page);
  await plan(page, 'Bellecour', 'Croix-Rousse');
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN);
  await editTrip(page);
  await chooseMode(page, 'En fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté', { timeout: 30_000 });
});

for (const path of ['profil', 'parametres', 'signaler', 'compte', 'sources', 'bienvenue', 'modes/quotidien']) {
  test(`page ${path} passes the automatic accessibility checks`, async ({ page }) => {
    await page.goto(`/#/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await axe(page);
  });
}

test('the dark theme passes the automatic accessibility checks too', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await axe(page);
  await plan(page, 'Bellecour', 'Terreaux');
  await axe(page);
});

test('text at 200 % keeps every page usable without horizontal scrolling', async ({ page }) => {
  await page.goto('/#/parametres');
  await page.getByRole('radio', { name: 'Double' }).check();
  for (const path of ['', 'profil', 'parametres', 'sources', 'bienvenue']) {
    await page.goto(`/#/${path}`);
    // measured once the page has settled (a fixed 300 ms wait was flaky under load); a real overflow stays
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `page ${path || 'accueil'}`, timeout: 5_000 })
      .toBeLessThanOrEqual(1);
  }
});

test('CRIT-1/2: at 200 % text the results stay within the screen and the score never splits', async ({ page }) => {
  await page.goto('/#/parametres');
  await page.getByRole('radio', { name: 'Double' }).check();
  await plan(page, 'Bellecour', 'Croix-Rousse');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { timeout: 5_000 }).toBeLessThanOrEqual(1);
  const score = page.locator('.mark__score').first();
  if (await score.count()) expect(await score.evaluate((e) => e.getClientRects().length)).toBe(1);
});

test('the descent limit can be set on a mode page too, and is saved', async ({ page }) => {
  await page.goto('/#/modes/personnalise');
  await page.getByRole('checkbox', { name: 'Limiter aussi les descentes' }).check();
  await page.getByLabel('Descente la plus raide acceptée, en %').fill('4');
  await page.getByRole('button', { name: 'Enregistrer le mode' }).click();
  await page.reload();
  await expect(page.getByLabel('Descente la plus raide acceptée, en %')).toHaveValue('4');
});

test('mode settings are saved on the device', async ({ page }) => {
  await page.goto('/#/modes/personnalise');
  await page.getByRole('group', { name: 'Les escaliers et les marches' }).getByRole('radio', { name: 'Impossible pour moi' }).check();
  await page.getByRole('button', { name: 'Enregistrer le mode' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'enregistré' }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Les escaliers et les marches' }).getByRole('radio', { name: 'Impossible pour moi' })).toBeChecked();
});

test('an empty search moves focus to the field to fill and links the error', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  const from = page.getByRole('combobox', { name: 'Départ' });
  await expect(from).toBeFocused();
  await expect(from).toHaveAttribute('aria-invalid', 'true');
  await expect(from).toHaveAccessibleDescription(/Indiquez un point de départ/);
});

test('typed addresses are used even when no suggestion was picked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('combobox', { name: 'Départ' }).fill('Bellecour');
  await page.getByRole('combobox', { name: 'Arrivée' }).fill('Terreaux');
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN, { timeout: 30_000 });
  await expect(page.locator('.trip-summary')).toContainText('Place Bellecour');
});

test('a reload shows the same trip again, and the form keeps what was typed', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.reload();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN, { timeout: 30_000 });
  await editTrip(page);
  await expect(page.getByRole('combobox', { name: 'Arrivée' })).toHaveValue('Place des Terreaux');
  await page.goto('/#/sources');
  await page.goto('/#/');
  await editTrip(page);
  await expect(page.getByRole('combobox', { name: 'Départ' })).toHaveValue('Place Bellecour');
});

test('a time already past is refused with a way to leave now', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', 'Bellecour');
  await pick(page, 'Arrivée', 'Terreaux');
  await page.locator('[aria-controls="when-box"]').click();
  await page.getByRole('radio', { name: 'Partir à' }).check();
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  await page.getByLabel('Date').fill(yesterday);
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.getByRole('alert')).toContainText('déjà passée');
  await page.getByRole('button', { name: 'Partir maintenant' }).click();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN, { timeout: 30_000 });
});

test('address search falls back to streets and stops when the service is unreachable', async ({ page }) => {
  await page.route('https://data.geopf.fr/geocodage/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('combobox', { name: 'Départ' }).fill('Hôtel de Ville');
  await expect(page.getByRole('option').first()).toBeVisible();
  await expect(page.getByText(/Hors connexion/)).toBeVisible();
});

test('on a phone the map opens full screen and closes back to the list', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only');
  await plan(page, 'Bellecour', 'Terreaux');
  const open = page.getByRole('button', { name: 'Voir sur la carte' });
  await open.click();
  const back = page.getByRole('button', { name: 'Revenir à la liste' });
  await expect(back).toBeFocused();
  const box = await page.locator('#map-pane').boundingBox();
  expect(box?.y).toBe(0);
  expect(box?.height).toBe(640);
  // the overlay is modal: Tab never reaches the hidden list behind it
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('#map-pane') || document.activeElement === document.body)).toBe(true);
  }
  // « Suivre le trajet » is reachable without unfolding the sheet
  await expect(page.locator('.map-sheet').getByRole('link', { name: 'Suivre le trajet' })).toBeVisible();
  const more = page.getByRole('button', { name: 'Plus de détails' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(page.getByRole('button', { name: 'Moins de détails' })).toHaveAttribute('aria-expanded', 'true');
  await axe(page);
  await back.click();
  await expect(open).toBeFocused();
});

test('on a phone the transit-only map still has its legend', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only');
  await allModes(page);
  await plan(page, 'Bellecour', 'Croix-Rousse', 'En fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté');
  await page.getByRole('button', { name: 'Voir sur la carte' }).click();
  await expect(page.locator('#map-pane .map-legend')).toContainText('Vers l’arrêt et depuis l’arrêt');
});

test('UX-015: the home screen greets the person and keeps only what helps', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Où allons-nous aujourd’hui ?');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  // Adam's review: no sunrise or sunset times, no example or "to test" invitation
  await expect(page.getByText(/Lever du soleil|Coucher du soleil|De Bellecour à la Croix-Rousse/)).toHaveCount(0);
  await axe(page);
});

test('the relief of the chosen route can be explored with the keyboard', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.locator('.route').getByRole('link', { name: 'Détails' }).click();
  const probe = page.getByRole('slider', { name: /Explorer le relief/ });
  await probe.focus();
  await page.keyboard.press('End');
  await expect(probe).toHaveAttribute('aria-valuetext', /^À .* m/);
  await expect(page.locator('.relief__readout')).toContainText('À ');
  await axe(page);
});

test('the comfort mark says what it rests on', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.locator('.route').getByRole('link', { name: 'Détails' }).click();
  await page.getByText('Confort, critère par critère').click();
  await expect(page.locator('.mark').first()).toHaveText(/(Confort selon vos réglages : \d+\/100, données \d+ % mesuré ou documenté|Non noté : données trop incertaines, \d+ %)/);
  // RTE-005 / TRUST-002: the plate never claims more than it knows
  await expect(page.locator('.comfort__note').first()).toHaveText(/^Données( trop incertaines)? : \d{1,3} % mesuré ou documenté/);
});

test('on a phone the menu is one button', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only');
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Mon profil' })).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Mon profil' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mon profil');
  await expect(page.getByRole('link', { name: 'Mon profil' })).toBeHidden();
});

/* ---------- Sprint 4: personal space, welcome, guidance, review, sources ---------- */

test('a first name greets the person and never changes the routes', async ({ page }) => {
  await page.goto('/#/profil');
  await page.getByLabel('Prénom ou pseudo').fill('Camille');
  await page.getByRole('button', { name: 'Enregistrer mon identité' }).click();
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bonjour Camille, où allons-nous aujourd’hui ?');
});

test('UX-018 / UX-019: the theme lives in Paramètres, follows the device by default, and is kept', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /thème/ })).toHaveCount(0);
  await page.goto('/#/parametres');
  await expect(page.getByRole('radio', { name: /^Automatique \(comme mon appareil\)/ })).toBeChecked();
  await page.getByRole('radio', { name: 'Sombre' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

/** A real first visit: the « returning visitor » set by offline() is removed once, before the first page. */
async function firstVisit(page: Page) {
  await page.addInitScript("if (!sessionStorage.getItem('ttc-test-first')) { sessionStorage.setItem('ttc-test-first', '1'); localStorage.removeItem('ttc:personal'); }");
}

test('a returning guest is greeted with « Bon retour » and chooses: continue as a guest, create an account or redo the settings (Adam 24/12)', async ({ page }) => {
  // offline() marks the welcome as seen; this visit is a new one
  await page.addInitScript("if (!sessionStorage.getItem('ttc-test-rw')) { sessionStorage.setItem('ttc-test-rw', '1'); sessionStorage.removeItem('ttc:welcomed'); }");
  await page.goto('/');
  await expect(page.locator('#launch-greet')).toHaveText('Bon retour');
  await expect(page).toHaveURL(/#\/bienvenue$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bon retour sur Ton Trajet Confort');
  await expect(page.getByRole('button', { name: /^Créer un compte/ })).toBeVisible();
  // the test visitor skipped the questions earlier: nothing claims settings that were never made
  await expect(page.getByText('Content de vous revoir. Comment voulez-vous continuer ?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Régler le site selon mes besoins' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: /^Continuer en invité/ }).click();
  await expect(page).toHaveURL(/#\/$/);
  // the planner, with the settings kept, and the welcome is not offered again during this visit
  await page.goto('/#/');
  await expect(page).toHaveURL(/#\/$/);
  expect(await page.evaluate(() => sessionStorage.getItem('ttc:welcomed'))).toBe('1');
});

test('a returning guest who creates an account is guided through the profile, one question at a time', async ({ page }) => {
  await page.addInitScript("if (!sessionStorage.getItem('ttc-test-rw')) { sessionStorage.setItem('ttc-test-rw', '1'); sessionStorage.removeItem('ttc:welcomed'); }");
  await page.goto('/');
  await page.getByRole('button', { name: /^Créer un compte/ }).click();
  await expect(page).toHaveURL(/#\/bienvenue\/situation$/);
  await expect(page.getByText(/Question 1 sur/)).toBeVisible();
});

test('PERS-006: a first visit greets, then asks one question per screen and shows what it deduces in the corner', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  await expect(page.locator('#launch-greet')).toHaveText('Bienvenue');
  await expect(page).toHaveURL(/#\/bienvenue$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bienvenue sur Ton Trajet Confort');
  await axe(page);
  await page.getByRole('button', { name: /^Continuer en invité/ }).click();
  await expect(page).toHaveURL(/#\/bienvenue\/situation$/);
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  // the answer moves on by itself; the deductions stay visible and changeable in the corner
  await expect(page).toHaveURL(/#\/bienvenue\/besoins$/);
  const corner = page.getByRole('complementary', { name: 'Ce que nous avons compris' });
  await expect(corner).toContainText('En fauteuil roulant');
  await expect(corner).toContainText('aucune marche');
  await expect(corner).toContainText('5 % au plus');
  await expect(page.getByRole('button', { name: /Éviter les escaliers/ })).toHaveAttribute('aria-disabled', 'true');
  await axe(page);
  const benches = page.getByRole('button', { name: 'Des bancs pour faire une pause' });
  await benches.click();
  await expect(benches).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('À quel rythme vous déplacez-vous ?');
  await page.getByRole('button', { name: 'Continuer' }).click();
  // nothing saved before the last button
  expect(await page.evaluate(() => localStorage.getItem('ttc:personal'))).toBeNull();
  await page.getByRole('button', { name: 'Chercher un trajet' }).click();
  await expect(page.getByText(/Toujours appliqué : en fauteuil roulant/)).toBeVisible();
});

test('PERS-006: the browser back button goes back one question', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^Je me fatigue vite/ }).click();
  await expect(page).toHaveURL(/besoins$/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quelle est votre situation ?');
  await expect(page.getByRole('button', { name: /^Je me fatigue vite/ })).toContainText('Votre réponse actuelle');
});

test('R-004: « Passer » after choosing a wheelchair keeps the limits and says so', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await page.getByRole('button', { name: 'Garder ces réponses et chercher un trajet' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Vos réponses sont gardées' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ttc:personal') ?? '{}'));
  expect(saved.rolling).toBe(true);
  expect(saved.constraints.stairs).toBe('forbid');
  await expect(page.getByText(/Toujours appliqué : en fauteuil roulant/)).toBeVisible();
});

test('R-004: a reload in the middle of the welcome keeps the answers given', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await expect(page).toHaveURL(/besoins$/);
  await page.reload();
  const corner = page.getByRole('complementary', { name: 'Ce que nous avons compris' });
  await expect(corner).toContainText('En fauteuil roulant');
  await expect(corner).toContainText('aucune marche');
  // still nothing saved for good before the last button (the test harness itself marks a reload as a returning visit)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ttc:personal') ?? '{}').rolling)).toBeFalsy();
});

test('R-004: a slope limit can be erased and typed again, and a stricter mode says it wins', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await page.getByRole('button', { name: 'Modifier ces limites' }).click();
  const slope = page.getByLabel('Pente maximale en %, montée et descente');
  await slope.click();
  await slope.press('End');
  await slope.press('Backspace');
  await slope.pressSequentially('8');
  await slope.press('Tab');
  await expect(slope).toHaveValue('8');
  await expect(page.getByRole('complementary', { name: 'Ce que nous avons compris' })).toContainText('le plus prudent l’emporte');
});

test('R-004 tour 3: leaving the welcome by the logo keeps a wheelchair chosen at question 1', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await expect(page).toHaveTitle(/^Question 2 sur 4/);
  await page.locator('a.wordmark').click();
  await expect(page.getByRole('status').filter({ hasText: 'Vos réponses sont gardées' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ttc:personal') ?? '{}'));
  expect(saved.rolling).toBe(true);
  expect(saved.constraints.stairs).toBe('forbid');
});

test('R-004 tour 3: the home says the stricter slope that applies, not the one typed', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await page.getByRole('button', { name: 'Modifier ces limites' }).click();
  const slope = page.getByLabel('Pente maximale en %, montée et descente');
  await slope.fill('8');
  await slope.press('Tab');
  await page.getByRole('button', { name: 'Garder ces réponses et chercher un trajet' }).click();
  await expect(page.locator('.trip-needs')).toContainText('applique une pente de 5\u00a0% au plus, plus prudent');
});

test('R-004 tour 3: with large text on a small phone the confirmation never covers the search button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await firstVisit(page);
  await page.addInitScript(() => localStorage.setItem('ttc:textScale', '2'));
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await page.getByRole('button', { name: 'Garder ces réponses et chercher un trajet' }).click();
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  for (const y of [0, 300]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const a = await toast.boundingBox();
    const b = await page.getByRole('button', { name: 'Trouver mon trajet' }).boundingBox();
    expect(a && b && (a.y + a.height <= b.y || b.y + b.height <= a.y)).toBeTruthy();
  }
});

test('R-004: a reload during step-by-step guidance offers to resume at the same step', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.locator('.route').first().getByRole('link', { name: 'Suivre le trajet' }).click();
  await page.getByRole('button', { name: /sans GPS|étapes/i }).first().click();
  await page.getByRole('button', { name: 'Étape suivante' }).click();
  await expect(page.getByText(/^Étape 2 sur/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre le guidage' }).click();
  await expect(page.getByText(/^Étape 2 sur/)).toBeVisible({ timeout: 30_000 });
});

test('the account path ends with a demonstration account, and the next visit says « Bon retour »', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue');
  await page.getByRole('button', { name: /^Créer un compte/ }).click();
  await page.getByRole('button', { name: 'Passer cette question' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Créez votre compte');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('alert')).toContainText('pseudo');
  await page.getByLabel(/Pseudo/).fill('Camille');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bonjour Camille, où allons-nous aujourd’hui ?');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ttc:demoAccount') ?? 'null')?.pseudo)).toBe('Camille');
  // a new visit (new tab): the opening greets the person back
  const next = await page.context().newPage();
  await next.goto('/');
  await expect(next.locator('#launch-greet')).toHaveText('Bon retour, Camille');
  await expect(next).not.toHaveURL(/bienvenue/);
});

test('PERS-006: the first visit can be skipped, and it does not come back', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#\/bienvenue$/);
  await page.getByRole('button', { name: 'Chercher un trajet tout de suite' }).click();
  await expect(page.getByText('Toujours appliqué')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Où allons-nous aujourd’hui ?');
});

test('the season assumption is said beside the form and can be turned off', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+01:00'));
  await page.goto('/');
  const note = page.getByRole('group', { name: 'Saison' });
  await expect(note).toContainText('Hiver');
  await note.getByRole('button', { name: 'Ne pas tenir compte de la saison' }).click();
  await expect(note).toContainText('ne tiennent pas compte de la saison');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ttc:personal') ?? '{}').seasonal)).toBe(false);
});

test('R-004: in summer the season note says how shade weighs, with no button that would change nothing', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-07-15T15:00:00+02:00'));
  await page.goto('/');
  const note = page.getByRole('group', { name: 'Saison' });
  await expect(note).toContainText('l’ombre des arbres pèse davantage');
  await expect(note.getByRole('button')).toHaveCount(0);
});

test('a demonstration account stays on the device and says so', async ({ page }) => {
  await page.goto('/#/compte');
  await page.getByRole('button', { name: 'Créer mon compte de démonstration' }).click();
  await expect(page.getByRole('alert')).toContainText('pseudo');
  await page.getByLabel('Pseudo').fill('Camille');
  await page.getByRole('button', { name: 'Créer mon compte de démonstration' }).click();
  await expect(page.getByRole('heading', { name: /Bonjour Camille/ })).toContainText('Démonstration');
  await expect(page.getByText(/rien n’est envoyé/)).toBeVisible();
  await axe(page);
});

test('the base map can be changed without losing the routes', async ({ page }, info) => {
  await plan(page, 'Bellecour', 'Terreaux');
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Voir sur la carte' }).click();
  await page.getByRole('button', { name: /^Fond :/ }).first().click();
  await page.getByRole('radio', { name: 'Vue aérienne' }).check();
  await expect(page.getByRole('button', { name: 'Fond : Vue aérienne' }).first()).toBeVisible();
  await expect(page.locator('.route')).not.toHaveCount(0);
});

async function startGuidance(page: Page, at: { latitude: number; longitude: number }) {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ ...at, accuracy: 10 });
  await plan(page, 'Bellecour', 'Terreaux');
  await page.locator('.route').first().getByRole('link', { name: 'Suivre le trajet' }).click();
  await page.getByRole('button', { name: 'Démarrer le guidage' }).click();
}

test('guidance near the start runs, and ending it takes two actions without counting the walk', async ({ page }) => {
  await startGuidance(page, { latitude: 45.7578, longitude: 4.832 });
  await expect(page.locator('.instruction')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Terminer le trajet' }).click();
  await page.getByRole('button', { name: 'Oui, terminer' }).click();
  await expect(page.getByRole('heading', { name: 'Trajet arrêté' })).toBeVisible();
  await expect(page.getByText('n’entre pas dans le calcul de votre rythme')).toBeVisible();
  await expect(page.getByText('Vous voilà à destination')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __vibrations: number }).__vibrations)).toBe(0);
  await axe(page);
});

test('guidance far from the start asks what to do first', async ({ page }) => {
  await startGuidance(page, { latitude: 45.771, longitude: 4.86 });
  await expect(page.getByRole('heading', { name: 'Vous êtes loin du départ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Recalculer depuis ma position' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Suivre les étapes sans GPS' })).toBeVisible();
  await page.getByRole('button', { name: 'Suivre les étapes sans GPS' }).click();
  await expect(page.getByText(/Étape 1 sur/)).toBeVisible();
  // GUIDE-001: focus lands on the current step, not on the page body
  await expect(page.locator('.instruction')).toBeFocused();
  // GUIDE-002: the live region holds the step number with the instruction
  await expect(page.locator('.instruction[aria-live="polite"]')).toContainText(/Étape 1 sur/);
  await axe(page);
});

test('guidance outside the covered area offers the steps only', async ({ page }) => {
  await startGuidance(page, { latitude: 48.85, longitude: 2.35 });
  await expect(page.getByRole('heading', { name: 'Vous êtes hors de la zone couverte' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Utiliser ma position/ })).toHaveCount(0);
});

test('a trip planned for later asks before guiding', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', 'Bellecour');
  await pick(page, 'Arrivée', 'Terreaux');
  await page.locator('[aria-controls="when-box"]').click();
  await page.getByRole('radio', { name: 'Partir à' }).check();
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  await page.getByLabel('Date').fill(tomorrow);
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN, { timeout: 30_000 });
  await page.locator('.route').first().getByRole('link', { name: 'Suivre le trajet' }).click();
  await page.getByRole('button', { name: 'Démarrer le guidage' }).click();
  await expect(page.getByRole('heading', { name: 'Ce trajet est prévu plus tard' })).toBeVisible();
  for (const name of ['Partir maintenant', 'Conserver le trajet prévu']) await expect(page.getByRole('button', { name })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Modifier l’heure' })).toBeVisible();
});

test('§12: leaving now recalculates and keeps guiding the route of the same kind, and says what changed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', 'Bellecour');
  await pick(page, 'Arrivée', 'Croix-Rousse');
  await page.locator('[aria-controls="when-box"]').click();
  await page.getByRole('radio', { name: 'Partir à' }).check();
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  await page.getByLabel('Date').fill(tomorrow);
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN, { timeout: 30_000 });
  const chosen = page.locator('.route').last();
  const title = (await chosen.locator('.route__title').innerText()).trim();
  await chosen.getByRole('link', { name: 'Suivre le trajet' }).click();
  await page.getByRole('button', { name: 'Démarrer le guidage' }).click();
  await page.getByRole('button', { name: 'Partir maintenant' }).click();
  const said = page.getByRole('status').filter({ hasText: 'Trajet recalculé' }).first();
  await expect(said).toBeVisible({ timeout: 30_000 });
  const message = await said.innerText();
  const guided = (await page.locator('.guide__title').innerText()).trim();
  // the same kind of route, or a sentence that says it is no longer offered
  if (message.includes('n’est plus proposé')) expect(message).toContain(title);
  else expect(guided).toContain(title);
});

test('a review needs only the stars and says where it is kept', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.goto('/#/avis/0');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Avis sur le trajet');
  await page.getByRole('button', { name: 'Enregistrer mon avis' }).click();
  await expect(page.getByRole('alert')).toContainText('étoiles');
  await page.locator('label.star').nth(3).click();
  await page.getByRole('button', { name: 'Enregistrer mon avis' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'sur cet appareil' }).first()).toBeVisible();
});

test('the sources page states when each source was checked', async ({ page }) => {
  await page.goto('/#/sources');
  await expect(page.locator('.source').first()).toBeVisible();
  await expect(page.locator('.source__status').first()).toContainText(/Vérifiée|Pas encore vérifiée|échec/);
  await expect(page.getByText('Méthode de calcul détaillée')).toBeVisible();
});

test('arrow keys move through the modes without closing the list', async ({ page }) => {
  await page.goto('./');
  await page.locator('[aria-controls="mode-box"]').click();
  const first = page.locator('#mode-box input[type="radio"]').first();
  await first.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#mode-box')).toBeVisible();
});

test('the wheelchair need fills in the matching limits and never allows steps', async ({ page }) => {
  await page.goto('/#/profil');
  await page.getByRole('checkbox', { name: 'Je me déplace en fauteuil roulant' }).check();
  await expect(page.getByRole('radio', { name: 'Impossible pour moi' }).first()).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Pas de problème' }).first()).toBeDisabled();
  await expect(page.getByLabel('Pente maximale en %')).toHaveValue('5');
  await page.getByRole('button', { name: 'Enregistrer mes besoins' }).click();
  await page.goto('/#/');
  await expect(page.getByText(/Toujours appliqué : en fauteuil roulant, sans escaliers/)).toBeVisible();
});

test('leaving a running guidance asks first', async ({ page }) => {
  await startGuidance(page, { latitude: 45.7578, longitude: 4.832 });
  await expect(page.locator('.instruction')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: 'Revenir aux trajets' }).click();
  await expect(page.getByRole('link', { name: 'Oui, arrêter le guidage et revenir aux trajets' })).toBeVisible();
  await page.getByRole('button', { name: 'Continuer le guidage' }).click();
  await expect(page.locator('.instruction')).toBeVisible();
});

/* ---------- regression tests from persona findings (docs/quality/issue-register.json) ---------- */

test('ACC-001: the actions are unambiguous, and the option buttons say what they change', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /modifier l’heure de départ$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /modifier le mode$/ })).toBeVisible();
  await plan(page, 'Bellecour', 'Croix-Rousse');
  // one route shown: one « Suivre le trajet », and « Détails » is described by the route's name
  await expect(page.locator('.results').getByRole('link', { name: 'Suivre le trajet' })).toHaveCount(1);
  const title = (await page.locator('.route__title').innerText()).trim();
  await expect(page.locator('.route').getByRole('link', { name: 'Détails' })).toHaveAccessibleDescription(title);
  // the other routes each name themselves in their button
  if (await openOthers(page)) {
    const choose = await page.getByRole('button', { name: /^Choisir ce trajet : / }).evaluateAll((els) => els.map((e) => e.textContent?.trim()));
    expect(new Set(choose).size).toBe(choose.length);
  }
});

test('ACC-002 / TRUST-001: a card says what its points to check are, without reading the "!" glyph', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse');
  const marks = page.locator('.route .mark--warn');
  test.skip((await marks.count()) === 0, 'no route with a point to check in today’s data');
  for (const text of await marks.allInnerTexts()) expect(text).toMatch(/à vérifier : \p{L}/u);
  expect(await marks.first().ariaSnapshot()).not.toContain('!');
});

/* ---------- Saint-Jean → Fourvière (lot R-002) ---------- */

test('the route card says where the climb and the steps are', async ({ page }) => {
  await plan(page, 'Saint-Jean', 'Fourvière');
  await expect(page.locator('#results-title')).toHaveText(ROUTE_SHOWN);
  await expect(page.locator('.route__relief').first()).toContainText(/Montée de \d+ m/);
  await axe(page);
});

test('a one-off tiredness says what it changed, and the form stays open for a second box', async ({ page }) => {
  await plan(page, 'Saint-Jean', 'Fourvière');
  await editTrip(page);
  const today = page.locator('[aria-controls="today-box"]');
  if ((await today.getAttribute('aria-expanded')) !== 'true') await today.click();
  await page.getByRole('checkbox', { name: /Plus fatigué que d’habitude/ }).check();
  // the answer first, in one line; the reasons behind « Expliquer plus » (review R-002)
  await expect(page.getByText(/^Plus fatigué : (même chemin|chemin plus doux|autre chemin)/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Votre profil n’a pas changé/)).toBeHidden();
  await page.getByRole('button', { name: 'Expliquer plus' }).click();
  await expect(page.getByText(/Pour ce trajet seulement \(plus fatigué\)/)).toBeVisible();
  await expect(page.getByText(/Votre profil n’a pas changé/)).toBeVisible();
  await axe(page);
  // the automatic re-run must not fold the form: the next box is still there to tick
  await page.getByRole('checkbox', { name: /Besoin de pauses/ }).check();
  await expect(page.getByText(/^Plus fatigué, besoin de pauses : /)).toBeVisible({ timeout: 30_000 });
});

test('loosening a wheelchair setting applies to this trip only, and can be put back', async ({ page }) => {
  await allModes(page);
  await plan(page, 'Saint-Jean', 'Fourvière', 'En fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté');
  await expect(page.getByText(/vaut pour ce trajet seulement/)).toBeVisible();
  const before = await page.evaluate(() => [localStorage.getItem('ttc:profiles'), localStorage.getItem('ttc:personal')]);
  await page.getByRole('button', { name: 'Accepter des pentes jusqu’à 8 %' }).click();
  const undo = page.getByRole('button', { name: 'Remettre le réglage d’avant' });
  await expect(undo).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/pentes jusqu’à 8 %/).first()).toBeVisible();
  // Adam's choice (review R-002): the saved profile and needs never change
  expect(await page.evaluate(() => [localStorage.getItem('ttc:profiles'), localStorage.getItem('ttc:personal')])).toEqual(before);
  await axe(page);
  await undo.click();
  await expect(page.getByRole('button', { name: 'Accepter des pentes jusqu’à 8 %' })).toBeVisible({ timeout: 30_000 });
  await expect(undo).toBeHidden();
});

test('a limit loosened for one trip does not carry over to the next trip', async ({ page }) => {
  await allModes(page);
  await plan(page, 'Saint-Jean', 'Fourvière', 'En fauteuil roulant');
  await page.getByRole('button', { name: 'Accepter des pentes jusqu’à 8 %' }).click();
  await expect(page.getByRole('button', { name: 'Remettre le réglage d’avant' })).toBeVisible({ timeout: 30_000 });
  await editTrip(page);
  // the field already holds a place: wait for the new suggestion itself, not a stale list
  await page.getByRole('combobox', { name: 'Arrivée' }).fill('Croix-Rousse');
  await page.getByRole('option', { name: /Croix-Rousse/ }).first().click();
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Remettre le réglage d’avant' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Accepter des pentes jusqu’à 8 %' })).toBeVisible();
});

// ---- ronde du mercredi 30/12 ----

/** The browser's own text size at 200 % (Chrome's default font 32 px), not the site's setting. */
async function browserLargeText(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
}

test('ronde 30/12 (ACC-007): with the browser text at 200 % on a 320 px phone, the trip fields keep at least 250 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await browserLargeText(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-large-text', '');
  const box = await page.getByLabel('Départ', { exact: true }).boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(250);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('ronde 30/12 (DES-013): with large text on a 320 px phone, the confirmation stays until closed and nothing jumps', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await firstVisit(page);
  await page.addInitScript(() => localStorage.setItem('ttc:textScale', '2'));
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await page.getByRole('button', { name: 'Garder ces réponses et chercher un trajet' }).click();
  const field = page.getByLabel('Départ', { exact: true });
  await expect(page.locator('.toast')).toBeVisible();
  await field.scrollIntoViewIfNeeded();
  const before = (await field.boundingBox())!.y;
  await page.waitForTimeout(5600); // longer than the 5 s a message used to last
  await expect(page.locator('.toast')).toBeVisible();
  expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Fermer le message' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Vos réponses sont gardées' })).toHaveCount(0);
});

test('ronde 30/12 (TRUST-009): after « Effacer mes données » and the reload, the site keeps no key of its own', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux');
  await page.goto('/#/compte');
  await page.getByRole('button', { name: 'Effacer mes données de cet appareil' }).click();
  await page.getByRole('button', { name: /Confirmer/ }).click();
  await page.waitForEvent('load');
  await page.waitForTimeout(300);
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('ttc:')));
  // the only keys left are the two the test harness itself puts back on every page load (offline())
  expect(keys.filter((k) => k !== 'ttc:personal' && k !== 'ttc:welcomed')).toEqual([]);
  // and the reload did not replay the launch screen
  await expect(page.locator('#launch')).toHaveCount(0);
});

test('ronde 30/12 (ACC-005): after a reload, « Retour » then the browser back button never goes forward again', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/#/bienvenue/situation');
  await page.getByRole('button', { name: /^En fauteuil roulant/ }).click();
  await expect(page).toHaveTitle(/^Question 2 sur 4/);
  await page.getByRole('button', { name: /Continuer|Suivant/ }).first().click();
  await expect(page).toHaveTitle(/^Question 3 sur 4/);
  await page.reload();
  await expect(page).toHaveTitle(/^Question 3 sur 4/);
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveTitle(/^Question 2 sur 4/);
  await page.goBack();
  await expect(page).not.toHaveTitle(/^Question 3 sur 4/);
});
