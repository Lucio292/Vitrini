import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2, Minus, Plus, MapPin, CalendarClock, ShoppingBag, Truck, ClipboardCheck, CreditCard } from 'lucide-react';
import { get, post, money } from '../api.js';
import { useCart } from '../context/CartContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Field, EmptyState, Spinner } from '../components/ui.jsx';

function loadMercadoPago(publicKey) {
  return new Promise((resolve, reject) => {
    if (window.MercadoPago) return resolve(new window.MercadoPago(publicKey));
    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.onload = () => resolve(new window.MercadoPago(publicKey));
    script.onerror = () => reject(new Error('Não foi possível carregar o SDK do Mercado Pago.'));
    document.head.appendChild(script);
  });
}

async function createCardToken(card, publicKey) {
  if (!publicKey) throw new Error('Chave pública do Mercado Pago não configurada.');
  const digits = (value) => String(value).replace(/\D/g, '');
  const number = digits(card.number);
  const documentNumber = digits(card.document);
  if (number.length < 13 || !card.month || !card.year || digits(card.cvv).length < 3 || !documentNumber) {
    throw new Error('Preencha os dados do cartão e o CPF para pagar online.');
  }
  const mp = await loadMercadoPago(publicKey);
  const token = await mp.createCardToken({
    cardNumber: number,
    expirationMonth: Number(card.month),
    expirationYear: Number(card.year),
    securityCode: digits(card.cvv),
    documentType: 'CPF',
    documentNumber,
  });
  return { cardToken: token.id };
}

