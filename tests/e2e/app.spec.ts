import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** Address search, weather and map tiles are answered locally so the tests run offline. */
async function offline(page: Page) {
  await page.route('https://data.geopf.fr/geocodage/**', (route) => {
    const text = new URL(route.request().url()).searchParams.get('text') ?? '';
    const places: Record<string, [number, number, string]> = {
      bellecour: [4.832, 45.7578, 'Place Bellecour'],
      terreaux: [4.8341, 45.7672, 'Place des Terreaux'],
      'croix-rousse': [4.832491, 45.775546, 'Place de la Croix-Rousse'],
    };
    const hit = Object.entries(places).find(([k]) => text.toLowerCase().includes(k));
    const results = hit ? [{ x: hit[1][0], y: hit[1][1], fulltext: `${hit[1][2]}, 69001 Lyon`, kind: 'street', city: 'Lyon', zipcode: '69001' }] : [];
    return route.fulfill({ json: { results } });
  });
  await page.route('https://api.open-meteo.com/**', (route) => {
    const now = Date.now();
    const time = Array.from({ length: 48 }, (_, i) => new Date(now - 3600_000 + i * 3600_000).toISOString().slice(0, 13) + ':00');
    const fill = (v: number) => time.map(() => v);
    return route.fulfill({
      json: { hourly: { time, temperature_2m: fill(14), apparent_temperature: fill(13), precipitation: fill(0), precipitation_probability: fill(5), wind_speed_10m: fill(8), weather_code: fill(1) } },
    });
  });
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
}

async function pick(page: Page, label: string, text: string) {
  await page.getByRole('combobox', { name: label }).fill(text);
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
}

async function plan(page: Page, from: string, to: string, profile: string) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', from);
  await pick(page, 'Arrivée', to);
  await page.getByRole('radio', { name: profile, exact: true }).check();
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toBeVisible({ timeout: 30_000 });
}

async function axe(page: Page) {
  // contrast is judged at rest: let entrance animations finish first
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('.maplibregl-canvas').analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => offline(page));

test('an everyday walk gives explained routes', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux', 'Quotidien');
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/);
  await expect(page.getByRole('button', { name: 'Le plus adapté à vous' })).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: 'Pourquoi ce trajet ?' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pourquoi');
  await axe(page);
});

test('a wheelchair trip up the Croix-Rousse falls back to accessible transport', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse', 'Fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté');
  await expect(page.getByRole('heading', { name: 'En transports en commun accessibles' })).toBeVisible();
  await axe(page);
});

for (const path of ['profil', 'signaler', 'compte', 'methode']) {
  test(`page ${path} passes the automatic accessibility checks`, async ({ page }) => {
    await page.goto(`/#/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await axe(page);
  });
}

test('text at 200 % keeps every page usable without horizontal scrolling', async ({ page }) => {
  await page.goto('/#/profil');
  await page.getByRole('radio', { name: 'Double' }).check();
  for (const path of ['', 'profil', 'methode']) {
    await page.goto(`/#/${path}`);
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `page ${path || 'accueil'}`).toBeLessThanOrEqual(1);
  }
});

test('profile settings are saved on the device', async ({ page }) => {
  await page.goto('/#/profil');
  await page.getByRole('radio', { name: 'Personnalisé' }).check();
  await page.getByRole('group', { name: 'Les escaliers et les marches' }).getByRole('radio', { name: 'Impossible pour moi' }).check();
  await page.getByRole('button', { name: 'Enregistrer le profil' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'enregistré' }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Les escaliers et les marches' }).getByRole('radio', { name: 'Impossible pour moi' })).toBeChecked();
});

/* ---------- v1.1 ---------- */

test('an empty search moves focus to the field to fill and links the error', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  const from = page.getByRole('combobox', { name: 'Départ' });
  await expect(from).toBeFocused();
  await expect(from).toHaveAttribute('aria-invalid', 'true');
  await expect(from).toHaveAccessibleDescription(/Choisissez un point de départ/);
});

