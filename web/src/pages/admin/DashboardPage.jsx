import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Clock3, ChefHat, Wallet, ArrowRight, PackagePlus, CreditCard } from 'lucide-react';
import { get, money } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Spinner, StatusBadge } from '../../components/ui.jsx';

export default function DashboardPage() {
  const { user, isPlatformAdmin } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let data;
        if (user.store_id) {
          data = await get(`/orders/store?storeId=${user.store_id}`);
        } else {
          const stores = await get('/stores?all=1');
          const groups = await Promise.all(stores.map((store) => get(`/orders/store?storeId=${store.id}`)));
          data = groups.flat();
        }
        if (active) setOrders(data);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [user.store_id]);

  const pending = orders.filter((order) => order.status === 'pending').length;
  const inKitchen = orders.filter((order) => ['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(order.status)).length;
  const revenue = orders.filter((order) => !['cancelled', 'pending'].includes(order.status))
    .reduce((sum, order) => sum + order.total, 0);

  const productsUrl = user.store_id ? `/admin/produtos?storeId=${user.store_id}` : '/admin/produtos';
  const quickActions = [
    { to: productsUrl, label: 'Cadastrar produtos', description: 'Monte o catálogo que a loja vende', icon: PackagePlus, tone: 'orange' },
    { to: '/admin/pedidos', label: 'Ver pedidos', description: 'Aceite e acompanhe a operação', icon: ClipboardList, tone: 'blue' },
    { to: '/admin/pagamentos', label: 'Formas de pagamento', description: 'Escolha o que a loja aceita', icon: CreditCard, tone: 'purple' },
  ];

  const metrics = [
    { label: 'Pedidos no total', value: orders.length, icon: ClipboardList, tone: 'blue' },
    { label: 'Aguardando aceite', value: pending, icon: Clock3, tone: 'orange' },
    { label: 'Em operação', value: inKitchen, icon: ChefHat, tone: 'purple' },
    { label: 'Faturamento', value: money(revenue), icon: Wallet, tone: 'green' },
  ];

  return (
    <div>
      <div className="metrics-grid">
        {metrics.map((metric) => (
          <div key={metric.label} className={`metric-card metric-card--${metric.tone}`}>
            <span className="metric-icon"><metric.icon size={20} /></span>
            <span className="metric-value">{metric.value}</span>
            <span className="metric-label">{metric.label}</span>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head"><h2>Ações rápidas</h2></div>
        <div className="quick-actions">
          {quickActions.map((action) => (
            <Link key={action.to + action.label} to={action.to} className={`quick-action quick-action--${action.tone}`}>
              <span className="quick-action-icon"><action.icon size={20} /></span>
              <span><strong>{action.label}</strong><small>{action.description}</small></span>
              <ArrowRight size={16} />
            </Link>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Pedidos recentes</h2>
          <Link to="/admin/pedidos" className="link">Ver todos <ArrowRight size={15} /></Link>
        </div>
        {loading ? <Spinner /> : orders.length === 0 ? <p className="muted padded">Nenhum pedido recebido ainda.</p> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Pedido</th><th>Cliente</th><th>Tipo</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                {orders.slice(0, 8).map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.code}</strong><small>{new Date(order.created_at.replace(' ', 'T') + 'Z').toLocaleString('pt-BR')}</small></td>
                    <td>{order.customer_name}</td>
                    <td>{order.type === 'delivery' ? 'Entrega' : 'Reserva'}</td>
                    <td>{money(order.total)}</td>
                    <td><StatusBadge status={order.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isPlatformAdmin && <p className="admin-hint">Dica: use "Lojas e usuários" para cadastrar novas lojas e seus administradores.</p>}
    </div>
  );
}
