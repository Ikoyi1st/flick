import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useMerchant } from './MerchantContext';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

export function Layout() {
  const { merchant, merchants, selectMerchant } = useMerchant();
  const navigate = useNavigate();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="app-header">
        <Link to="/" search={{ page: 1 }} className="brand">
          flick <span>lite</span>
        </Link>
        <span className="env-pill">Test environment</span>
        <nav className="nav" aria-label="Main">
          <Link to="/" search={{ page: 1 }} className="nav-link" activeOptions={{ exact: false }}>
            Payments
          </Link>
        </nav>
        <div className="dev-picker">
          <label htmlFor="dev-merchant">Dev merchant</label>
          <select
            id="dev-merchant"
            value={merchant.id}
            onChange={(event) => {
              selectMerchant(event.target.value);
              void navigate({ to: '/', search: { page: 1 } });
            }}
          >
            {merchants.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <span className="avatar" aria-hidden="true">
            {initials(merchant.name)}
          </span>
        </div>
      </header>
      <main id="main" className="app-main">
        <Outlet />
      </main>
    </>
  );
}
