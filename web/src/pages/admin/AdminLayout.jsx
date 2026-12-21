import { Link, NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, Package, Store, ShieldCheck, Users, CreditCard, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export default function AdminLayout() {
  const { user, isPlatformAdmin } = useAuth();

  return (
    <div className="container admin-page">
      <div className="admin-top">
        <div>
          <span className="eyebrow">Gestão</span>
          <h1>{isPlatformAdmin ? 'Administração do shopping' : 'Área da loja'}</h1>
          <p>Olá, {user.name}. Gerencie pedidos, produtos e operação.</p>
        </div>
        <Link to="/" className="button button--ghost"><ArrowLeft size={16} /> Ver como cliente</Link>
      </div>

      <div className="admin-grid">
        <aside className="admin-sidebar">
          <NavLink to="/admin" end><LayoutDashboard size={18} /> Painel</NavLink>
          <NavLink to="/admin/pedidos"><ClipboardList size={18} /> Pedidos</NavLink>
          <NavLink to="/admin/produtos"><Package size={18} /> Produtos</NavLink>
          {!isPlatformAdmin && <NavLink to="/admin/loja"><Store size={18} /> Minha loja</NavLink>}
          <NavLink to="/admin/pagamentos"><CreditCard size={18} /> Pagamentos</NavLink>
          {isPlatformAdmin && <NavLink to="/admin/lojas"><Store size={18} /> Lojas</NavLink>}
          {isPlatformAdmin && <NavLink to="/admin/administradores"><ShieldCheck size={18} /> Administradores</NavLink>}
          {isPlatformAdmin && <NavLink to="/admin/publico"><Users size={18} /> Público</NavLink>}
          {!isPlatformAdmin && <div className="sidebar-note"><Store size={16} /> Loja #{user.store_id}</div>}
          {user.role === 'admin' && <div className="sidebar-note"><ShieldCheck size={16} /> Administrador</div>}
        </aside>
        <div className="admin-content"><Outlet /></div>
      </div>
    </div>
  );
}
