import assert from 'node:assert/strict';
import test from 'node:test';
import services from '../../src/data/services.json' with { type: 'json' };
import { ORGANIZATION_ID, PERSON_ID } from '../../src/lib/content/urls.js';
import { engagementHref } from '../../src/patchbay/flightContent.js';
import { contactMailto, contactSchemaWithoutTelephone, contactTopics } from '../../src/patchbay/contactContent.js';

test('the first three Contact topics match their Hire engagement titles and slugs', () => {
  assert.deepEqual(
    contactTopics.slice(0, 3).map(({ title, slug }) => [title, `/contact/?topic=${slug}`]),
    services.engagements.slice(0, 3).map(({ title }) => [title, engagementHref(title)]),
  );
});

test('Contact draft links encode the visible draft and use CRLF line breaks', () => {
  assert.equal(contactMailto(services.email), `mailto:${services.email}`);

  for (const topic of contactTopics) {
    const mailto = new URL(contactMailto(services.email, topic));
    assert.equal(mailto.protocol, 'mailto:');
    assert.equal(mailto.pathname, services.email);
    assert.equal(mailto.searchParams.get('subject'), topic.subject);
    assert.equal(mailto.searchParams.get('body'), topic.body.replaceAll('\n', '\r\n'));
    assert.match(mailto.search, /%0D%0A/);
  }
});

test('Contact omits the shared Person and Organization numbers without rewriting other schemas', () => {
  const person = { '@id': PERSON_ID, '@type': 'Person', name: 'Abrar', telephone: 'private' };
  const organization = { '@id': ORGANIZATION_ID, '@type': 'Organization', telephone: 'private',
    contactPoint: { '@type': 'ContactPoint', email: services.email, telephone: 'private' } };
  const service = JSON.stringify({ '@type': 'ProfessionalService', telephone: 'published' });
  assert.deepEqual(JSON.parse(contactSchemaWithoutTelephone(JSON.stringify(person))),
    { '@id': PERSON_ID, '@type': 'Person', name: 'Abrar' });
  assert.deepEqual(JSON.parse(contactSchemaWithoutTelephone(JSON.stringify(organization))),
    { '@id': ORGANIZATION_ID, '@type': 'Organization', contactPoint: { '@type': 'ContactPoint', email: services.email } });
  assert.equal(contactSchemaWithoutTelephone(service), service);
});
