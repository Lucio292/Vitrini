import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, UserPlus, Store, ShoppingBag, ShieldCheck, Clock3, MapPin, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Field } from '../components/ui.jsx';

const storeCategories = [
  'Restaurante', 'Hamburgueria', 'Cafeteria', 'Doceria', 'Moda', 'Eletrônicos',
  'Saúde e bem-estar', 'Presentes', 'Serviços', 'Livraria', 'Beleza',
];
const floors = ['Térreo', '1º andar', '2º andar', '3º andar', 'Subsolo'];

export default function LoginPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('modo') === 'lojista' ? 'store' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Dados do lojista
  const [ownerName, setOwnerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [floor, setFloor] = useState('Térreo');
  const [unit, setUnit] = useState('');
  const [emoji, setEmoji] = useState('🏬');
  const [color, setColor] = useState('#ff6b35');
  const [busy, setBusy] = useState(false);
  const { login, register, registerStore } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const redirect = params.get('redirect');

      if (mode === 'store') {
        const data = await registerStore({
          ownerName, email, password, storeName, category, description, floor, unit, emoji, color,
        });
        notify(`Loja ${data.store.name} cadastrada! Adicione uma foto e comece a cadastrar produtos.`);
        if (redirect) navigate(redirect);
        else navigate('/admin/loja');
        return;
      }

      const user = mode === 'login' ? await login(email, password) : await register(name, email, password);
      notify(mode === 'login' ? `Bem-vindo de volta, ${user.name.split(' ')[0]}!` : 'Conta criada com sucesso!');
      if (redirect) navigate(redirect);
      else navigate(user.role === 'customer' ? '/pedidos' : '/admin');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const useDemo = (demoEmail, demoPassword) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
  };

  const submitLabel = busy ? 'Aguarde...' : mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Cadastrar minha loja';

  return (
    <div className="container auth-page">
      <div className="auth-shell">
        <div className="auth-visual">
          <Link to="/" className="brand">
            <span className="brand-mark"><ShoppingBag size={20} /></span>
            <span>Vit<span>rine</span></span>
          </Link>

          <div className="auth-visual-copy">
            <span className="eyebrow"><Sparkles size={14} /> Seu shopping, do seu jeito</span>
            <h2>Tudo do mall em um só lugar.</h2>
            <p>Entre para acompanhar seus pedidos ou gerencie sua loja, produtos e pagamentos.</p>
            <div className="auth-visual-list">
              <span><ShoppingBag size={17} /> Peça e reserve nas lojas do shopping</span>
              <span><MapPin size={17} /> Receba em qualquer piso do mall</span>
              <span><Clock3 size={17} /> Acompanhe o pedido em tempo real</span>
              <span><Store size={17} /> Lojista? Cadastre sua loja e venda no Vitrine</span>
            </div>
          </div>

          <div className="auth-quote">
            <img className="auth-quote-thumb" src="/uploads/seed/products/burger-prime/smash-duplo.jpg" alt="Smash Duplo" />
            <div>
              <strong>Burger Prime · Smash Duplo</strong>
              Seu pedido saiu para entrega — Praça de Alimentação, 1º andar.
            </div>
          </div>
        </div>

        <div className="auth-card">
          <div className="auth-head">
            <span className="eyebrow">{mode === 'login' ? 'Acesse sua conta' : mode === 'register' ? 'Primeiro acesso' : 'Para lojistas'}</span>
            <h1>{mode === 'login' ? 'Entrar no Vitrine' : mode === 'register' ? 'Criar conta de cliente' : 'Cadastre sua loja'}</h1>
            <p>
              {mode === 'login'
                ? 'Acompanhe pedidos ou gerencie sua loja.'
                : mode === 'register'
                  ? 'É grátis e leva menos de um minuto.'
                  : 'Venda no shopping com entrega interna, reserva e pagamento online.'}
            </p>
          </div>

          <div className="auth-tabs auth-tabs--3">
            <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => setMode('login')}><LogIn size={16} /> Entrar</button>
            <button type="button" className={mode === 'register' ? 'is-active' : ''} onClick={() => setMode('register')}><UserPlus size={16} /> Cliente</button>
            <button type="button" className={mode === 'store' ? 'is-active' : ''} onClick={() => setMode('store')}><Store size={16} /> Lojista</button>
          </div>

          <form onSubmit={submit} className="auth-form">
            {mode === 'register' && (
              <Field label="Nome completo"><input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} placeholder="Seu nome" /></Field>
            )}

            {mode === 'store' ? (
              <>
                <div className="auth-mode-note">
                  <Store size={16} />
                  Crie sua loja em menos de um minuto. Depois você personaliza a vitrine, adiciona fotos e cadastra seus produtos.
                </div>
                <Field label="Seu nome"><input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} required minLength={2} placeholder="Responsável pela loja" autoComplete="name" /></Field>
                <Field label="E-mail de acesso"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="voce@email.com" autoComplete="email" /></Field>
                <Field label="Senha"><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} placeholder="Mínimo 6 caracteres" autoComplete="new-password" /></Field>

                <div className="auth-form-divider"><span>Dados da loja</span></div>

                <Field label="Nome da loja"><input value={storeName} onChange={(event) => setStoreName(event.target.value)} required minLength={2} maxLength={100} placeholder="Ex.: Cantinho do Açaí" /></Field>
                <div className="form-row">
                  <Field label="Categoria">
                    <input list="store-categories" value={category} onChange={(event) => setCategory(event.target.value)} required minLength={2} maxLength={60} placeholder="Ex.: Hamburgueria" />
                    <datalist id="store-categories">
                      {storeCategories.map((item) => <option key={item} value={item} />)}
                    </datalist>
                  </Field>
                  <Field label="Emoji da loja"><input value={emoji} onChange={(event) => setEmoji(event.target.value)} maxLength={8} placeholder="🏬" /></Field>
                </div>
                <Field label="Descrição"><textarea rows={2} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Conte em uma frase o que sua loja oferece" /></Field>
                <div className="form-row">
                  <Field label="Piso">
                    <select value={floor} onChange={(event) => setFloor(event.target.value)}>
                      {floors.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </Field>
                  <Field label="Unidade"><input value={unit} onChange={(event) => setUnit(event.target.value)} maxLength={60} placeholder="Ex.: Loja 101" /></Field>
                </div>
                <Field label="Cor da marca" hint="Usada nos destaques da sua vitrine.">
                  <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
                </Field>
              </>
            ) : (
              <>
                <Field label="E-mail"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="voce@email.com" autoComplete="email" /></Field>
                <Field label="Senha"><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} placeholder="Mínimo 6 caracteres" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
              </>
            )}

            <button className="button button--primary button--block" disabled={busy}>{submitLabel}</button>
          </form>

          {mode === 'store' ? (
            <p className="auth-foot auth-foot--center">Já tem uma loja cadastrada? <button type="button" className="link-button" onClick={() => setMode('login')}>Entrar como lojista</button></p>
          ) : (
            <div className="demo-box">
              <span className="eyebrow">Contas de demonstração</span>
              <div className="demo-row">
                <button type="button" onClick={() => useDemo('cliente@vitrine.com', 'cliente123')}><ShoppingBag size={16} /><span><strong>Cliente</strong><small>cliente@vitrine.com · cliente123</small></span></button>
                <button type="button" onClick={() => useDemo('burger@vitrine.com', 'loja123')}><Store size={16} /><span><strong>Loja</strong><small>burger@vitrine.com · loja123</small></span></button>
                <button type="button" onClick={() => useDemo('admin@vitrine.com', 'admin123')}><ShieldCheck size={16} /><span><strong>Shopping</strong><small>admin@vitrine.com · admin123</small></span></button>
              </div>
              <small className="demo-hint">Clique para preencher e depois pressione "Entrar".</small>
            </div>
          )}

          <p className="auth-foot">Prefere voltar? <Link to="/">Explorar lojas</Link></p>
        </div>
      </div>
    </div>
  );
}
