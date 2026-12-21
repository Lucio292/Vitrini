import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, MapPin, Clock3, Check, X, CreditCard } from 'lucide-react';
import { get, patch, post, money, statusMeta } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Spinner, EmptyState, StatusBadge, PaymentBadge } from '../../components/ui.jsx';

const filters = [
  { key: '', label: 'Todos' },
  { key: 'pending', label: 'Aguardando' },
  { key: 'accepted', label: 'Aceitos' },
  { key: 'preparing', label: 'Em preparo' },
  { key: 'ready', label: 'Prontos' },
  { key: 'out_for_delivery', label: 'A caminho' },
  { key: 'delivered', label: 'Entregues' },
  { key: 'completed', label: 'Concluídos' },
  { key: 'cancelled', label: 'Cancelados' },
];

function nextAction(order) {
  const map = {
    pending: { status: 'accepted', label: 'Aceitar pedido' },
    accepted: { status: 'preparing', label: 'Iniciar preparo' },
    preparing: { status: 'ready', label: 'Marcar como pronto' },
    ready: order.type === 'delivery'
      ? { status: 'out_for_delivery', label: 'Saiu para entrega' }
      : { status: 'completed', label: 'Reserva retirada' },
    out_for_delivery: { status: 'delivered', label: 'Marcar entregue' },
  };
  return map[order.status] || null;
}

export default function AdminOrdersPage() {
  const { user, isPlatformAdmin } = useAuth();
  const notify = useToast();
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(user.store_id || '');
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isPlatformAdmin) return;
    get('/stores?all=1')
      .then((data) => {
        setStores(data);
        if (!storeId && data.length) setStoreId(String(data[0].id));
      })
      .catch((error) => notify(error.message, 'error'));
  }, [isPlatformAdmin, storeId, notify]);

  const load = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const query = filter ? `&status=${filter}` : '';
      setOrders(await get(`/orders/store?storeId=${storeId}${query}`));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [storeId, filter, notify]);

  useEffect(() => { load(); }, [load]);

  const advance = async (order) => {
    const action = nextAction(order);
    if (!action) return;
    try {
      await patch(`/orders/${order.id}/status`, { status: action.status, message: action.label });
      notify(`Pedido ${order.code}: ${statusMeta[action.status].label}.`);
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const confirmPayment = async (order) => {
    try {
      await patch(`/orders/${order.id}/payment`, { status: 'paid' });
      notify(`Pagamento de ${order.code} confirmado.`);
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const cancel = async (order) => {
    if (!window.confirm(`Cancelar ${order.code}? O estoque será devolvido.`)) return;
    try {
      await post(`/orders/${order.id}/cancel`, {});
      notify('Pedido cancelado e estoque devolvido.');
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const shown = useMemo(() => orders, [orders]);

  return (
    <div>
      <div className="card toolbar-card">
        <div className="chips">
          {filters.map((item) => (
            <button key={item.key} onClick={() => setFilter(item.key)} className={`chip ${filter === item.key ? 'is-active' : ''}`}>{item.label}</button>
          ))}
        </div>
        <div className="toolbar-actions">
          {isPlatformAdmin && (
            <select value={storeId} onChange={(event) => setStoreId(event.target.value)}>
              <option value="">Selecione a loja</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.emoji} {store.name}</option>)}
            </select>
          )}
          <button className="button button--ghost button--sm" onClick={load}><RefreshCw size={15} /> Atualizar</button>
        </div>
      </div>

      {loading ? <Spinner label="Carregando pedidos..." /> : !storeId ? (
        <EmptyState title="Selecione uma loja" description="Escolha a loja para visualizar os pedidos." />
      ) : shown.length === 0 ? (
        <EmptyState icon={Check} title="Nenhum pedido neste filtro" description="Assim que chegarem novos pedidos, eles aparecem aqui." />
      ) : (
        <div className="admin-order-list">
          {shown.map((order) => (
            <article key={order.id} className="card admin-order">
              <div className="admin-order-head">
                <div>
                  <strong>{order.code}</strong>
                  <span>{new Date(order.created_at.replace(' ', 'T') + 'Z').toLocaleString('pt-BR')} · {order.customer_name}</span>
                </div>
                <StatusBadge status={order.status} />
              </div>
              <div className="admin-order-body">
                <div>
                  <span className="tag">{order.type === 'delivery' ? 'Entrega interna' : 'Reserva'}</span>
                  {order.delivery_point_name && <span className="inline-meta"><MapPin size={14} /> {order.delivery_point_name} · {order.delivery_point_floor}</span>}
                  {order.scheduled_for && <span className="inline-meta"><Clock3 size={14} /> {new Date(order.scheduled_for).toLocaleString('pt-BR')}</span>}
                  {order.payment_method_name && (
                    <span className="inline-meta"><CreditCard size={14} /> {order.payment_method_emoji} {order.payment_method_name} <PaymentBadge status={order.payment_status} /></span>
                  )}
                  {order.notes && <p className="order-note">“{order.notes}”</p>}
                </div>
                <div className="admin-order-items">
                  {order.items.map((item) => (
                    <div key={item.id}>
                      <span>{item.quantity}× {item.product_name}{item.notes ? ` · ${item.notes}` : ''}</span>
                      <span>{money(item.unit_price * item.quantity)}</span>
                    </div>
                  ))}
                  <div className="order-total"><span>Total</span><strong>{money(order.total)}</strong></div>
                </div>
              </div>
              <div className="admin-order-actions">
                {order.payment_status === 'pending' && order.status !== 'cancelled' && (
                  <button className="button button--ghost button--sm" onClick={() => confirmPayment(order)}><CreditCard size={15} /> Confirmar pagamento</button>
                )}
                {nextAction(order) && <button className="button button--primary button--sm" onClick={() => advance(order)}><Check size={15} /> {nextAction(order).label}</button>}
                {['pending', 'accepted'].includes(order.status) && (
                  <button className="button button--danger-ghost button--sm" onClick={() => cancel(order)}><X size={15} /> Cancelar</button>
                )}
                {['delivered', 'completed', 'cancelled'].includes(order.status) && <span className="muted">Pedido finalizado</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