test('typed addresses are used even when no suggestion was picked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('combobox', { name: 'Départ' }).fill('Bellecour');
  await page.getByRole('combobox', { name: 'Arrivée' }).fill('Terreaux');
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/, { timeout: 30_000 });
  await expect(page.getByRole('combobox', { name: 'Départ' })).toHaveValue('Place Bellecour');
});

test('changing profile updates the routes without searching again', async ({ page }) => {
  await plan(page, 'Bellecour', 'Croix-Rousse', 'Quotidien');
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/);
  await page.getByRole('radio', { name: 'Fauteuil roulant', exact: true }).check();
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté', { timeout: 30_000 });
});

test('a reload shows the same trip again', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux', 'Quotidien');
  await page.reload();
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/, { timeout: 30_000 });
  await expect(page.getByRole('combobox', { name: 'Arrivée' })).toHaveValue('Place des Terreaux');
});

test('a time already past is refused with a way to leave now', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Trouver mon trajet' })).toBeEnabled({ timeout: 30_000 });
  await pick(page, 'Départ', 'Bellecour');
  await pick(page, 'Arrivée', 'Terreaux');
  await page.getByRole('radio', { name: 'Partir à' }).check();
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  await page.getByLabel('Date').fill(yesterday);
  await page.getByRole('button', { name: 'Trouver mon trajet' }).click();
  await expect(page.getByRole('alert')).toContainText('déjà passée');
  await page.getByRole('button', { name: 'Partir maintenant' }).click();
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/, { timeout: 30_000 });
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
  await plan(page, 'Bellecour', 'Terreaux', 'Quotidien');
  const open = page.getByRole('button', { name: 'Voir les trajets sur la carte' });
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
  // the sheet switches routes and opens more detail from the keyboard
  const more = page.getByRole('button', { name: 'Plus de détails' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(page.getByRole('button', { name: 'Moins de détails' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#map-sheet-more').getByRole('link', { name: 'Démarrer le guidage' })).toBeVisible();
  await axe(page);
  await back.click();
  await expect(open).toBeFocused();
});

test('on a phone the transit-only map still has its legend', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only');
  await plan(page, 'Bellecour', 'Croix-Rousse', 'Fauteuil roulant');
  await expect(page.locator('#results-title')).toHaveText('Pas de trajet à pied adapté');
  await page.getByRole('button', { name: 'Voir les trajets sur la carte' }).click();
  await expect(page.locator('#map-pane .map-legend')).toContainText('Marche vers et depuis l’arrêt');
});

test('the first visit offers a real example trip', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Votre ville, à votre rythme.' })).toBeVisible();
  const example = page.getByRole('button', { name: /Essayer un exemple/ });
  await expect(example).toBeEnabled({ timeout: 30_000 });
  await example.click();
  await expect(page.locator('#results-title')).toHaveText(/trajets? proposés?/, { timeout: 30_000 });
  await expect(page.getByRole('combobox', { name: 'Départ' })).toHaveValue('Place Bellecour');
  await expect(page.getByRole('combobox', { name: 'Arrivée' })).toHaveValue('Place de la Croix-Rousse');
});

test('the relief of the chosen route can be explored with the keyboard', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux', 'Quotidien');
  const probe = page.getByRole('slider', { name: /Explorer le relief/ });
  await probe.focus();
  await page.keyboard.press('End');
  await expect(probe).toHaveAttribute('aria-valuetext', /^À .* m/);
  await expect(page.locator('.relief__readout')).toContainText('À ');
  await axe(page);
});

test('the comfort score says what it rests on', async ({ page }) => {
  await plan(page, 'Bellecour', 'Terreaux', 'Quotidien');
  const first = page.locator('.route').first();
  await expect(first.locator('.comfort .visually-hidden')).toHaveText(/(Confort \d+ sur 100, calculé sur \d+ %|Pas de note de confort)/);
});

test('on a phone the menu is one button', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only');
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Mon profil' })).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Mon profil' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('profil');
  await expect(page.getByRole('link', { name: 'Mon profil' })).toBeHidden();
});
