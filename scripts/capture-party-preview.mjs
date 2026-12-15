import { chromium } from 'playwright';
import path from 'path';

const media = process.env.MEDIA;
if (!media) {
  console.error('MEDIA env required');
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 3200 } });
await page.goto('http://127.0.0.1:8765/scripts/preview-party-arcade.html', {
  waitUntil: 'networkidle',
  timeout: 60000,
});
await page.waitForTimeout(3500);

const shots = [
  ['phone10', 'layout-10cards-phone.png'],
  ['ipad10', 'layout-10cards-ipad.png'],
];

for (const [id, name] of shots) {
  const el = await page.$(`#${id}`);
  await el.screenshot({ path: path.join(media, name) });
  console.log('saved', name);
}

// Mid-frame Lottie audit strip
const audit = await page.$('#audit');
await audit.screenshot({ path: path.join(media, 'lottie-midframe-audit.png') });
console.log('saved lottie-midframe-audit.png');

await page.screenshot({
  path: path.join(media, 'party-arcade-layout-audit-full.png'),
  fullPage: true,
});
console.log('saved party-arcade-layout-audit-full.png');
await browser.close();
