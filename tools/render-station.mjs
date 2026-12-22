// Run with the local Vite server running. Export once, never render a canvas per card.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5173/src/components/station/model.js');
  for (const kind of ['station','memory','terminal','scope','radar','tape','keyboard','receiver']) {
    const data = await page.evaluate(async name => {
      const {createStudio} = await import('/src/components/station/model.js');
      const canvas = document.createElement('canvas');
      const studio = createStudio(canvas,name);
      if (name === 'station') studio.size(1260,1050);
      else studio.size(680,510);
      studio.render();
      const image = canvas.toDataURL('image/webp',.94);
      studio.dispose();
      return image.split(',')[1];
    },kind);
    await writeFile('public/assets/station/'+kind+'.webp',Buffer.from(data,'base64'));
  }
} finally {
  await browser.close();
}
