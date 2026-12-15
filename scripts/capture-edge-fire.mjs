import { chromium } from 'playwright';
import path from 'path';

const media = process.env.MEDIA;
if (!media) {
  console.error('MEDIA env required');
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1600 } });
await page.goto('http://127.0.0.1:8765/scripts/preview-edge-fire.html', {
  waitUntil: 'networkidle',
  timeout: 60000,
});
await page.waitForTimeout(2800);

for (const [id, name] of [
  ['s3', 'edge-fire-streak3.png'],
  ['s5', 'edge-fire-streak5.png'],
  ['s10', 'edge-fire-streak10.png'],
]) {
  const el = await page.$(`#${id}`);
  await el.screenshot({ path: path.join(media, name) });
  console.log('saved', name);
}

await browser.close();
