import { useEffect, useState } from 'react';
import { ArrowUpRight, Rss } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { newsletterEndpoint } from './newsletterConfig';

const action = newsletterEndpoint(import.meta.env.VITE_NEWSLETTER_ENABLED);

export default function Newsletter() {
  const { search } = useLocation();
  const [pending,setPending] = useState(false);
  const [offline,setOffline] = useState(false);
  const status = action && new URLSearchParams(search).get('subscription');
  useEffect(()=>{
    const reset = () => setPending(false);
    window.addEventListener('pageshow',reset);
    return ()=>window.removeEventListener('pageshow',reset);
  },[]);
  function submit(event) {
    if (!navigator.onLine || pending) {
      event.preventDefault();
      setOffline(!navigator.onLine);
      return;
    }
    setOffline(false);
    setPending(true);
  }
  return <section className="iw-mail" id="newsletter" tabIndex={-1} aria-labelledby="mail-title" data-state={status}>
    <div className="iw-wrap">
      <div className="iw-slot" aria-hidden="true"><div className="iw-letter"><strong>Inference</strong><em>Weather</em><i/><i/><i/></div>
        <div className="iw-envelope"><span>09:00 IST</span></div></div>
      <div>
        <h2 id="mail-title">The morning edition</h2>
        <p>Get both the plain-language and developer editions in one email at 9 AM IST, only on days with new articles.</p>
        {status==='confirmed' ? <p role="status">Subscription confirmed. Watch for the next edition.</p>
          : status==='pending' ? <p role="status">Check your inbox for a confirmation link. If you’re already subscribed, you’re all set.</p>
          : action ? <form method="post" action={action} onSubmit={submit}>
            <label className="sr-only" htmlFor="iw-email">Email address</label>
            <input id="iw-email" name="EMAIL" type="email" autoComplete="email" placeholder="Your email address" required maxLength="254"/>
            <input name="email_address_check" type="text" tabIndex={-1} autoComplete="off" hidden/>
            <input type="hidden" name="locale" value="en"/>
            <button disabled={pending}>{pending?'Submitting…':'Subscribe'} <ArrowUpRight size={18}/></button>
          </form> : <p className="iw-await">Email signup is coming soon. Follow the publication via RSS today.</p>}
        {status==='optout' && <p role="alert">You previously unsubscribed. Contact abrar@abrarakhunji.com to restore delivery.</p>}
        {status==='error'  && <p role="alert">We couldn’t process your request. Try subscribing again in a few minutes.</p>}
        {status==='expired' && <p role="alert">This link has expired or was already used. Subscribe again for a new link.</p>}
        {offline && <p role="alert">You’re offline. Reconnect and try again.</p>}
        <div className="iw-policy"><a href="/feed.xml"><Rss size={15}/> RSS feed</a>
          <Link to="/privacy/">Privacy</Link>{action && <span>Confirm by email. Unsubscribe anytime.</span>}</div>
      </div>
    </div>
  </section>;
}
