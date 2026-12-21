import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, Plus, MapPin, Package, Image as ImageIcon, PackagePlus, ArrowRight } from 'lucide-react';
import { get, post, uploadImage } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

const emptyStore = {
  name: '', category: '', description: '', unit: '', floor: '',
  emoji: '🏬', color: '#ff6b35', image_url: '',
};

export default function StoresPage() {
  const notify = useToast();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyStore);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setStores(await get('/stores?all=1'));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const changeImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy('image');
    try {
      const url = await uploadImage(file);
      setForm((current) => ({ ...current, image_url: url }));
      notify('Foto da loja enviada!');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const createStore = async (event) => {
    event.preventDefault();
    setBusy('store');
    try {
      await post('/stores', form);
      notify('Loja criada! Cadastre um administrador para ela na área de administradores.');
      setForm(emptyStore);
      load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(''); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head"><h2><Store size={18} /> Lojas cadastradas</h2><span className="muted">{stores.length} lojas</span></div>
        {loading ? <Spinner label="Carregando lojas..." /> : stores.length === 0 ? (
          <EmptyState title="Nenhuma loja cadastrada" description="Use o formulário abaixo para cadastrar a primeira loja." />
        ) : (
          <div className="store-admin-grid">
            {stores.map((store) => (
              <div key={store.id} className="store-admin-card">
                {store.image_url
                  ? <img src={store.image_url} alt="" className="store-admin-photo" />
                  : <span className="store-admin-emoji">{store.emoji}</span>}
                <div><strong>{store.name}</strong><small>{store.category}</small></div>
                <span className="muted"><MapPin size={13} /> {store.floor} · {store.unit}</span>
                <span className="muted"><Package size={13} /> {store.product_count} produtos {store.active ? '' : '· inativa'}</span>
                <Link to={`/admin/produtos?storeId=${store.id}`} className="link store-admin-link">
                  <PackagePlus size={14} /> Cadastrar produtos <ArrowRight size={13} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h2><Plus size={18} /> Cadastrar loja</h2></div>
        <form onSubmit={createStore} className="modal-form">
          <div className="form-row">
            <Field label="Nome da loja"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></Field>
            <Field label="Categoria"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} required minLength={2} placeholder="Ex.: Eletrônicos" /></Field>
          </div>
          <Field label="Descrição"><textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
          <div className="form-row">
            <Field label="Unidade"><input value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} placeholder="Loja 101" /></Field>
            <Field label="Piso"><input value={form.floor} onChange={(event) => setForm({ ...form, floor: event.target.value })} placeholder="1º andar" /></Field>
          </div>
          <div className="form-row">
            <Field label="Emoji"><input value={form.emoji} onChange={(event) => setForm({ ...form, emoji: event.target.value })} maxLength={8} /></Field>
            <Field label="Cor"><input type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} /></Field>
          </div>
          <Field label="Foto da loja" hint="JPG, PNG, WEBP ou GIF até 5 MB.">
            <div className="image-field">
              <label className="button button--ghost button--sm">
                <ImageIcon size={15} /> {form.image_url ? 'Trocar foto' : 'Escolher foto'}
                <input type="file" accept="image/*" onChange={changeImage} hidden />
              </label>
              {form.image_url && <img src={form.image_url} alt="Prévia da loja" className="image-preview" />}
            </div>
          </Field>
          <button className="button button--primary button--block" disabled={busy === 'store'}>{busy === 'store' ? 'Criando...' : 'Criar loja'}</button>
        </form>
      </div>
    </div>
  );
}
