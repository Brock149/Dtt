import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const media = process.env.MEDIA;
if (!media) {
  console.error('MEDIA env required');
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 920, height: 2400 } });
await page.goto('http://127.0.0.1:8765/scripts/preview-party-arcade.html', {
  waitUntil: 'networkidle',
  timeout: 60000,
});
await page.waitForTimeout(2800);

const stages = ['s1', 's2', 's3', 's4', 's5'];
const names = [
  'party-arcade-first-try.png',
  'party-arcade-streak-5.png',
  'party-arcade-streak-10.png',
  'party-arcade-meter-full.png',
  'party-arcade-after-error.png',
];

for (let i = 0; i < stages.length; i++) {
  const el = await page.$(`#${stages[i]}`);
  await el.screenshot({ path: path.join(media, names[i]) });
  console.log('saved', names[i]);
}

await page.screenshot({
  path: path.join(media, 'party-arcade-all-stages.png'),
  fullPage: true,
});
console.log('saved party-arcade-all-stages.png');
await browser.close();
