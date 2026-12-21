import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserCog, Plus, Trash2 } from 'lucide-react';
import { get, post, del } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

const emptyForm = { name: '', email: '', password: '', profile: 'platform', store_id: '' };

export default function AdminsPage() {
  const notify = useToast();
  const [stores, setStores] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [storeData, userData] = await Promise.all([get('/stores?all=1'), get('/users')]);
      setStores(storeData);
      setAdmins(userData.filter((user) => user.role !== 'customer'));
      setForm((current) => ({ ...current, store_id: current.store_id || (storeData[0] ? String(storeData[0].id) : '') }));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const create = async (event) => {
    event.preventDefault();
    setBusy('create');
    try {
      const isPlatform = form.profile === 'platform';
      await post('/users', {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.profile === 'staff' ? 'staff' : 'admin',
        store_id: isPlatform ? null : Number(form.store_id),
      });
      notify(isPlatform ? 'Administrador da plataforma criado!' : 'Usuário da loja criado!');
      setForm({ ...emptyForm, store_id: form.store_id });
      load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(''); }
  };

  const remove = async (user) => {
    if (!window.confirm(`Remover o acesso de ${user.name}?`)) return;
    try {
      await del(`/users/${user.id}`);
      notify('Acesso removido.');
      load();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head"><h2><ShieldCheck size={18} /> Administradores cadastrados</h2><span className="muted">{admins.length} usuários</span></div>
        {loading ? <Spinner label="Carregando..." /> : admins.length === 0 ? (
          <EmptyState title="Nenhum administrador" description="Cadastre um administrador para a plataforma ou para uma loja." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Loja</th><th /></tr></thead>
              <tbody>
                {admins.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.name}</strong></td>
                    <td>{user.email}</td>
                    <td><span className="tag">{user.role === 'admin' ? (user.store_id ? 'Admin da loja' : 'Admin da plataforma') : 'Funcionário'}</span></td>
                    <td>{user.store_name || 'Shopping inteiro'}</td>
                    <td><button className="icon-button danger" title="Remover acesso" onClick={() => remove(user)}><Trash2 size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h2><UserCog size={18} /> <Plus size={14} /> Cadastrar administrador</h2></div>
        <form onSubmit={create} className="modal-form">
          <Field label="Nome completo"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></Field>
          <Field label="E-mail"><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></Field>
          <div className="form-row">
            <Field label="Senha"><input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={6} /></Field>
            <Field label="Perfil">
              <select value={form.profile} onChange={(event) => setForm({ ...form, profile: event.target.value })}>
                <option value="platform">Administrador da plataforma</option>
                <option value="store-admin">Administrador da loja</option>
                <option value="staff">Funcionário da loja</option>
              </select>
            </Field>
          </div>
          {form.profile !== 'platform' && (
            <Field label="Loja">
              <select value={form.store_id} onChange={(event) => setForm({ ...form, store_id: event.target.value })} required>
                <option value="">Selecione a loja</option>
                {stores.map((store) => <option key={store.id} value={store.id}>{store.emoji} {store.name}</option>)}
              </select>
            </Field>
          )}
          <button className="button button--primary button--block" disabled={busy === 'create'}>{busy === 'create' ? 'Criando...' : 'Criar administrador'}</button>
        </form>
      </div>
    </div>
  );
}
