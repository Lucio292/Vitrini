import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock3, Plus, Check, MapPin, ShoppingBag, Search, PackagePlus, Package } from 'lucide-react';
import { get, money } from '../api.js';
import { useCart } from '../context/CartContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Spinner, EmptyState } from '../components/ui.jsx';

export default function StorePage() {
  const { id } = useParams();
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todos');
  const { items, addItem, count, subtotal } = useCart();
  const { user, isPlatformAdmin } = useAuth();
  const notify = useToast();

  useEffect(() => {
    setLoading(true);
    get(`/stores/${id}`)
      .then(setStore)
      .catch((error) => notify(error.message, 'error'))
      .finally(() => setLoading(false));
  }, [id, notify]);

  const categories = useMemo(() => ['Todos', ...new Set((store?.products || []).map((product) => product.category))], [store]);
  const products = useMemo(() => (store?.products || []).filter((product) => {
    const matchesCategory = category === 'Todos' || product.category === category;
    const term = search.trim().toLowerCase();
    return matchesCategory && (!term || `${product.name} ${product.description}`.toLowerCase().includes(term));
  }), [store, category, search]);
  const minPrep = useMemo(() => {
    const times = (store?.products || []).map((product) => product.preparation_minutes).filter((value) => Number.isFinite(value));
    return times.length ? Math.min(...times) : null;
  }, [store]);

  if (loading) return <div className="container section"><Spinner label="Carregando produtos..." /></div>;
  if (!store) return <div className="container section"><EmptyState title="Loja não encontrada" action={<Link to="/" className="button button--primary">Voltar às lojas</Link>} /></div>;

  const isCartFromThisStore = !items.length || items[0].storeId === store.id;
  const canManage = Boolean(user && (isPlatformAdmin || user.store_id === store.id));
  const manageProductsUrl = `/admin/produtos?storeId=${store.id}`;

  return (
    <div className="container section">
      <div className="store-header" style={{ '--store-color': store.color }}>
        <div className="store-cover">
          {store.image_url && <img src={store.image_url} alt={`Foto de ${store.name}`} />}
          <Link to="/" className="store-cover-back"><ArrowLeft size={16} /> Todas as lojas</Link>
          <span className="store-cover-badge">{store.emoji} {store.category}</span>
        </div>

        <div className="store-hero">
          <div className="store-hero-icon">{store.image_url ? <img src={store.image_url} alt="" /> : store.emoji}</div>
          <div>
            <h1>{store.name}</h1>
            <p>{store.description}</p>
            <div className="store-hero-meta">
              <span><MapPin size={16} /> {store.floor} · {store.unit}</span>
              {minPrep !== null && <span><Clock3 size={16} /> A partir de {minPrep} min</span>}
              <span><ShoppingBag size={16} /> {store.products.length} produtos</span>
            </div>
            {canManage && (
              <div className="store-hero-actions">
                <Link to={manageProductsUrl} className="button button--primary button--sm"><PackagePlus size={16} /> Cadastrar produtos</Link>
                <Link to="/admin/pedidos" className="button button--ghost button--sm">Ver pedidos da loja</Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="product-toolbar">
        <div className="search-box search-box--light">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar nesta loja..." />
        </div>
        <div className="chips">
          {categories.map((item) => (
            <button key={item} onClick={() => setCategory(item)} className={`chip ${category === item ? 'is-active' : ''}`}>{item}</button>
          ))}
        </div>
      </div>

      {products.length === 0 ? (
        canManage && store.products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Sua loja ainda não tem produtos"
            description="Cadastre os produtos que a loja vende para que os clientes possam pedir e reservar."
            action={<Link to={manageProductsUrl} className="button button--primary"><PackagePlus size={16} /> Cadastrar produtos</Link>}
          />
        ) : (
          <EmptyState icon={Search} title="Nenhum produto encontrado" description="Tente outra busca ou categoria." />
        )
      ) : (
        <div className="product-grid">
          {products.map((product) => {
            const inCart = items.find((item) => item.productId === product.id)?.quantity || 0;
            const soldOut = product.stock <= 0;
            return (
              <article key={product.id} className="product-card">
                <div className="product-image">
                  {product.image_url ? <img src={product.image_url} alt={product.name} loading="lazy" /> : <span>{product.emoji}</span>}
                  {soldOut && <span className="product-soldout">Esgotado</span>}
                  {product.preparation_minutes >= 240 && !soldOut && <span className="product-tag">Sob encomenda</span>}
                </div>
                <div className="product-body">
                  <span className="product-category">{product.category}</span>
                  <h3>{product.name}</h3>
                  <p>{product.description}</p>
                  <div className="product-meta">
                    <span><Clock3 size={14} /> {product.preparation_minutes >= 60 ? `${Math.round(product.preparation_minutes / 60)}h` : `${product.preparation_minutes} min`}</span>
                    <span>{product.stock} disponíveis</span>
                  </div>
                  <div className="product-bottom">
                    <strong>{money(product.price)}</strong>
                    <button
                      className={`button button--primary button--sm ${inCart ? 'button--added' : ''}`}
                      disabled={soldOut}
                      onClick={() => addItem({ ...product, store_name: store.name })}
                    >
                      {inCart ? <><Check size={15} /> {inCart} no carrinho</> : <><Plus size={15} /> Adicionar</>}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {items.length > 0 && (
        <div className="cart-floating">
          <div>
            <strong>{count} {count === 1 ? 'item' : 'itens'}</strong>
            <span>{isCartFromThisStore ? store.name : 'Itens de outra loja'} · {money(subtotal)}</span>
          </div>
          <Link to="/carrinho" className="button button--primary">Ir para o carrinho</Link>
        </div>
      )}
    </div>
  );
}
