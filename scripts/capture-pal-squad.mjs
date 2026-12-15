import { chromium } from 'playwright';
import path from 'path';

const media = process.env.MEDIA;
if (!media) {
  console.error('MEDIA env required');
  process.exit(1);
}

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:54073';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1900 } });
await page.goto(`${base}/scripts/preview-pal-squad.html`, {
  waitUntil: 'networkidle',
  timeout: 60000,
});
await page.waitForTimeout(800);

const shots = [
  ['first-try', 'pal-squad-first-try.png'],
  ['streak-5', 'pal-squad-streak-5.png'],
  ['streak-10', 'pal-squad-streak-10.png'],
  ['meter-full', 'pal-squad-meter-full.png'],
];

for (const [id, name] of shots) {
  const el = await page.$(`#${id}`);
  await el.screenshot({ path: path.join(media, name) });
  console.log('saved', name);
}

await browser.close();
