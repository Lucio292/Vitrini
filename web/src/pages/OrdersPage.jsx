import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, MapPin, Clock3, Package, ClipboardList, XCircle, CreditCard } from 'lucide-react';
import { get, post, money, statusMeta } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Spinner, EmptyState, StatusBadge, PaymentBadge } from '../components/ui.jsx';

const steps = [
  { key: 'pending', label: 'Pedido enviado' },
  { key: 'accepted', label: 'Loja aceitou' },
  { key: 'preparing', label: 'Em preparo' },
  { key: 'ready', label: 'Pronto' },
  { key: 'final', label: 'Entrega/retirada' },
];

function stepIndex(order) {
  if (order.status === 'cancelled') return -1;
  return statusMeta[order.status]?.step ?? 0;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [onlinePayments, setOnlinePayments] = useState({});
  const notify = useToast();

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    try {
      const list = await get('/orders/my');
      setOrders(list);
      const payments = await Promise.all(list.map((order) => get(`/orders/${order.id}/payment`).catch(() => null)));
      setOnlinePayments(Object.fromEntries(payments.filter(Boolean).map((payment) => [payment.orderId, payment.payment])));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 20000);
    return () => clearInterval(timer);
  }, [load]);

  const cancel = async (order) => {
    if (!window.confirm(`Cancelar o pedido ${order.code}?`)) return;
    try {
      await post(`/orders/${order.id}/cancel`, {});
      notify('Pedido cancelado.');
      load(true);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  if (loading) return <div className="container section"><Spinner label="Carregando pedidos..." /></div>;

  return (
    <div className="container section">
      <div className="section-title">
        <div><span className="eyebrow">Acompanhamento</span><h1>Meus pedidos e reservas</h1><p>Acompanhe tudo que você pediu no shopping.</p></div>
        <button className="button button--ghost" onClick={() => load(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'spin' : ''} /> Atualizar
        </button>
      </div>

      {orders.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Você ainda não fez pedidos" description="Escolha uma loja e faça seu primeiro pedido." action={<Link to="/" className="button button--primary">Ver lojas</Link>} />
      ) : (
        <div className="order-list">
          {orders.map((order) => {
            const current = stepIndex(order);
            const cancelled = order.status === 'cancelled';
            const finalLabel = order.type === 'reservation' ? 'Reserva retirada' : 'Entregue';
            return (
              <article key={order.id} className="card order-card">
                <div className="order-card-head">
                  <div className="order-store">
                    <span className="order-store-icon" style={{ background: `${order.store_color}20` }}>
                      {order.store_image_url ? <img src={order.store_image_url} alt="" /> : order.store_emoji}
                    </span>
                    <div>
                      <strong>{order.store_name}</strong>
                      <span>{order.code} · {new Date(order.created_at.replace(' ', 'T') + 'Z').toLocaleString('pt-BR')}</span>
                    </div>
                  </div>
                  <StatusBadge status={order.status} />
                </div>

                <div className="order-body">
                  <div className="order-items">
                    {order.items.map((item) => (
                      <div key={item.id} className="order-item-line">
                        <span>{item.quantity}× {item.product_name}</span>
                        <span>{money(item.unit_price * item.quantity)}</span>
                        {item.notes && <small className="order-item-note">{item.notes}</small>}
                      </div>
                    ))}
                    <div className="order-total"><span>Total</span><strong>{money(order.total)}</strong></div>
                  </div>

                  <div className="order-info">
                    <span className="tag">{order.type === 'delivery' ? 'Entrega interna' : 'Reserva na loja'}</span>
                    {order.delivery_point_name && <span><MapPin size={15} /> {order.delivery_point_name} · {order.delivery_point_floor}</span>}
                    {order.scheduled_for && <span><Clock3 size={15} /> {new Date(order.scheduled_for).toLocaleString('pt-BR')}</span>}
                    {order.payment_method_name && (
                      <span><CreditCard size={15} /> {order.payment_method_emoji} {order.payment_method_name} <PaymentBadge status={order.payment_status} /></span>
                    )}
                    {onlinePayments[order.id]?.status === 'pending' && onlinePayments[order.id]?.provider === 'mercadopago' && (
                      <span className="payment-hint">Pagamento online pendente — escaneie o QR Code enviado no checkout.</span>
                    )}
                    {onlinePayments[order.id]?.status === 'pending' && onlinePayments[order.id]?.provider === 'simulation' && (
                      <span className="payment-hint">Pagamento simulado pendente — a loja confirmará o recebimento.</span>
                    )}
                    {order.notes && <span><Package size={15} /> {order.notes}</span>}
                  </div>
                </div>

                {!cancelled ? (
                  <div className="mini-timeline">
                    {steps.map((step, index) => (
                      <div key={step.key} className={`mini-step ${index <= current ? 'is-done' : ''}`}>
                        <span className="mini-step-dot" />
                        <small>{index === steps.length - 1 ? finalLabel : step.label}</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cancelled-note"><XCircle size={16} /> Este pedido foi cancelado.</div>
                )}

                {['pending', 'accepted'].includes(order.status) && (
                  <div className="order-actions">
                    <button className="button button--danger-ghost button--sm" onClick={() => cancel(order)}>Cancelar pedido</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
