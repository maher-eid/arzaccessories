import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ChevronDown,
  ClipboardList,
  Coins,
  Layers3,
  LogOut,
  Menu,
  Package,
  Percent,
  Settings,
  Shield,
  Smartphone,
  Store,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminAnalyticsPage } from '../pages/admin/AdminAnalyticsPage';
import { AdminManagementPage } from '../pages/admin/AdminManagementPage';

const navigation = [
  { to: '/admin/dashboard', label: 'Overview', icon: BarChart3, permission: 'dashboard.view' },
  { to: '/admin/products', label: 'Products', icon: Package, permission: 'products.view' },
  { to: '/admin/media', label: 'Image library', icon: Layers3, permission: 'products.view' },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes, permission: 'inventory.view' },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList, permission: 'orders.view' },
  { to: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers.view' },
  { to: '/admin/analytics', label: 'Profit & analytics', icon: Coins, permission: 'analytics.view' },
  { to: '/admin/catalog', label: 'Categories & collections', icon: Store, permission: 'products.view' },
  { to: '/admin/coupons', label: 'Coupons', icon: Percent, permission: 'promotions.manage' },
  { to: '/admin/models', label: 'iPhone models', icon: Smartphone, permission: 'products.view' },
  { to: '/admin/settings', label: 'Store settings', icon: Settings, permission: 'settings.manage' },
  { to: '/admin/access', label: 'Team & permissions', icon: Shield, permission: 'admins.manage', superOnly: true },
];

function hasPermission(admin, permission) {
  return admin.roles.includes('super_admin') || admin.permissions.includes(permission);
}

