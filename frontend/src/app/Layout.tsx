import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { paymentKeys } from '../features/payments/queries';
import { useMerchant } from './MerchantContext';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

function NavIcon({ name }: { name: 'overview' | 'payments' | 'developers' }) {
  if (name === 'overview') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect x="3" y="3" width="5" height="5" rx="1" />
        <rect x="12" y="3" width="5" height="5" rx="1" />
        <rect x="3" y="12" width="5" height="5" rx="1" />
        <rect x="12" y="12" width="5" height="5" rx="1" />
      </svg>
    );
  }
  if (name === 'payments') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect x="2.5" y="4" width="15" height="12" rx="2" />
        <path d="M3 8h14" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="m7 6-4 4 4 4M13 6l4 4-4 4M11 4l-2 12" />
    </svg>
  );
}

export function Layout() {
  const { merchant, merchants, selectMerchant } = useMerchant();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const overviewLinkRef = useRef<HTMLAnchorElement>(null);

  function openMobileNav() {
    setMobileOpen(true);
    window.requestAnimationFrame(() => overviewLinkRef.current?.focus());
  }

  function closeMobileNav() {
    setMobileOpen(false);
    mobileMenuButtonRef.current?.focus();
  }

  const navItems = [
    { to: '/', label: 'Overview', icon: 'overview' as const, active: location.pathname === '/' },
    { to: '/payments', label: 'Payments', icon: 'payments' as const, active: location.pathname.startsWith('/payments') },
    { to: '/developers', label: 'Developers', icon: 'developers' as const, active: location.pathname === '/developers' },
  ];

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div
        className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-menu-open' : ''}`}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && mobileOpen) closeMobileNav();
        }}
      >
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation menu"
          onClick={closeMobileNav}
          tabIndex={mobileOpen ? 0 : -1}
        />
        <aside className="sidebar" aria-label="Sidebar">
          <div className="sidebar-brand-row">
            <Link to="/" className="brand" aria-label="Flick Lite home" onClick={() => setMobileOpen(false)}>
              <span className="brand-mark" aria-hidden="true">f</span>
              <span className="brand-name">flick<span>lite</span></span>
            </Link>
            <button
              type="button"
              className="sidebar-collapse"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d={collapsed ? 'm8 4 6 6-6 6' : 'm12 4-6 6 6 6'} />
              </svg>
            </button>
          </div>

          <div className="env-pill"><span aria-hidden="true" />Test environment</div>

          <nav className="side-nav" aria-label="Primary navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="side-nav-link"
                aria-current={item.active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                ref={item.to === '/' ? overviewLinkRef : undefined}
                onClick={closeMobileNav}
              >
                <NavIcon name={item.icon} />
                <span className="side-nav-label">{item.label}</span>
                {item.label === 'Payments' && <span className="nav-count" aria-hidden="true" />}
              </Link>
            ))}
          </nav>
          <div className="sidebar-footer">
            <span className="sidebar-footer-dot" aria-hidden="true" />
            <span className="side-nav-label">Payments, made simple</span>
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <button
              ref={mobileMenuButtonRef}
              type="button"
              className="mobile-menu-toggle"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              onClick={() => (mobileOpen ? closeMobileNav() : openMobileNav())}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                {mobileOpen ? <path d="m5 5 10 10M15 5 5 15" /> : <path d="M3 5h14M3 10h14M3 15h14" />}
              </svg>
            </button>
            <div className="breadcrumbs" aria-label="Breadcrumb">
              <span className="breadcrumb-merchant">{merchant.name}</span>
              <span className="breadcrumb-separator" aria-hidden="true">/</span>
              <span>{location.pathname === '/' ? 'Overview' : location.pathname.startsWith('/developers') ? 'Developers' : 'Payments'}</span>
            </div>
            <div className="topbar-actions">
              <label className="sr-only" htmlFor="dev-merchant">Development merchant</label>
              <select
                id="dev-merchant"
                className="merchant-select"
                value={merchant.id}
                onChange={(event) => {
                  selectMerchant(event.target.value);
                  void navigate({ to: '/' });
                }}
              >
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <button
                type="button"
                className="refresh-button"
                aria-label="Refresh payment data"
                onClick={() => void queryClient.invalidateQueries({ queryKey: paymentKeys.all(merchant.id) })}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M16 8a6 6 0 0 0-10.4-2L4 7.5M4 4v3.5h3.5M4 12a6 6 0 0 0 10.4 2L16 12.5M16 16v-3.5h-3.5" />
                </svg>
              </button>
              <span className="avatar" aria-label={merchant.name}>{initials(merchant.name)}</span>
            </div>
          </header>
          <main id="main" className="app-main">
            <div className="content-container"><Outlet /></div>
          </main>
        </div>
      </div>
    </>
  );
}
