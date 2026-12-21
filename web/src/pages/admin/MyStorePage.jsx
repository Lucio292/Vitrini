import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, Image as ImageIcon, Save, ExternalLink, PackagePlus, MapPin } from 'lucide-react';
import { get, patch, uploadImage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

export default function MyStorePage() {
  const { user } = useAuth();
  const notify = useToast();
  const [store, setStore] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!user?.store_id) {
      setLoading(false);
      return;
    }
    try {
      const data = await get(`/stores/${user.store_id}`);
      setStore(data);
      setForm({
        name: data.name,
        category: data.category,
        description: data.description || '',
        floor: data.floor || '',
        unit: data.unit || '',
        emoji: data.emoji || '🏬',
        color: data.color || '#ff6b35',
        image_url: data.image_url || '',
      });
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="card"><Spinner label="Carregando sua loja..." /></div>;
  if (!user?.store_id) {
    return (
      <EmptyState
        icon={Store}
        title="Selecione uma loja"
        description="Como administrador da plataforma, você gerencia todas as lojas pela área Lojas."
        action={<Link to="/admin/lojas" className="button button--primary">Ver lojas</Link>}
      />
    );
  }
  if (!form) {
    return <EmptyState icon={Store} title="Loja não encontrada" description="Não foi possível carregar os dados da sua loja." />;
  }

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const changeImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setForm((current) => ({ ...current, image_url: url }));
      notify('Foto enviada! Clique em salvar para publicar.');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await patch(`/stores/${store.id}`, form);
      setStore((current) => ({ ...current, ...updated }));
      notify('Dados da loja atualizados!');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="store-profile">
      <div className="card store-profile-preview" style={{ '--store-color': form.color }}>
        <div className="store-profile-cover">
          {form.image_url ? <img src={form.image_url} alt="Prévia da capa da loja" /> : <span>{form.emoji}</span>}
          <span className="store-cover-badge">{form.emoji} {form.category || 'Sua loja'}</span>
        </div>
        <div className="store-profile-info">
          <span className="eyebrow">Prévia da vitrine</span>
          <h2>{form.name || 'Nome da loja'}</h2>
          <p>{form.description || 'Sua descrição aparecerá aqui para os clientes.'}</p>
          <span className="muted store-profile-location"><MapPin size={14} /> {form.floor || 'Piso'} · {form.unit || 'Unidade'}</span>
          <div className="store-profile-actions">
            <Link to={`/loja/${store.id}`} className="button button--ghost button--sm"><ExternalLink size={15} /> Ver vitrine</Link>
            <Link to={`/admin/produtos?storeId=${store.id}`} className="button button--primary button--sm"><PackagePlus size={15} /> Cadastrar produtos</Link>
          </div>
        </div>
      </div>

      <form className="card modal-form store-profile-form" onSubmit={save}>
        <div className="card-head">
          <h2><Store size={18} /> Dados da loja</h2>
          <span className="muted">Aparecem na vitrine do cliente</span>
        </div>
        <div className="form-row">
          <Field label="Nome da loja"><input value={form.name} onChange={update('name')} required minLength={2} maxLength={100} /></Field>
          <Field label="Categoria"><input value={form.category} onChange={update('category')} required minLength={2} maxLength={60} /></Field>
        </div>
        <Field label="Descrição"><textarea rows={3} maxLength={500} value={form.description} onChange={update('description')} placeholder="O que sua loja oferece?" /></Field>
        <div className="form-row">
          <Field label="Piso">
            <select value={form.floor} onChange={update('floor')}>
              <option value="">Selecione</option>
              {['Térreo', '1º andar', '2º andar', '3º andar', 'Subsolo'].map((item) => <option key={item} value={item}>{item}</option>)}
              {form.floor && !['Térreo', '1º andar', '2º andar', '3º andar', 'Subsolo'].includes(form.floor) && <option value={form.floor}>{form.floor}</option>}
            </select>
          </Field>
          <Field label="Unidade"><input value={form.unit} onChange={update('unit')} maxLength={60} placeholder="Ex.: Loja 101" /></Field>
        </div>
        <div className="form-row">
          <Field label="Emoji"><input value={form.emoji} onChange={update('emoji')} maxLength={8} /></Field>
          <Field label="Cor da marca"><input type="color" value={form.color} onChange={update('color')} /></Field>
        </div>
        <Field label="Foto de capa" hint="JPG, PNG, WEBP ou GIF até 5 MB. Use uma imagem nítida da loja ou dos produtos.">
          <div className="image-field">
            <label className="button button--ghost button--sm">
              <ImageIcon size={15} /> {uploading ? 'Enviando...' : form.image_url ? 'Trocar foto' : 'Escolher foto'}
              <input type="file" accept="image/*" onChange={changeImage} hidden disabled={uploading} />
            </label>
            {form.image_url && <img src={form.image_url} alt="Prévia da loja" className="image-preview image-preview--lg" />}
          </div>
        </Field>
        <div className="form-actions">
          <button className="button button--primary" disabled={saving}><Save size={16} /> {saving ? 'Salvando...' : 'Salvar alterações'}</button>
        </div>
      </form>
    </div>
  );
}