function AdminLogin({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await apiClient.post('/admin/auth/login', { email, password });
      onLogin(result.data.admin);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#000919] px-4 py-12 text-slate-900">
      <div className="mx-auto grid min-h-[min(720px,calc(100vh-6rem))] max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl lg:grid-cols-[1.05fr_.95fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#000919] via-[#0B172F] to-[#00050E] p-12 text-white lg:flex">
          <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-8 -top-8 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative">
            <div className="mb-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E4D8C3] text-xl font-bold text-[#000919]">A</div>
            <p className="text-xs font-semibold uppercase tracking-[.25em] text-[#E4D8C3]">Arz Accessories</p>
            <h1 className="mt-4 max-w-md font-display text-5xl font-semibold leading-tight">A clearer view of your business.</h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-300">Your secure workspace for products, orders, stock, and store performance.</p>
          </div>
          <p className="relative text-xs text-slate-400">Authorized team members only</p>
        </section>
        <section className="flex items-center px-6 py-12 sm:px-12">
          <form onSubmit={submit} className="mx-auto w-full max-w-sm space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#000919]">Admin workspace</p>
              <h2 className="mt-3 font-display text-3xl font-semibold text-slate-950">Welcome back</h2>
              <p className="mt-2 text-sm text-slate-500">Sign in with your administrator account.</p>
            </div>
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Email address
              <input autoComplete="username" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-[#000919] focus:ring-4 focus:ring-[#000919]/10" />
            </label>
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              Password
              <input autoComplete="current-password" type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-[#000919] focus:ring-4 focus:ring-[#000919]/10" />
            </label>
            <button disabled={submitting} className="w-full rounded-xl bg-[#000919] px-4 py-3 font-semibold text-white transition hover:bg-[#0F1E3A] disabled:cursor-wait disabled:opacity-60">
              {submitting ? 'Signing in…' : 'Sign in securely'}
            </button>
            <Link to="/" className="block text-center text-sm text-slate-500 hover:text-[#000919]">Return to storefront</Link>
          </form>
        </section>
      </div>
    </main>
  );
}

function AuthRequired({ admin, permission, children }) {
  if (!hasPermission(admin, permission)) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  return children;
}

export function AdminLayout() {
  const location = useLocation();
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.get('/admin/auth/me')
      .then((result) => {
        if (active) setAdmin(result.data.admin);
      })
      .catch((error) => {
        if (active && error.status !== 401) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const visibleNavigation = useMemo(
    () => navigation.filter((item) => hasPermission(admin || { roles: [], permissions: [] }, item.permission)),
    [admin]
  );

  async function logout() {
    try {
      await apiClient.post('/admin/auth/logout', {});
    } finally {
      setAdmin(null);
    }
  }

  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-slate-950 text-sm font-medium text-white">Checking administrator session…</div>;
  }
  if (!admin) {
    if (loadError) {
      return (
        <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-white">
          <div className="max-w-md rounded-2xl border border-white/10 bg-white/5 p-7">
            <h1 className="font-display text-2xl font-semibold">Admin service unavailable</h1>
            <p role="alert" className="mt-2 text-sm text-slate-300">{loadError}</p>
            <button onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950">Retry connection</button>
          </div>
        </main>
      );
    }
    return <AdminLogin onLogin={setAdmin} />;
  }

  const routeGuard = (permission, child) => (
    <AuthRequired admin={admin} permission={permission}>{child}</AuthRequired>
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {mobileNavOpen && <button aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[min(84vw,280px)] flex-col bg-[#000919] text-white transition-transform lg:translate-x-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-6">
          <Link to="/" className="flex items-center gap-3" onClick={() => setMobileNavOpen(false)}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E4D8C3] font-bold text-[#000919]">A</span>
            <span><span className="block font-semibold">Arz Accessories</span><span className="block text-[10px] uppercase tracking-[.18em] text-slate-400">Admin studio</span></span>
          </Link>
          <button aria-label="Close menu" onClick={() => setMobileNavOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 lg:hidden"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.2em] text-slate-500">Workspace</p>
          {visibleNavigation.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to || (to !== '/admin/dashboard' && location.pathname.startsWith(`${to}/`));
            return (
              <Link key={to} to={to} onClick={() => setMobileNavOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${active ? 'bg-[#E4D8C3] font-semibold text-[#000919]' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-xs font-bold text-white">{admin.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{admin.fullName}</span><span className="block truncate text-xs text-slate-400">{admin.roleDetails?.[0]?.name || admin.roles[0]}</span></span>
            <ChevronDown size={14} className="text-slate-500" />
          </div>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-300 transition hover:bg-rose-500/10 hover:text-rose-300"><LogOut size={17} />Sign out</button>
        </div>
      </aside>
      <div className="lg:pl-[280px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button aria-label="Open navigation" onClick={() => setMobileNavOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-700 lg:hidden"><Menu size={18} /></button>
            <div><p className="text-xs font-medium text-slate-500">Arz Accessories / Admin</p><p className="mt-0.5 text-sm font-semibold capitalize text-slate-900">{location.pathname.split('/')[2]?.replaceAll('-', ' ') || 'Dashboard'}</p></div>
          </div>
          <div className="flex items-center gap-3"><span className="hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#000919] sm:inline-flex">Secure workspace</span><Link to="/" className="text-sm font-medium text-slate-600 hover:text-[#000919]">View storefront</Link></div>
        </header>
        <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-8 sm:py-8">
          <Routes>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={routeGuard('dashboard.view', <AdminDashboardPage admin={admin} />)} />
            <Route path="analytics" element={routeGuard('analytics.view', <AdminAnalyticsPage />)} />
            {[
              ['products', 'products.view'],
              ['media', 'products.view'],
              ['inventory', 'inventory.view'],
              ['orders', 'orders.view'],
              ['customers', 'customers.view'],
              ['catalog', 'products.view'],
              ['coupons', 'promotions.manage'],
              ['models', 'products.view'],
              ['settings', 'settings.manage'],
              ['access', 'admins.manage'],
            ].map(([section, permission]) => (
              <Route key={section} path={section} element={routeGuard(permission, <AdminManagementPage section={section} admin={admin} />)} />
            ))}
            <Route path="*" element={<Navigate to="dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
