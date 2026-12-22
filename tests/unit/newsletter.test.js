import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newsletterFeed } from '../../scripts/newsletter.mjs';
import { newsletterEndpoint } from '../../src/components/station/newsletterConfig.js';
import { coverFor } from '../../src/components/station/instruments.js';

const article = {
  date:'2026-12-15', title:'Cache & compute', description:'Test <description>', tags:['KV Cache'],
  slug:'cache', heroImage:'/diagram.png', sections:[
    {type:'eli5',content:'Read [this](/blog/cache/)'},
    {type:'dev',content:'## Full breakdown\n\n<script>bad()</script>\n\n```js\nconst flag = true\n```'},
    {type:'interactive',widgetType:'chart'},
  ]
};
const today = Date.parse('2026-12-17T08:00:00+05:30');
const feed = posts => newsletterFeed(posts,()=>'<table></table>',today);

test('newsletter includes both complete modes, absolute URLs, safe markup and widget fallbacks',()=>{
  const xml = feed([article]);
  for(const part of ['Cache &amp; compute','Plain language','Developer','Full breakdown','https://abrarakhunji.com/diagram.png',
    'https://abrarakhunji.com/blog/cache/', 'const flag = true','<table>','<content:encoded>']) assert.ok(xml.includes(part),part);
  assert.doesNotMatch(xml,/<script>/);
});
test('stable item identities, same-day publishing, no future entries or update resends',()=>{
  const newer = {...article,slug:'later',publishedAt:'2026-12-15T20:00:00+05:30'};
  const xml = feed([article,newer,{...article,slug:'future',date:'2026-12-18'}]);
  assert.ok(xml.indexOf('/later/') < xml.indexOf('/cache/'));
  assert.equal(xml.match(/<item>/g).length,2);
  assert.equal(feed([{...article,updated:'2026-12-16'}]),feed([article]));
  assert.doesNotMatch(feed([]),/<item>/);
});
test('signup requires explicit enablement and uses the local endpoint',()=>{
  assert.equal(newsletterEndpoint(), '');
  assert.equal(newsletterEndpoint('true'), '/api/newsletter.php');
  assert.equal(newsletterEndpoint('https://example.org'), '');
});
test('topic instruments are consistent across generated and client pages',()=>{
  assert.equal(coverFor(article).src,'/assets/station/memory.webp');
  assert.deepEqual(coverFor(article),coverFor({...article}));
});
