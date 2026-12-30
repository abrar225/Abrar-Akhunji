import { ShieldCheck, Lock, EyeOff, Server } from 'lucide-react';
import SEO from '../components/SEO';
import { PageLead } from '../patchbay/Interior';
import { absoluteUrl, privacyPath } from '../lib/content/urls.js';

export default function Privacy() {
  const canonical = absoluteUrl(privacyPath());

  const schemas = [{
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${canonical}#privacy`,
    name: 'Privacy Policy — Abrar Akhunji',
    url: canonical,
    description: 'Privacy practices, data handling, and privacy commitments for visitors of abrarakhunji.com.',
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: canonical },
    ],
  }];

  return (
    <>
      <SEO
        title="Privacy Policy | Abrar Akhunji"
        description="Privacy practices, cookies, local storage, and data protection policies for abrarakhunji.com."
        path={privacyPath()}
        schema={schemas}
        keywords={['Privacy Policy', 'data protection', 'Abrar Akhunji']}
      />

      <main className="patch-policy">
      <PageLead label="Last updated / December 2026" title={<>Privacy policy<span>.</span></>} />
      <div className="patch-wide patch-info-body">

        <div className="space-y-10 text-muted leading-relaxed text-base">
          <section className="space-y-3">
            <h2 className="text-xl font-display font-semibold text-fg flex items-center gap-2">
              <ShieldCheck size={20} className="text-accent" />
              <span>1. Overview &amp; Commitment</span>
            </h2>
            <p>
              Your privacy is respected. This site does not sell, rent, or trade your personal data. We do not use intrusive third-party cross-site ad tracking networks.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-display font-semibold text-fg flex items-center gap-2">
              <Server size={20} className="text-accent" />
              <span>2. Information We Collect</span>
            </h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>When you sign up for Inference Weather, Resend processes your email address to confirm your subscription and deliver articles. The site stores pending addresses for up to 24 hours and temporarily uses hashed addresses and IPs to limit abuse. You can unsubscribe from any edition or request deletion by emailing abrar@abrarakhunji.com.</li>
              <li><strong className="text-fg">Letters:</strong> When you send a letter from the contact page, your name, email address, message and optional signature are emailed to me through Resend. This site does not keep a copy. It temporarily stores hashed versions of your address and IP to limit abuse.</li>
              <li><strong className="text-fg">Direct Inquiries:</strong> When you email us at <a href="mailto:abrar@abrarakhunji.com" className="text-accent hover:underline">abrar@abrarakhunji.com</a>, we retain your email address and message history solely to reply to your inquiry.</li>
              <li><strong className="text-fg">Server Logs:</strong> Standard web server access logs (IP address, user agent, requested URL, timestamp) are kept temporarily for security diagnostics and abuse prevention.</li>
              <li><strong className="text-fg">Local Storage:</strong> We store minimal preferences locally in your browser (such as your chosen light/dark color scheme) using browser <code className="text-xs font-mono">localStorage</code>. This data never leaves your device.</li>
              <li><strong className="text-fg">Cursor Weather:</strong> With a mouse, the site reads pointer movement, clicks and scrolling in your browser to change the small weather beside the cursor. It is a guess about the last few seconds of use. Nothing is saved or sent, and pausing motion turns it off.</li>
              <li><strong className="text-fg">Optional Local Weather:</strong> If you allow browser location for the homepage sky, your browser sends rounded coordinates to <a href="https://docs.api.met.no/doc/TermsOfService.html" className="text-accent hover:underline">MET Norway</a> for a forecast. The provider can receive and log your IP address and the rounded coordinates. Your sky mode and season are saved in this browser across visits. Pausing motion is saved only for the current tab. Sky preferences do not contain your location.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-display font-semibold text-fg flex items-center gap-2">
              <EyeOff size={20} className="text-accent" />
              <span>3. Cookies &amp; Tracking</span>
            </h2>
            <p>
              This website does not deploy third-party advertising cookies or cross-site tracking pixels.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-display font-semibold text-fg flex items-center gap-2">
              <Lock size={20} className="text-accent" />
              <span>4. Data Retention &amp; Rights</span>
            </h2>
            <p>
              You have the right to request access to or deletion of any email correspondence you have sent us. To make a request, contact <a href="mailto:abrar@abrarakhunji.com" className="text-accent hover:underline">abrar@abrarakhunji.com</a>.
            </p>
          </section>
        </div>
      </div>
      </main>
    </>
  );
}
