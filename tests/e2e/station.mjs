import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import index from '../../src/generated/blog-index.json' with {type:'json'};

const server = await preview({preview:{host:'127.0.0.1',port:4197,strictPort:true}});
const baseURL = 'http://127.0.0.1:4197';
const article = '/blog/cokv-multi-agent-serving-kv-page-ownership/';
const errors = [];
let browser;
try {
  browser = await chromium.launch({channel:process.env.PATCHBAY_CHROME_CHANNEL, args:['--enable-unsafe-swiftshader']});
  const makePage = async options=>{
    const page = await browser.newPage({baseURL,reducedMotion:'reduce',...options});
    page.on('pageerror',error=>errors.push(String(error)));
    page.setDefaultTimeout(6500);
    return page;
  };
  const page = await makePage();
  await page.addInitScript(()=>{
    window.metrics = {lcp:0,cls:0};
    new PerformanceObserver(list=>{
      for(const item of list.getEntries()) if(!item.hadRecentInput) window.metrics.cls+=item.value;
    }).observe({type:'layout-shift',buffered:true});
    new PerformanceObserver(list=>{
      for(const item of list.getEntries()) window.metrics.lcp=item.startTime;
    }).observe({type:'largest-contentful-paint',buffered:true});
  });
  for (const [width,height] of [[360,800],[390,844],[768,1024],[1024,768],[1440,900],[1235,861]]) {
    await page.setViewportSize({width,height});
    for(const path of ['/blog/',article]){
      await page.goto(path);
      await page.locator(path===article?'.reader-controls':'.desk-search').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(350);
      const result = await page.evaluate(()=>{
        const primary = document.querySelector('.desk-search,.reader-content p');
        return {overflow:document.documentElement.scrollWidth-innerWidth,
          top:Math.round(primary.getBoundingClientRect().top),
          resources:performance.getEntriesByType('resource').filter(x=>x.name.includes('vendor-three')).length,
          ...window.metrics};
      });
      console.log(path===article?'article':'index',width,result);
      assert.equal(result.overflow,0);
      assert.ok(result.cls<0.1);
      assert.equal(result.resources,0);
      if(width===1235) assert.ok(result.top < height-60);
    }
  }
  await page.getByRole('button',{name:'Expand article diagram'}).click();
  await page.getByText('Zoom in',{exact:true}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('radio',{name:'Developer mode'}).click();
  await page.locator('.katex').first().waitFor();
  await page.getByRole('button',{name:'Bookmark this article'}).click();
  await page.getByRole('button',{name:'Remove bookmark'}).waitFor();
  await page.locator('.iw-listen summary').click();
  await page.locator('.narrator').waitFor();
  await page.locator('.iw-listen summary').click();
  await page.locator('.reader-contents a[href*="1-why"]').click();
  await page.reload();
  await page.locator('.reader-controls').waitFor();
  await page.waitForFunction(()=>document.getElementById(location.hash.slice(1))?.getBoundingClientRect().top < 155 && scrollY>0);
  await page.locator('.iw-subscribe').click();
  await page.waitForFunction(()=>document.querySelector('#newsletter').getBoundingClientRect().top<innerHeight);
  await page.goto('/blog/');
  await page.locator('.desk-search').waitFor();
  assert.equal(await page.locator('.desk-entry').count(),index.posts.length);
  await page.keyboard.press('/');
  assert.equal(await page.getByRole('searchbox').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.type('CoKV');
  await page.locator('.desk-result').filter({hasText:'CoKV'}).waitFor();
  await page.getByRole('button',{name:'List',exact:true}).click();
  await page.locator('.desk-entry h3 a').first().click();
  await page.locator('.reader-controls').waitFor();
  await page.goBack();
  await page.locator('[data-view="list"]').waitFor();
  assert.equal(await page.getByRole('searchbox').inputValue(),'CoKV');
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button',{name:'Tech Tree',exact:true}).click();
  await page.locator('.desk-tree').waitFor();
  await page.getByRole('button',{name:'Gallery',exact:true}).click();
  await page.locator('.iw-cover button').first().click();
  await page.locator('.iw-cover[data-preview=true] img.iw-preview').waitFor();
  const motion = await makePage({reducedMotion:'no-preference'});
  await motion.goto('/blog/');
  await motion.locator('.iw-hero[data-playing=true]').waitFor();
  await motion.locator('[data-renderer=webgl]').waitFor();
  await motion.locator('.iw-hero[data-playing=false]').waitFor();
  await motion.getByRole('button',{name:'Older report'}).click();
  assert.equal(await motion.locator('.desk-feature-link').textContent().then(t=>t.trim()),index.posts[1].title);
  await motion.getByRole('button',{name:'Replay'}).click();
  await motion.keyboard.press('Escape');
  await motion.locator('.iw-hero[data-playing=false]').waitFor();
  await motion.reload();
  await motion.locator('.iw-hero[data-playing=false]').waitFor();
  // A scroll turn must pin, expose the collage and reverse without breaking the controls.
  for(const [width,height] of [[1235,861],[390,844]]) {
    await motion.setViewportSize({width,height});
    await motion.evaluate(()=>document.fonts.ready);
    const track = motion.locator('.iw-track');
    const distance = await track.evaluate(rail=>{
      const stage = rail.firstElementChild;
      return {pin:Math.max(0, stage.offsetHeight-innerHeight), span:rail.offsetHeight-stage.offsetHeight};
    });
    assert.ok(distance.span>0);
    await motion.evaluate(({pin,span})=>scrollTo(0,pin+span*.94),distance);
    await motion.locator('.iw-stage[data-archive=true]').waitFor();
    assert.ok(await motion.locator('.iw-stage').evaluate(stage=>
      Math.abs(stage.getBoundingClientRect().bottom-innerHeight)<2 && +stage.style.getPropertyValue('--iris')===1));
    await motion.evaluate(()=>scrollTo(0,0));
    await motion.locator('.iw-stage[data-archive=false]').waitFor();
    assert.equal(await motion.locator('.iw-hero').evaluate(el=>el.inert),false);
  }
  await motion.setViewportSize({width:1235,height:861});
  await motion.getByRole('button',{name:'Explore canvas'}).click();
  const map = motion.locator('dialog[open] .iw-panels');
  await map.waitFor();
  assert.equal(await map.locator('a').count(),index.posts.length);
  const origin = await map.evaluate(el=>el.scrollLeft);
  await motion.mouse.move(800,440);
  await motion.mouse.down();
  await motion.mouse.move(536,365,{steps:8});
  await motion.mouse.up();
  assert.ok(await map.evaluate(el=>el.scrollLeft)>origin+100);
  await motion.keyboard.press('Escape');
  await map.waitFor({state:'hidden'});
  await motion.locator('.iw-navigate a').click();
  await motion.waitForFunction(()=>document.querySelector('#articles').getBoundingClientRect().top<160);
  await motion.locator('.iw-cover a').first().click();
  await motion.locator('.iw-press .iw-figure').waitFor();
  await motion.evaluate(()=>scrollTo(0,1100));
  await motion.waitForFunction(()=>+document.querySelector('.article-progress').getAttribute('aria-valuenow')>0);
  await motion.getByRole('button',{name:/Use (dark|light) paper/}).click();
  await motion.locator('.patch-article[data-paper]').waitFor();
  const staticPage = await makePage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await staticPage.goto('/blog/');
  assert.equal(await staticPage.locator('.desk-entry').count(),index.posts.length);
  await staticPage.goto(article);
  await staticPage.locator('.section-eli5').first().waitFor();
  await staticPage.locator('.section-dev').first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS station, archive, reader, navigation, motion, fallback');
} finally {
  await browser?.close();
  await server.close();
}
