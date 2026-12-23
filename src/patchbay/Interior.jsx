import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function PageLead({ label, title, description, children, aside }) {
  return <header className="patch-page-lead">
    <div className="patch-wide patch-page-lead-inner">
      <div>
        {label && <p className="patch-label">{label}</p>}
        <h1>{title}</h1>
        {description && <p className="patch-page-deck">{description}</p>}
        {children && <div className="patch-actions">{children}</div>}
      </div>
      {aside}
    </div>
  </header>;
}

export function Action({ children, to, href }) {
  const contents = <>{children} <ArrowUpRight size={16} aria-hidden="true" /></>;
  return to ? <Link className="patch-action" to={to}>{contents}</Link> : <a className="patch-action" href={href}>{contents}</a>;
}
