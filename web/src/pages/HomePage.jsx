import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, Clock3, ShoppingBag, ArrowRight, Sparkles, Store, MapPinned, ShieldCheck } from 'lucide-react';
import { get } from '../api.js';
import { Spinner, EmptyState } from '../components/ui.jsx';

const heroThumbs = [
  { src: '/uploads/seed/products/burger-prime/smash-duplo.jpg', alt: 'Smash Duplo' },
  { src: '/uploads/seed/products/cafe-central/cappuccino-grande.jpg', alt: 'Cappuccino Grande' },
  { src: '/uploads/seed/products/techzone/fone-bluetooth-pro.jpg', alt: 'Fone Bluetooth Pro' },
];

export default function HomePage() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');

  useEffect(() => {
    get('/stores')
      .then(setStores)
      .catch(() => setStores([]))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => ['Todas', ...new Set(stores.map((store) => store.category))], [stores]);
  const filtered = useMemo(() => stores.filter((store) => {
    const matchesCategory = category === 'Todas' || store.category === category;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${store.name} ${store.category} ${store.description}`.toLowerCase().includes(term);
    return matchesCategory && matchesSearch;
  }), [stores, category, search]);

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow eyebrow--light"><Sparkles size={14} /> Seu shopping, do seu jeito</span>
            <h1>Peça agora. Receba <em>onde você estiver.</em></h1>
            <p>Explore as lojas do shopping, faça seu pedido ou reserve um produto e receba em qualquer ponto do mall — sem filas, sem voltas.</p>
            <div className="hero-features">
              <span><MapPin size={16} /> Entrega em 5 pontos</span>
              <span><Clock3 size={16} /> Acompanhamento em tempo real</span>
              <span><ShoppingBag size={16} /> Retire ou receba</span>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-card-top">
              <span className="dot" /> <span className="dot" /> <span className="dot" />
              <small>Pedido #VT-240815-A1B2</small>
            </div>
            <div className="hero-thumbs">
              {heroThumbs.map((thumb) => (
                <span key={thumb.src} className="hero-thumb"><img src={thumb.src} alt={thumb.alt} /></span>
              ))}
              <div className="hero-thumbs-info">
                <strong>Burger Prime</strong>
                <small>3 itens · R$ 110,70</small>
              </div>
            </div>
            <div className="hero-timeline">
              <div className="timeline-row done"><span>✓</span><div><strong>Pedido confirmado</strong><small>Burger Prime</small></div></div>
              <div className="timeline-row done"><span>✓</span><div><strong>Em preparo</strong><small>A loja está preparando seu pedido</small></div></div>
              <div className="timeline-row active"><span>3</span><div><strong>A caminho</strong><small>Praça de Alimentação · 1º andar</small></div></div>
            </div>
          </div>
        </div>
        <div className="hero-strip">
          <div className="container hero-strip-inner">
            <div className="hero-stat">
              <span className="hero-stat-icon"><Store size={19} /></span>
              <div><strong>{stores.length ? `${stores.length} lojas` : 'Lojas para todos os gostos'}</strong><small>Gastronomia, doces, tecnologia e bem-estar</small></div>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-icon"><MapPinned size={19} /></span>
              <div><strong>5 pontos de entrega</strong><small>Recepção, praça, guarda-volumes e mais</small></div>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-icon"><ShieldCheck size={19} /></span>
              <div><strong>Pagamento seguro</strong><small>Pix, cartão online ou na loja</small></div>
            </div>
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="section-title">
          <div>
            <span className="eyebrow">Explore o shopping</span>
            <h1>Lojas disponíveis</h1>
            <p>Escolha uma loja, monte seu pedido e indique onde quer receber.</p>
          </div>
          <div className="search-box">
            <Search size={18} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar loja ou produto..." />
          </div>
        </div>

        <div className="chips">
          {categories.map((item) => (
            <button key={item} onClick={() => setCategory(item)} className={`chip ${category === item ? 'is-active' : ''}`}>{item}</button>
          ))}
        </div>

        {loading ? <Spinner label="Carregando lojas..." /> : filtered.length === 0 ? (
          <EmptyState icon={Search} title="Nenhuma loja encontrada" description="Tente outro termo ou categoria." />
        ) : (
          <div className="store-grid">
            {filtered.map((store) => (
              <Link to={`/loja/${store.id}`} key={store.id} className="store-card" style={{ '--store-color': store.color }}>
                <div className="store-card-cover">
                  {store.image_url ? <img src={store.image_url} alt="" loading="lazy" /> : <span className="store-emoji">{store.emoji}</span>}
                  <span className="store-category">{store.category}</span>
                </div>
                <div className="store-card-body">
                  <h3>{store.name}</h3>
                  <p>{store.description}</p>
                  <div className="store-card-meta">
                    <span><MapPin size={14} /> {store.floor} · {store.unit}</span>
                    <span>{store.product_count} itens</span>
                  </div>
                  <span className="store-card-link">Ver produtos <ArrowRight size={15} /></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="container seller-section">
        <div className="seller-cta">
          <div className="seller-cta-copy">
            <span className="eyebrow eyebrow--light">Para lojistas</span>
            <h2>Tem uma loja no shopping? Venda no Vitrine.</h2>
            <p>Cadastre sua loja em poucos minutos, publique seus produtos com fotos e receba pedidos com entrega interna, reserva ou pagamento online.</p>
            <div className="seller-cta-actions">
              <Link to="/login?modo=lojista" className="button button--primary">Cadastrar minha loja <ArrowRight size={16} /></Link>
              <Link to="/login" className="button button--ghost-dark">Já sou lojista</Link>
            </div>
          </div>
          <div className="seller-cta-media">
            <img src="/uploads/seed/stores/burger-prime.jpg" alt="Loja do shopping" loading="lazy" />
            <div className="seller-cta-badge">
              <Store size={18} />
              <div><strong>Vitrine pronta</strong><small>foto, produtos e pedidos</small></div>
            </div>
          </div>
        </div>
      </section>

      <section className="container how-section">
        <span className="eyebrow">Como funciona</span>
        <h2>Três passos, zero complicação</h2>
        <div className="steps">
          <div className="step"><span>1</span><h3>Escolha a loja</h3><p>Navegue pelo catálogo e monte seu pedido ou reserva.</p></div>
          <div className="step"><span>2</span><h3>Indique o ponto</h3><p>Receba na recepção, praça de alimentação, guarda-volumes e mais.</p></div>
          <div className="step"><span>3</span><h3>Acompanhe</h3><p>Receba atualizações do status até a entrega ou retirada.</p></div>
        </div>
      </section>
    </>
  );
}
