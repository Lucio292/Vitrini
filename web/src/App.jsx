import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import { useAuth } from './context/AuthContext.jsx';
import HomePage from './pages/HomePage.jsx';
import StorePage from './pages/StorePage.jsx';
import CartPage from './pages/CartPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import DashboardPage from './pages/admin/DashboardPage.jsx';
import MyStorePage from './pages/admin/MyStorePage.jsx';
import AdminOrdersPage from './pages/admin/AdminOrdersPage.jsx';
import ProductsPage from './pages/admin/ProductsPage.jsx';
import StoresPage from './pages/admin/StoresPage.jsx';
import AdminsPage from './pages/admin/AdminsPage.jsx';
import PublicPage from './pages/admin/PublicPage.jsx';
import PaymentMethodsPage from './pages/admin/PaymentMethodsPage.jsx';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="container section"><Spinner label="Verificando acesso..." /></div>;
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function PlatformOnly({ children }) {
  const { isPlatformAdmin } = useAuth();
  return isPlatformAdmin ? children : <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="loja/:id" element={<StorePage />} />
        <Route path="carrinho" element={<CartPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="pedidos" element={<Protected><OrdersPage /></Protected>} />
        <Route path="admin" element={<Protected roles={['admin', 'staff']}><AdminLayout /></Protected>}>
          <Route index element={<DashboardPage />} />
          <Route path="pedidos" element={<AdminOrdersPage />} />
          <Route path="produtos" element={<ProductsPage />} />
          <Route path="loja" element={<MyStorePage />} />
          <Route path="lojas" element={<PlatformOnly><StoresPage /></PlatformOnly>} />
          <Route path="administradores" element={<PlatformOnly><AdminsPage /></PlatformOnly>} />
          <Route path="publico" element={<PlatformOnly><PublicPage /></PlatformOnly>} />
          <Route path="pagamentos" element={<PaymentMethodsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
