import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, Search, Package, CheckCircle2, CircleSlash, Image as ImageIcon } from 'lucide-react';
import { get, post, patch, del, uploadImage, money } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

const emptyForm = {
  name: '', description: '', price: '', category: '', emoji: '🛍️', image_url: '',
  stock: '0', preparation_minutes: '10', active: true,
};

export default function ProductsPage() {
  const { user, isPlatformAdmin } = useAuth();
  const notify = useToast();
  const [searchParams] = useSearchParams();
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(searchParams.get('storeId') || user.store_id || '');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isPlatformAdmin) return;
    get('/stores?all=1')
      .then((data) => {
        setStores(data);
        if (!storeId && data.length) setStoreId(String(data[0].id));
      })
      .catch((error) => notify(error.message, 'error'));
  }, [isPlatformAdmin, storeId, notify]);

  const load = async () => {
    if (!storeId) { setLoading(false); return; }
    setLoading(true);
    try {
      setProducts(await get(`/products?storeId=${storeId}&includeInactive=1`));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [storeId]);

  const storeFromUrl = searchParams.get('storeId');
  useEffect(() => {
    if (storeFromUrl) setStoreId(storeFromUrl);
  }, [storeFromUrl]);

  const openNew = () => {
    setEditing('new');
    setForm({ ...emptyForm, category: '' });
  };

  const openEdit = (product) => {
    setEditing(product);
    setForm({
      name: product.name,
      description: product.description,
      price: String(product.price),
      category: product.category,
      emoji: product.emoji,
      image_url: product.image_url || '',
      stock: String(product.stock),
      preparation_minutes: String(product.preparation_minutes),
      active: Boolean(product.active),
    });
  };

  const changeImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const url = await uploadImage(file);
      setForm((current) => ({ ...current, image_url: url }));
      notify('Foto enviada com sucesso!');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        store_id: Number(storeId),
        name: form.name,
        description: form.description,
        price: Number(form.price),
        category: form.category || 'Geral',
        emoji: form.emoji || '🛍️',
        image_url: form.image_url || null,
        stock: Number(form.stock),
        preparation_minutes: Number(form.preparation_minutes),
        active: form.active,
      };
      if (editing === 'new') await post('/products', payload);
      else await patch(`/products/${editing.id}`, payload);
      notify(editing === 'new' ? 'Produto cadastrado!' : 'Produto atualizado!');
      setEditing(null);
      load();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (product) => {
    try {
      await patch(`/products/${product.id}`, { active: !product.active });
      notify(product.active ? 'Produto desativado.' : 'Produto ativado.');
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const remove = async (product) => {
    if (!window.confirm(`Excluir "${product.name}"? Ele ficará invisível para os clientes.`)) return;
    try {
      await del(`/products/${product.id}`);
      notify('Produto removido do catálogo.');
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const filtered = products.filter((product) => {
    const term = search.trim().toLowerCase();
    return !term || `${product.name} ${product.category}`.toLowerCase().includes(term);
  });

  return (
    <div>
      <div className="card toolbar-card">
        <div className="toolbar-actions toolbar-actions--wide">
          {isPlatformAdmin && (
            <select value={storeId} onChange={(event) => setStoreId(event.target.value)}>
              <option value="">Selecione a loja</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.emoji} {store.name}</option>)}
            </select>
          )}
          <div className="search-box search-box--light"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto..." /></div>
          <button className="button button--primary button--sm" onClick={openNew} disabled={!storeId}><Plus size={16} /> Novo produto</button>
        </div>
      </div>

      {loading ? <Spinner label="Carregando produtos..." /> : !storeId ? (
        <EmptyState title="Selecione uma loja" description="Escolha a loja para gerenciar o catálogo." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Package} title="Nenhum produto cadastrado" description="Clique em “Novo produto” para começar." />
      ) : (
        <div className="card product-admin-list">
          {filtered.map((product) => (
            <div key={product.id} className={`product-admin-row ${product.active ? '' : 'is-inactive'}`}>
              {product.image_url
                ? <img src={product.image_url} alt="" className="product-admin-photo" />
                : <span className="product-admin-emoji">{product.emoji}</span>}
              <div className="product-admin-info">
                <strong>{product.name}</strong>
                <small>{product.category} · {product.stock} em estoque · {product.preparation_minutes} min</small>
              </div>
              <strong className="product-admin-price">{money(product.price)}</strong>
              <span className={`badge badge--${product.active ? 'success' : 'danger'}`}>{product.active ? 'Ativo' : 'Inativo'}</span>
              <div className="row-actions">
                <button className="icon-button" title={product.active ? 'Desativar' : 'Ativar'} onClick={() => toggleActive(product)}>
                  {product.active ? <CircleSlash size={17} /> : <CheckCircle2 size={17} />}
                </button>
                <button className="icon-button" title="Editar" onClick={() => openEdit(product)}><Pencil size={17} /></button>
                <button className="icon-button danger" title="Excluir" onClick={() => remove(product)}><Trash2 size={17} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}>
          <div className="modal">
            <div className="modal-head"><h2>{editing === 'new' ? 'Novo produto' : 'Editar produto'}</h2><button className="icon-button" onClick={() => setEditing(null)}>✕</button></div>
            <form onSubmit={save} className="modal-form">
              <Field label="Nome"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></Field>
              <Field label="Descrição"><textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <Field label="Foto do produto" hint="JPG, PNG, WEBP ou GIF até 5 MB.">
                <div className="image-field">
                  <label className="button button--ghost button--sm">
                    <ImageIcon size={15} /> {form.image_url ? 'Trocar foto' : 'Escolher foto'}
                    <input type="file" accept="image/*" onChange={changeImage} hidden />
                  </label>
                  {form.image_url && <img src={form.image_url} alt="Prévia do produto" className="image-preview" />}
                </div>
              </Field>
              <div className="form-row">
                <Field label="Preço (R$)"><input type="number" step="0.01" min="0" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required /></Field>
                <Field label="Estoque"><input type="number" min="0" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} required /></Field>
              </div>
              <div className="form-row">
                <Field label="Categoria"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="Ex.: Bebidas" /></Field>
                <Field label="Emoji"><input value={form.emoji} onChange={(event) => setForm({ ...form, emoji: event.target.value })} maxLength={8} /></Field>
              </div>
              <div className="form-row">
                <Field label="Preparo (minutos)"><input type="number" min="0" value={form.preparation_minutes} onChange={(event) => setForm({ ...form, preparation_minutes: event.target.value })} /></Field>
                <Field label="Status">
                  <select value={form.active ? '1' : '0'} onChange={(event) => setForm({ ...form, active: event.target.value === '1' })}>
                    <option value="1">Ativo</option><option value="0">Inativo</option>
                  </select>
                </Field>
              </div>
              <div className="modal-actions">
                <button type="button" className="button button--ghost" onClick={() => setEditing(null)}>Cancelar</button>
                <button className="button button--primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar produto'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