export default function CartPage() {
  const { items, count, subtotal, updateQuantity, removeItem, setNotes, clear } = useCart();
  const { user, isCustomer } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();

  const [points, setPoints] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [type, setType] = useState('delivery');
  const [deliveryPointId, setDeliveryPointId] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [notes, setNotesOrder] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingPoints, setLoadingPoints] = useState(true);
  const [payments, setPayments] = useState(null);
  const [payConfig, setPayConfig] = useState(null);
  const [card, setCard] = useState({ number: '', month: '', year: '', cvv: '', document: '' });
  const [tokenizing, setTokenizing] = useState(false);
  const storeId = items[0]?.storeId;
  const selectedMethod = paymentMethods.find((method) => String(method.id) === paymentMethodId);
  const isOnline = ['pix', 'credit', 'debit'].includes(selectedMethod?.kind);
  const needsCardToken = isOnline && selectedMethod?.kind !== 'pix' && payConfig?.mode === 'mercadopago';

  useEffect(() => {
    get('/delivery-points')
      .then((data) => {
        setPoints(data);
        if (data.length) setDeliveryPointId(String(data[0].id));
      })
      .catch((error) => notify(error.message, 'error'))
      .finally(() => setLoadingPoints(false));
  }, [notify]);

  useEffect(() => {
    get('/payments/config').then(setPayConfig).catch(() => setPayConfig({ mode: 'simulation' }));
  }, []);

  useEffect(() => {
    if (!storeId) return undefined;
    setLoadingPayments(true);
    get(`/payment-methods?storeId=${storeId}`)
      .then((data) => {
        setPaymentMethods(data);
        setPaymentMethodId((current) => (data.some((item) => String(item.id) === current) ? current : String(data[0]?.id || '')));
      })
      .catch((error) => notify(error.message, 'error'))
      .finally(() => setLoadingPayments(false));
    return undefined;
  }, [storeId, notify]);

  const submit = async () => {
    if (!items.length) return;
    if (!user) {
      notify('Entre na sua conta para finalizar o pedido.', 'error');
      navigate('/login?redirect=/carrinho');
      return;
    }
    if (!isCustomer) {
      notify('Pedidos devem ser feitos com uma conta de cliente.', 'error');
      return;
    }
    if (type === 'delivery' && !deliveryPointId) {
      notify('Escolha um ponto de entrega.', 'error');
      return;
    }
    if (!paymentMethodId) {
      notify('Escolha uma forma de pagamento.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const order = await post('/orders', {
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, notes: item.notes })),
        type,
        deliveryPointId: type === 'delivery' ? Number(deliveryPointId) : null,
        paymentMethodId: Number(paymentMethodId),
        scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
        notes,
      });
      if (isOnline) {
        try {
          let payload = {};
          if (needsCardToken) {
            setTokenizing(true);
            payload = await createCardToken(card, payConfig.publicKey);
          }
          const result = await post(`/orders/${order.id}/pay`, payload);
          setPayments({ order, result });
          notify(`Pedido ${order.code} criado. Pague para continuar.`);
          return;
        } catch (error) {
          notify(`Pedido ${order.code} criado, mas não foi possível iniciar o pagamento: ${error.message}`, 'error');
          navigate('/pedidos');
          return;
        }
      }
      clear();
      notify(`Pedido ${order.code} enviado com sucesso!`);
      navigate('/pedidos');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setTokenizing(false);
      setSubmitting(false);
    }
  };

  if (payments) {
    const payment = payments.result.payment;
    return (
      <div className="container section checkout-success">
        <div className="card success-card">
          <div className="success-icon">✅</div>
          <h1>Pedido {payments.order.code} criado!</h1>
          <p>{payment?.provider === 'mercadopago' && payment?.kind === 'pix'
            ? 'Escaneie o QR Code ou copie o código PIX abaixo para pagar.'
            : payment?.provider === 'mercadopago'
              ? 'Seu pagamento está sendo processado pelo Mercado Pago.'
              : 'Pagamento em modo simulação. A loja confirmará o recebimento.'}</p>
          {payment?.pixQrCodeBase64 && <img className="pix-qr" src={`data:image/png;base64,${payment.pixQrCodeBase64}`} alt="QR Code PIX" />}
          {payment?.pixQrCode && (
            <button className="button button--ghost" onClick={() => navigator.clipboard?.writeText(payment.pixQrCode)}>Copiar código PIX</button>
          )}
          {payment?.checkoutUrl && <a className="button button--primary" href={payment.checkoutUrl} target="_blank" rel="noreferrer">Ir para o pagamento</a>}
          <div className="success-actions">
            <Link className="button button--primary" to="/pedidos">Acompanhar pedido</Link>
            <button className="button button--ghost" onClick={() => { clear(); setPayments(null); }}>Continuar comprando</button>
          </div>
          <p className="muted">O status do pagamento é atualizado automaticamente aqui e na página de pedidos.</p>
        </div>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="container section">
        <EmptyState
          icon={ShoppingBag}
          title="Seu carrinho está vazio"
          description="Visite uma loja e adicione produtos para montar seu pedido."
          action={<Link to="/" className="button button--primary">Explorar lojas</Link>}
        />
      </div>
    );
  }

  return (
    <div className="container section">
      <Link to={`/loja/${items[0].storeId}`} className="back-link"><ArrowLeft size={16} /> Continuar comprando</Link>
      <div className="section-title"><div><span className="eyebrow">Finalizar</span><h1>Seu carrinho</h1><p>Revise os itens e escolha como quer receber.</p></div></div>

      <div className="checkout-grid">
        <div className="checkout-main">
          <div className="card">
            <div className="card-head"><h2>Itens · {count}</h2><span className="muted">{items[0].storeName}</span></div>
            <div className="cart-items">
              {items.map((item) => (
                <div key={item.productId} className="cart-item">
                  <div className="cart-item-icon">{item.image_url ? <img src={item.image_url} alt="" /> : item.emoji}</div>
                  <div className="cart-item-info">
                    <strong>{item.name}</strong>
                    <span>{money(item.price)} cada</span>
                    <input
                      className="item-note"
                      placeholder="Observação (opcional)"
                      value={item.notes}
                      maxLength={200}
                      onChange={(event) => setNotes(item.productId, event.target.value)}
                    />
                  </div>
                  <div className="qty-control">
                    <button onClick={() => updateQuantity(item.productId, item.quantity - 1)} aria-label="Diminuir"><Minus size={14} /></button>
                    <span>{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.productId, item.quantity + 1)} aria-label="Aumentar"><Plus size={14} /></button>
                  </div>
                  <strong className="cart-item-total">{money(item.price * item.quantity)}</strong>
                  <button className="icon-button danger" onClick={() => removeItem(item.productId)} title="Remover"><Trash2 size={17} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h2>Como você quer receber?</h2></div>
            <div className="option-grid">
              <button className={`option-card ${type === 'delivery' ? 'is-selected' : ''}`} onClick={() => setType('delivery')}>
                <Truck size={22} />
                <strong>Entrega interna</strong>
                <span>A loja leva até o ponto que você escolher.</span>
              </button>
              <button className={`option-card ${type === 'reservation' ? 'is-selected' : ''}`} onClick={() => setType('reservation')}>
                <ClipboardCheck size={22} />
                <strong>Reserva</strong>
                <span>Você retira na loja no horário combinado.</span>
              </button>
            </div>

            {type === 'delivery' ? (
              <Field label="Ponto de entrega dentro do shopping" hint="Um funcionário da loja levará seu pedido até lá.">
                {loadingPoints ? <Spinner label="Carregando pontos..." /> : (
                  <select value={deliveryPointId} onChange={(event) => setDeliveryPointId(event.target.value)}>
                    <option value="">Selecione um ponto</option>
                    {points.map((point) => <option key={point.id} value={point.id}>{point.emoji} {point.name} — {point.floor}</option>)}
                  </select>
                )}
              </Field>
            ) : (
              <Field label="Horário desejado para retirada (opcional)">
                <input type="datetime-local" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} />
              </Field>
            )}

            <Field label="Observações gerais">
              <textarea rows={3} maxLength={500} value={notes} onChange={(event) => setNotesOrder(event.target.value)} placeholder="Ex.: chamar no telefone ao chegar, ponto de referência..." />
            </Field>
          </div>

          {needsCardToken && (
            <div className="card">
              <div className="card-head"><h2><CreditCard size={18} /> Dados do cartão</h2><span className="muted">Tokenizados pelo Mercado Pago</span></div>
              <div className="card-fields">
                <Field label="Número do cartão"><input inputMode="numeric" value={card.number} onChange={(event) => setCard({ ...card, number: event.target.value })} placeholder="0000 0000 0000 0000" /></Field>
                <div className="card-fields-row">
                  <Field label="Validade (mês)"><input inputMode="numeric" maxLength={2} value={card.month} onChange={(event) => setCard({ ...card, month: event.target.value })} placeholder="MM" /></Field>
                  <Field label="Ano"><input inputMode="numeric" maxLength={4} value={card.year} onChange={(event) => setCard({ ...card, year: event.target.value })} placeholder="AAAA" /></Field>
                  <Field label="CVV"><input inputMode="numeric" maxLength={4} value={card.cvv} onChange={(event) => setCard({ ...card, cvv: event.target.value })} placeholder="123" /></Field>
                </div>
                <Field label="CPF do titular"><input inputMode="numeric" value={card.document} onChange={(event) => setCard({ ...card, document: event.target.value })} placeholder="000.000.000-00" /></Field>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-head"><h2><CreditCard size={18} /> Forma de pagamento</h2><span className="muted">Aceitas por {items[0].storeName}</span></div>
            {loadingPayments ? <Spinner label="Carregando formas de pagamento..." /> : paymentMethods.length === 0 ? (
              <p className="muted padded">Esta loja ainda não cadastrou formas de pagamento. Escolha outra loja ou avise a loja.</p>
            ) : (
              <div className="payment-method-grid">
                {paymentMethods.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    className={`payment-method-option ${paymentMethodId === String(method.id) ? 'is-selected' : ''}`}
                    onClick={() => setPaymentMethodId(String(method.id))}
                  >
                    <span className="payment-method-emoji">{method.emoji}</span>
                    <strong>{method.name}</strong>
                    <small>{method.description || 'Pagamento na loja'}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="card summary-card">
          <h2>Resumo</h2>
          <div className="summary-line"><span>Produtos</span><strong>{money(subtotal)}</strong></div>
          <div className="summary-line"><span>Entrega interna</span><strong className="free">Grátis</strong></div>
          <div className="summary-line"><span>Pagamento</span><strong>{paymentMethods.find((method) => String(method.id) === paymentMethodId)?.name || 'Não escolhido'}</strong></div>
          <div className="summary-line summary-total"><span>Total</span><strong>{money(subtotal)}</strong></div>
          <button className="button button--primary button--block" onClick={submit} disabled={submitting}>
            {tokenizing ? 'Tokenizando cartão...' : submitting ? 'Enviando pedido...' : isOnline ? 'Criar pedido e pagar online' : type === 'delivery' ? 'Fazer pedido e receber' : 'Reservar produtos'}
          </button>
          {!user && <p className="summary-hint">Você precisará entrar na sua conta para finalizar.</p>}
          <div className="summary-point"><MapPin size={16} /> {type === 'delivery' ? 'Entrega em qualquer ponto do shopping' : 'Retirada diretamente na loja'}</div>
        </aside>
      </div>
    </div>
  );
}
