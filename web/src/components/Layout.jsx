import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ShoppingBag, ClipboardList, LayoutDashboard, LogOut, LogIn, UserCircle2, MapPin, Menu, Store } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import InstallAppButton from './InstallApp.jsx';

export default function Layout() {
  const { user, isStoreUser, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><ShoppingBag size={20} /></span>
            <span>Vit<span>rine</span></span>
          </Link>

          <button className="menu-toggle" onClick={() => setMenuOpen((open) => !open)} aria-label="Abrir menu">
            <Menu size={22} />
          </button>

          <nav className={`header-nav ${menuOpen ? 'is-open' : ''}`} onClick={() => setMenuOpen(false)}>
            <NavLink to="/" end>Lojas</NavLink>
            {user && <NavLink to="/pedidos">Meus pedidos</NavLink>}
            {isStoreUser && <NavLink to="/admin">Área da loja</NavLink>}
            {!user && <NavLink to="/login?modo=lojista">Seja lojista</NavLink>}
          </nav>

          <div className="header-actions">
            <InstallAppButton />
            <Link to="/carrinho" className="cart-button" aria-label="Carrinho">
              <ShoppingBag size={20} />
              {count > 0 && <span className="cart-badge">{count}</span>}
            </Link>
            {user ? (
              <div className="user-chip" title={user.email}>
                <UserCircle2 size={19} />
                <span className="user-name">{user.name.split(' ')[0]}</span>
                <button onClick={handleLogout} className="icon-button" title="Sair">
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <Link to="/login" className="button button--primary button--sm">
                <LogIn size={16} /> <span className="hide-xs">Entrar</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="site-main"><Outlet /></main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Link to="/" className="brand">
              <span className="brand-mark"><ShoppingBag size={20} /></span>
              <span>Vit<span>rine</span></span>
            </Link>
            <p>O marketplace interno do shopping: peça nas suas lojas favoritas, pague online e receba em qualquer ponto do mall.</p>
          </div>

          <div className="footer-col">
            <strong>Navegar</strong>
            <Link to="/">Lojas do shopping</Link>
            <Link to="/carrinho">Meu carrinho</Link>
            {user ? <Link to="/pedidos">Meus pedidos</Link> : <Link to="/login">Entrar ou criar conta</Link>}
            {isStoreUser && <Link to="/admin">Área da loja</Link>}
          </div>

          <div className="footer-col">
            <strong>Para lojas</strong>
            <span><MapPin size={15} /> Entrega em todos os pisos</span>
            <span><ClipboardList size={15} /> Pedidos e reservas</span>
            <span><LayoutDashboard size={15} /> Gestão para lojas</span>
            <Link to="/login?modo=lojista"><Store size={15} /> Cadastrar minha loja</Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} Vitrine · Shopping digital</span>
          <span>Pagamento online via Pix e cartão ou direto na loja</span>
        </div>
      </footer>
    </div>
  );
}
