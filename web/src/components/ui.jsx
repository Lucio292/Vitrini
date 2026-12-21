import { paymentStatusMeta, statusMeta } from '../api.js';

export function StatusBadge({ status }) {
  const meta = statusMeta[status] || { label: status, tone: 'info' };
  return <span className={`badge badge--${meta.tone}`}>{meta.label}</span>;
}

export function PaymentBadge({ status }) {
  const meta = paymentStatusMeta[status] || { label: 'Pagamento pendente', tone: 'warning' };
  return <span className={`badge badge--${meta.tone}`}>{meta.label}</span>;
}

export function Spinner({ label = 'Carregando...' }) {
  return <div className="loading"><span className="spinner" /> {label}</div>;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      {Icon && <div className="empty-icon"><Icon size={28} /></div>}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, description, right }) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
