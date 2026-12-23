import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Pause, Play } from 'lucide-react';
import SEO from '../components/SEO';
import { PERSON_ID, LOCATIONS, absoluteUrl, hirePath } from '../lib/content/urls.js';
import data from '../data/services.json';
import { projects } from '../lib/projects';
import { ChapterDock } from '../patchbay/InnerSky';
import { Cloud, FlightRoute, FlightTakeoff, FoldStep } from '../patchbay/FlightSky';
import { engagementHref, enquiryHref, flightCopy, flightHeadline, flightSections, privateTechNote, processFolds, serviceProof } from '../patchbay/flightContent';
import { useFlightSections } from '../patchbay/useFlightSections';

function Heading({ id, title, line }) {
  return <header className="fly-heading">
    <h2 id={id} tabIndex={-1}>{title}</h2>
    {line && <p>{line}</p>}
  </header>;
}

function Service({ service }) {
  const { id, title, summary, outcomes, tech } = service;
  return <article className="fly-service" aria-labelledby={`flight-service-${id}`} data-fly-stop="">
    <div className="fly-service-copy">
      <h3 id={`flight-service-${id}`}>{title}</h3>
      <p className="fly-summary">{summary}</p>
      <ul className="fly-outcomes">{outcomes.map(outcome => <li key={outcome}>{outcome}</li>)}</ul>
      <p className="fly-tech">{tech.join(', ')}</p>
      {privateTechNote(service) && <p className="fly-tech">{privateTechNote(service)}</p>}
    </div>
    <i data-fly="" className="fly-mark" />
    <ul className="fly-proofs" aria-label={`Projects for ${title}`}>
      {serviceProof(service, projects).map(({ title: name, href, image }) => <li key={href}>
        <Link to={href}><img src={image} alt="" width="600" height="410" loading="lazy" decoding="async" /><span>{name}</span></Link>
      </li>)}
    </ul>
  </article>;
}

export default function Hire({ sky }) {
  const page = useRef(null);
  const dock = useFlightSections(page, sky.motion);
  const canonical = absoluteUrl(hirePath());

  const schemas = [{
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': `${canonical}#service`,
    name: 'Abrar Akhunji — AI/ML & Full-Stack Engineering',
    url: canonical,
    description: data.intro,
    provider: { '@id': PERSON_ID },
    areaServed: LOCATIONS.map((city) => ({ '@type': 'City', name: city })),
    availableLanguage: ['English', 'Hindi', 'Gujarati'],
    email: data.email,
    ...(data.telephone ? { telephone: data.telephone } : {}),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Engineering services',
      itemListElement: data.services.map((service) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: service.title,
          description: service.summary,
        },
      })),
    },
  }, {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: data.faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'Work with me', item: canonical },
    ],
  }];

  return (
  <main ref={page} className="patch-hire flight-page">
    <SEO
      title="Hire an AI/ML & Full-Stack Engineer in Ahmedabad | Abrar Akhunji"
      description="Hire Abrar Akhunji for AI/ML engineering, computer vision, LLM systems and full-stack product builds. Based in Ahmedabad, available in Gandhinagar, Bangalore and remotely."
      path={hirePath()}
      type="website"
      schema={schemas}
      keywords={[
        'hire AI engineer Ahmedabad',
        'computer vision engineer India',
        'LLM engineer Gandhinagar',
        'full-stack developer Bangalore',
        'AI consultant Ahmedabad',
      ]}
    />

    <FlightRoute page={page} motion={sky.motion} />

    <FlightTakeoff sky={sky}>
      <h1>{flightHeadline(data.headline).map((line, index) => <span key={line}>{index > 0 && ' '}{line}</span>)}</h1>
      <div className="fly-brief">
        <p>{data.intro}</p>
        <p className="fly-availability">{data.availability}</p>
        <div className="fly-actions">
          <Link className="fly-button fly-button-solid" to="/contact/">Start a conversation</Link>
          <Link className="fly-button" to="/work/">See selected work</Link>
        </div>
      </div>
    </FlightTakeoff>

    <section id="capabilities" className="fly-section fly-wrap" aria-labelledby="services-heading">
      <Heading id="services-heading" title="What I build" line={flightCopy.capabilities} />
      {data.services.map(service => <Service key={service.id} service={service} />)}
      <Cloud name="tower" className="fly-cloud fly-cloud-a" /><Cloud name="bank" className="fly-cloud fly-cloud-b" />
    </section>

    <section id="process" className="fly-section fly-wrap" aria-labelledby="process-heading">
      <Heading id="process-heading" title="How it runs" line={flightCopy.process} />
      <ol className="fly-steps">{data.process.map(({ title, description }, index) => <li key={title} data-fly-stop="">
        <i data-fly="" className="fly-mark" />
        <FoldStep from={processFolds[Math.max(0, index - 1)]} to={processFolds[index]} motion={sky.motion} />
        <h3>{title}</h3><p>{description}</p>
      </li>)}</ol>
      <Cloud name="puff" className="fly-cloud fly-cloud-c" />
    </section>

    <section id="engagements" className="fly-section fly-wrap" aria-labelledby="engagements-heading">
      <Heading id="engagements-heading" title="Ways to work together" line={flightCopy.engagements} />
      <i data-fly="" className="fly-mark fly-mark-passes" />
      <ul className="fly-passes">{data.engagements.map(({ title, description }) => <li key={title} data-fly-stop="">
        <Link className="fly-pass" to={engagementHref(title)}>
          <span className="fly-pass-body"><strong>{title}</strong><span>{description}</span></span>
          <span className="fly-pass-stub">Ask about this <ArrowUpRight size={20} aria-hidden="true" /></span>
        </Link>
      </li>)}</ul>
      <i data-fly="" className="fly-mark fly-mark-after" />
    </section>

    <section id="coverage" className="fly-section fly-wrap" aria-labelledby="locations-heading">
      <Heading id="locations-heading" title="Where I work" line={flightCopy.coverage} />
      <ul className="fly-cities">{data.locations.map(({ city, note }) => <li key={city} data-fly-stop="">
        <i data-fly="" className="fly-mark fly-city-mark" />
        <h3>{city}</h3><p>{note}</p>
      </li>)}</ul>
      <p className="fly-timezone">{flightCopy.timezone}</p>
      <Cloud name="bank" className="fly-cloud fly-cloud-d" />
    </section>

    <section id="questions" className="fly-section fly-wrap fly-questions" aria-labelledby="faq-heading">
      <div className="fly-landing">
        <Heading id="faq-heading" title="Before you write" line={flightCopy.questions} />
        <div className="fly-actions">
          <Link className="fly-button fly-button-solid" to="/contact/">Write to me</Link>
          <a className="fly-button" href={enquiryHref(data.email)}>{data.email}</a>
        </div>
        <i data-fly="" className="fly-mark fly-touchdown" />
      </div>
      <div className="fly-faq">{data.faq.map(({ question, answer }, index) => <details key={question} open={index === 0}>
        <summary>{question}<span aria-hidden="true" /></summary>
        <p>{answer}</p>
      </details>)}</div>
    </section>

    <ChapterDock className="flight-dock" label="Hire page sections" chapters={flightSections} active={dock.active}
      hidden={dock.hidden} onNavigate={dock.navigate}>
      {!sky.reduced && <button type="button" aria-label={sky.paused ? 'Resume motion' : 'Pause motion'} onClick={() => sky.changePreference('paused', !sky.paused)}>
        {sky.paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
      </button>}
    </ChapterDock>
  </main>
  );
}
