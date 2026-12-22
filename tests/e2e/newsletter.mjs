import { createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

process.env.VITE_NEWSLETTER_ENABLED = 'true';
const baseURL = 'http://127.0.0.1:4198';
const server = await createServer({server:{host:'127.0.0.1',port:4198,strictPort:true,open:false}});
await server.listen();
let browser;
try {
  browser = await chromium.launch({channel:process.env.PATCHBAY_CHROME_CHANNEL});
  const page = await browser.newPage({baseURL,reducedMotion:'reduce',viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  const submissions = [];
  await page.route(baseURL+'/api/newsletter.php',route=>{
    const request = route.request();
    submissions.push(new URLSearchParams(request.postData()).get('EMAIL'));
    return route.fulfill({status:303,headers:{location:baseURL+'/blog/?subscription=pending#newsletter'}});
  });
  await page.goto('/blog/');
  await page.locator('.iw-subscribe').click();
  const input = page.getByLabel('Email address',{exact:true});
  const button = page.getByRole('button',{name:'Subscribe',exact:true});
  await input.fill('bad');
  await button.click();
  assert.ok(await input.evaluate(el=>!el.validity.valid));
  await input.fill('reader@example.test');
  await page.context().setOffline(true);
  await button.click();
  await page.getByText(/offline/).waitFor();
  assert.equal(submissions.length,0);
  await page.context().setOffline(false);
  await button.click();
  await page.getByText(/Check your inbox/).waitFor();
  assert.deepEqual(submissions,['reader@example.test']);
  await page.goto('/blog/?subscription=confirmed#newsletter');
  await page.getByText(/Subscription confirmed/).waitFor();
  assert.equal(await page.locator('#newsletter form').count(),0);
  console.log('PASS invalid email, offline retry, one submission, pending and confirmed redirects');
} finally {
  await browser?.close();
  await server.close();
}
