import type { Page } from '@playwright/test';

/** Address search, weather and map tiles are answered locally so the tests run offline. */
export async function offline(page: Page, { firstVisit = false, returningWelcome = false }: { firstVisit?: boolean; returningWelcome?: boolean } = {}) {
  // a first visit opens the quick questions; most tests start from the planner, as a returning visitor
  if (!firstVisit) await page.addInitScript("if (!localStorage.getItem('ttc:personal')) localStorage.setItem('ttc:personal', JSON.stringify({ onboarding: 'skipped' }))");
  // the returning-guest welcome is tested on its own: other tests start from the planner
  if (!firstVisit && !returningWelcome) await page.addInitScript("sessionStorage.setItem('ttc:welcomed', '1')");
  await page.route('https://data.geopf.fr/geocodage/**', (route) => {
    const text = new URL(route.request().url()).searchParams.get('text') ?? '';
    const places: Record<string, [number, number, string]> = {
      bellecour: [4.832, 45.7578, 'Place Bellecour'],
      terreaux: [4.8341, 45.7672, 'Place des Terreaux'],
      'croix-rousse': [4.832491, 45.775546, 'Place de la Croix-Rousse'],
      // Saint-Jean → Fourvière: the review task of the master brief (§99, §105)
      'saint-jean': [4.827, 45.7608, 'Place Saint-Jean'],
      fourvi: [4.8226, 45.7623, 'Place de Fourvière'],
    };
    const zip = (name: string) => (/Saint-Jean|Fourvière/.test(name) ? '69005' : '69001');
    const hit = Object.entries(places).find(([k]) => text.toLowerCase().includes(k));
    const results = hit ? [{ x: hit[1][0], y: hit[1][1], fulltext: `${hit[1][2]}, ${zip(hit[1][2])} Lyon`, kind: 'street', city: 'Lyon', zipcode: zip(hit[1][2]) }] : [];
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
