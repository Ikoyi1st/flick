import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useMerchant } from './MerchantContext';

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
          Flick Lite
        </Link>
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
        </div>
      </header>
      <main id="main" className="app-main">
        <Outlet />
      </main>
    </>
  );
}
