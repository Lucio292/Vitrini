import { useCallback, useEffect, useState } from 'react';
import { Users, UserPlus, Mail, CalendarDays } from 'lucide-react';
import { get, post } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

const emptyForm = { name: '', email: '', password: '' };

export default function PublicPage() {
  const notify = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setCustomers(await get('/users?role=customer'));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await post('/users', { ...form, role: 'customer', store_id: null });
      notify('Cliente cadastrado! Ele já pode entrar e fazer pedidos.');
      setForm(emptyForm);
      load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head"><h2><Users size={18} /> Público cadastrado</h2><span className="muted">{customers.length} clientes</span></div>
        {loading ? <Spinner label="Carregando clientes..." /> : customers.length === 0 ? (
          <EmptyState title="Nenhum cliente cadastrado" description="Cadastre clientes pelo formulário abaixo ou deixe que eles se registrem na tela de login." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th></tr></thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    <td><strong>{customer.name}</strong></td>
                    <td><Mail size={13} /> {customer.email}</td>
                    <td><span className="tag">Cliente</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h2><UserPlus size={18} /> Cadastrar cliente (público)</h2></div>
        <form onSubmit={create} className="modal-form">
          <div className="form-row">
            <Field label="Nome completo"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} placeholder="Nome do cliente" /></Field>
            <Field label="E-mail"><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required placeholder="cliente@email.com" /></Field>
          </div>
          <Field label="Senha inicial" hint="Mínimo de 6 caracteres. Envie as credenciais ao cliente.">
            <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={6} />
          </Field>
          <button className="button button--primary button--block" disabled={busy}>{busy ? 'Cadastrando...' : 'Cadastrar cliente'}</button>
        </form>
        <p className="muted padded"><CalendarDays size={13} /> Clientes também podem se cadastrar sozinhos na tela de login.</p>
      </div>
    </div>
  );
}
