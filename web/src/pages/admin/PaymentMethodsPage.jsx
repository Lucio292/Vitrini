import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Plus, Pencil, Trash2, Store, Check } from 'lucide-react';
import { get, post, patch, del, put } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Field, Spinner, EmptyState } from '../../components/ui.jsx';

const kindLabels = {
  pix: 'Pix',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
  cash: 'Dinheiro',
  voucher: 'Vale-presente',
  other: 'Outro',
};

const emptyForm = { name: '', kind: 'pix', description: '', emoji: '💳', active: true };

export default function PaymentMethodsPage() {
  const { user, isPlatformAdmin } = useAuth();
  const notify = useToast();
  const [stores, setStores] = useState([]);
  const [selectedStore, setSelectedStore] = useState(user.store_id ? String(user.store_id) : '');
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState('');

  const targetStoreId = isPlatformAdmin ? selectedStore : user.store_id;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = `?all=1${targetStoreId ? `&storeId=${targetStoreId}` : ''}`;
      const [methodData, storeData] = await Promise.all([
        get(`/payment-methods${query}`),
        isPlatformAdmin ? get('/stores?all=1') : Promise.resolve([]),
      ]);
      setMethods(methodData);
      if (isPlatformAdmin) {
        setStores(storeData);
        setSelectedStore((current) => current || (storeData[0] ? String(storeData[0].id) : ''));
      }
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isPlatformAdmin, targetStoreId, notify]);

  useEffect(() => { load(); }, [load]);

  const saveMethod = async (event) => {
    event.preventDefault();
    setBusy('save');
    try {
      const payload = { ...form, active: form.active };
      if (editing) await patch(`/payment-methods/${editing}`, payload);
      else await post('/payment-methods', payload);
      notify(editing ? 'Forma de pagamento atualizada!' : 'Forma de pagamento cadastrada!');
      setForm(emptyForm);
      setEditing(null);
      await load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(''); }
  };

  const remove = async (method) => {
    if (!window.confirm(`Desativar "${method.name}"? Ela não poderá mais ser escolhida em novos pedidos.`)) return;
    setBusy(`remove-${method.id}`);
    try {
      await del(`/payment-methods/${method.id}`);
      notify('Forma de pagamento desativada.');
      if (editing === method.id) { setEditing(null); setForm(emptyForm); }
      await load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(''); }
  };

  const toggleStoreMethod = async (method) => {
    if (!targetStoreId) {
      notify('Selecione uma loja primeiro.', 'error');
      return;
    }
    const accepted = new Set(methods.filter((item) => item.accepted).map((item) => item.id));
    if (accepted.has(method.id)) accepted.delete(method.id);
    else accepted.add(method.id);

    setBusy(`store-${method.id}`);
    try {
      await put(`/stores/${targetStoreId}/payment-methods`, { methodIds: [...accepted] });
      notify(`${method.name} ${accepted.has(method.id) ? 'ativada' : 'desativada'} para esta loja.`);
      await load();
    } catch (error) {
      notify(error.message, 'error');
    } finally { setBusy(''); }
  };

  const storeName = stores.find((store) => String(store.id) === String(targetStoreId))?.name;

  return (
    <div>
      <div className="card toolbar-card">
        <div className="card-head">
          <h2><CreditCard size={18} /> Formas de pagamento</h2>
          <span className="muted">{methods.length} cadastradas</span>
        </div>
        {isPlatformAdmin ? (
          <Field label="Loja para configurar">
            <select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)}>
              <option value="">Selecione uma loja</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.emoji} {store.name}</option>)}
            </select>
          </Field>
        ) : (
          <p className="muted">Escolha quais formas de pagamento a sua loja aceita. Os clientes verão apenas as opções marcadas.</p>
        )}
      </div>

      {isPlatformAdmin && (
        <div className="card">
          <div className="card-head">
            <h2><Plus size={18} /> Cadastro de formas de pagamento</h2>
            <span className="muted">Disponíveis para todas as lojas habilitarem</span>
          </div>
          <form onSubmit={saveMethod} className="modal-form">
            <div className="form-row">
              <Field label="Nome"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} placeholder="Ex.: Pix" /></Field>
              <Field label="Tipo">
                <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
                  {Object.entries(kindLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </Field>
            </div>
            <div className="form-row">
              <Field label="Emoji"><input value={form.emoji} onChange={(event) => setForm({ ...form, emoji: event.target.value })} maxLength={8} /></Field>
              <Field label="Status">
                <select value={form.active ? '1' : '0'} onChange={(event) => setForm({ ...form, active: event.target.value === '1' })}>
                  <option value="1">Ativa</option>
                  <option value="0">Inativa</option>
                </select>
              </Field>
            </div>
            <Field label="Descrição"><textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Ex.: pagamento na retirada" /></Field>
            <div className="form-actions">
              {editing && <button type="button" className="button button--ghost" onClick={() => { setEditing(null); setForm(emptyForm); }}>Cancelar edição</button>}
              <button className="button button--primary" disabled={busy === 'save'}>
                {busy === 'save' ? 'Salvando...' : editing ? 'Atualizar forma de pagamento' : 'Cadastrar forma de pagamento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isPlatformAdmin && (
        <div className="card">
          <div className="card-head"><h2><CreditCard size={18} /> Catálogo</h2></div>
          {loading ? <Spinner label="Carregando..." /> : methods.length === 0 ? (
            <EmptyState title="Nenhuma forma de pagamento" description="Cadastre a primeira forma de pagamento acima." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Forma</th><th>Tipo</th><th>Descrição</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {methods.map((method) => (
                    <tr key={method.id}>
                      <td><strong>{method.emoji} {method.name}</strong></td>
                      <td>{kindLabels[method.kind] || method.kind}</td>
                      <td className="muted">{method.description || '—'}</td>
                      <td><span className={`tag ${method.active ? '' : 'tag--muted'}`}>{method.active ? 'Ativa' : 'Inativa'}</span></td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-button"
                            title="Editar"
                            onClick={() => {
                              setEditing(method.id);
                              setForm({ name: method.name, kind: method.kind, description: method.description, emoji: method.emoji, active: method.active });
                            }}
                          ><Pencil size={16} /></button>
                          <button className="icon-button danger" title="Desativar" disabled={busy === `remove-${method.id}`} onClick={() => remove(method)}><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <h2><Store size={18} /> Aceitas {storeName ? `por ${storeName}` : 'pela loja'}</h2>
          <span className="muted">Marcadas aparecem no checkout</span>
        </div>
        {loading ? <Spinner label="Carregando..." /> : !targetStoreId ? (
          <EmptyState title="Selecione uma loja" description="Escolha a loja para configurar as formas aceitas." />
        ) : methods.length === 0 ? (
          <EmptyState title="Nenhuma forma disponível" description="Cadastre formas de pagamento no catálogo acima." />
        ) : (
          <div className="payment-switch-list">
            {methods.map((method) => (
              <label key={method.id} className={`payment-switch-row ${method.accepted ? 'is-on' : ''}`}>
                <input
                  type="checkbox"
                  checked={method.accepted}
                  disabled={!method.active || Boolean(busy)}
                  onChange={() => toggleStoreMethod(method)}
                />
                <span className="payment-method-emoji">{method.emoji}</span>
                <span className="payment-switch-info">
                  <strong>{method.name}</strong>
                  <small>{method.description || kindLabels[method.kind] || 'Pagamento na loja'}</small>
                </span>
                {method.accepted && <span className="payment-switch-check"><Check size={15} /></span>}
                {!method.active && <span className="tag tag--muted">Inativa</span>}
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
