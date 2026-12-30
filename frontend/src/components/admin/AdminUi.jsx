import { AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react';

export function PageHeading({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[11px] font-semibold uppercase tracking-[.2em] text-[#000919]">{eyebrow || 'Store operations'}</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}</div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, action, children, className = '' }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}><div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"><div>{title && <h2 className="font-semibold text-slate-900">{title}</h2>}{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}</div>{action}</div><div className="p-5 sm:p-6">{children}</div></section>;
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles = variant === 'secondary'
    ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
    : variant === 'danger'
      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
      : 'bg-[#000919] text-white hover:bg-[#0F1E3A]';
  return <button className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`} {...props}>{children}</button>;
}

export function TextField({ label, className = '', ...props }) {
  return <label className={`block space-y-1.5 text-xs font-semibold text-slate-600 ${className}`}>{label}<input className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#000919] focus:ring-4 focus:ring-[#000919]/10" {...props} /></label>;
}

export function SelectField({ label, children, className = '', ...props }) {
  return <label className={`block space-y-1.5 text-xs font-semibold text-slate-600 ${className}`}>{label}<select className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 outline-none transition focus:border-[#000919] focus:ring-4 focus:ring-[#000919]/10" {...props}>{children}</select></label>;
}

export function StatusNotice({ error, success, onDismiss }) {
  if (!error && !success) return null;
  return <div role={error ? 'alert' : 'status'} className={`mb-5 flex items-start gap-2 rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error ? <AlertCircle size={17} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={17} className="mt-0.5 shrink-0" />}<span className="flex-1">{error || success}</span>{onDismiss && <button onClick={onDismiss} className="text-xs underline">Dismiss</button>}</div>;
}

export function LoadingState({ label = 'Loading data…' }) {
  return <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle size={17} className="animate-spin" />{label}</div>;
}

export function EmptyState({ title = 'Nothing here yet', body = 'Data will appear here when it is available.' }) {
  return <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-12 text-center"><p className="font-semibold text-slate-800">{title}</p><p className="mt-1 text-sm text-slate-500">{body}</p></div>;
}

export function DataTable({ columns, rows, rowKey = 'id', empty, loading }) {
  if (loading) return <LoadingState />;
  if (!rows.length) return <EmptyState {...empty} />;
  return <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">{columns.map((col) => <th key={col.key} className="px-3 py-3 font-semibold">{col.label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={typeof rowKey === 'function' ? rowKey(row, index) : row[rowKey]} className="align-middle hover:bg-slate-50/80">{columns.map((col) => <td key={col.key} className="px-3 py-3.5 text-slate-700">{col.render ? col.render(row) : row[col.key]}</td>)}</tr>)}</tbody></table></div>;
}

export function StatCard({ label, value, note, icon: Icon, tone = 'emerald' }) {
  const tones = { emerald: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800', blue: 'bg-blue-50 text-blue-800', violet: 'bg-violet-50 text-violet-800' };
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{value}</p></div>{Icon && <span className={`rounded-xl p-2.5 ${tones[tone]}`}><Icon size={18} /></span>}</div>{note && <p className="mt-3 text-xs text-slate-500">{note}</p>}</div>;
}
