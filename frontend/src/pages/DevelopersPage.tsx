import { Link } from '@tanstack/react-router';

export function DevelopersPage() {
  return (
    <section aria-labelledby="developers-heading">
      <div className="page-header">
        <div>
          <p className="eyebrow">Build with Flick</p>
          <h1 id="developers-heading">Developer resources</h1>
          <p className="muted">Create and inspect test payments from your merchant dashboard.</p>
        </div>
      </div>
      <div className="developer-resource">
        <span className="resource-icon" aria-hidden="true">
          <svg viewBox="0 0 20 20"><path d="m7 5-4 5 4 5M13 5l4 5-4 5M11 3 9 17" /></svg>
        </span>
        <div>
          <h2>Payment workflow</h2>
          <p className="muted">Use the test environment to create a payment, inspect its status, and review the fee and settlement amount.</p>
          <Link to="/payments" search={{ page: 1 }} className="btn">Browse payments <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </section>
  );
}
