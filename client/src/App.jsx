import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { api, post } from './lib/api.js';
import { go, useHashRoute } from './lib/hooks.js';
import { run } from './lib/toast.js';
import { Toasts } from './components/ui.jsx';
import Sidebar from './components/layout/Sidebar.jsx';
import Topbar from './components/layout/Topbar.jsx';
import { routesFor } from './routes.js';

const Welcome = lazy(() => import('./pages/auth/Welcome.jsx'));
const Login = lazy(() => import('./pages/auth/Login.jsx'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword.jsx'));
const ChangePassword = lazy(() => import('./pages/auth/ChangePassword.jsx'));
const Vendor = lazy(() => import('./pages/admin/Vendor.jsx'));

function Screen() {
  const route = useHashRoute();
  const [me, setMe] = useState(undefined);
  const [menuOpen, setMenuOpen] = useState(false);

  const refresh = useCallback(
    () =>
      api('/auth/me')
        .then(setMe)
        .catch(() => setMe(null)),
    [],
  );

  useEffect(() => {
    const signedOut = () => {
      setMe(null);
      go('login');
    };
    window.addEventListener('signed-out', signedOut);
    refresh();
    return () => window.removeEventListener('signed-out', signedOut);
  }, [refresh]);

  if (route === 'vendor') return <Vendor />;
  if (me === undefined) return <div className="splash">Loading…</div>;

  const signedIn = (account) => {
    setMe(account);
    go('home');
  };
  if (!me) {
    if (route === 'login') return <Login onLogin={signedIn} />;
    if (route === 'forgot') return <ForgotPassword />;
    return <Welcome />;
  }
  if (me.user.mustChangePassword) return <ChangePassword onDone={refresh} />;

  const allowed = routesFor(me.user.role);
  const current = allowed.find((r) => r.id === route) || allowed[0];
  const Current = current.component;
  const logout = () =>
    run(async () => {
      await post('/auth/logout');
      setMe(null);
      go('welcome');
    });

  return (
    <div className="shell">
      <Sidebar me={me} current={current.id} open={menuOpen} onClose={() => setMenuOpen(false)} onLogout={logout} />
      <div className="content">
        <Topbar me={me} onMenu={() => setMenuOpen(true)} />
        <main key={current.id}>
          <Suspense fallback={<p className="empty">Loading…</p>}>
            <Current me={me} refresh={refresh} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Suspense fallback={<div className="splash">Loading…</div>}>
        <Screen />
      </Suspense>
      <Toasts />
    </>
  );
}
