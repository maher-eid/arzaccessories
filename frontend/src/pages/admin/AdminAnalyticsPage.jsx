import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Coins, ShoppingBag, TrendingUp } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { PageHeading, Panel, StatCard, StatusNotice, TextField, SelectField, Button, LoadingState } from '../../components/admin/AdminUi';

const money = (value) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(value || 0));
const dateInput = (date) => date.toISOString().slice(0, 10);

function SalesChart({ rows }) {
  const points = useMemo(() => {
    if (!rows.length) return '';
    const values = rows.map((row) => Number(row.revenue));
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = Math.max(1, max - min);
    return values.map((value, index) => {
      const x = rows.length === 1 ? 50 : (index / (rows.length - 1)) * 100;
      const y = 90 - ((value - min) / range) * 78;
      return `${x},${y}`;
    }).join(' ');
  }, [rows]);
  return <div className="relative h-64 overflow-hidden rounded-xl bg-gradient-to-b from-emerald-50 to-white p-3"><div className="absolute inset-x-3 top-1/4 border-t border-dashed border-slate-200" /><div className="absolute inset-x-3 top-2/4 border-t border-dashed border-slate-200" /><div className="absolute inset-x-3 top-3/4 border-t border-dashed border-slate-200" /><svg viewBox="0 0 100 100" preserveAspectRatio="none" className="relative h-full w-full overflow-visible"><defs><linearGradient id="salesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#059669" stopOpacity=".22" /><stop offset="100%" stopColor="#059669" stopOpacity="0" /></linearGradient></defs>{rows.length > 1 && <polygon points={`0,100 ${points} 100,100`} fill="url(#salesFill)" />}{rows.length > 1 && <polyline points={points} fill="none" stroke="#047857" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}{rows.map((row, index) => <circle key={row.period} cx={rows.length === 1 ? 50 : (index / (rows.length - 1)) * 100} cy={90 - ((Number(row.revenue) - Math.min(...rows.map((item) => Number(item.revenue)), 0)) / Math.max(1, Math.max(...rows.map((item) => Number(item.revenue))) - Math.min(...rows.map((item) => Number(item.revenue)), 0))) * 78} r="1.5" fill="#047857" />)}</svg><div className="absolute inset-x-4 bottom-2 flex justify-between text-[10px] text-slate-400"><span>{rows[0]?.period || ''}</span><span>{rows[Math.floor(rows.length / 2)]?.period || ''}</span><span>{rows.at(-1)?.period || ''}</span></div></div>;
}

export function AdminAnalyticsPage() {
  const now = new Date();
  const start = new Date(now.getTime() - 29 * 86400000);
  const [from, setFrom] = useState(dateInput(start));
  const [to, setTo] = useState(dateInput(now));
  const [groupBy, setGroupBy] = useState('day');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const result = await apiClient.get(`/admin/analytics/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&groupBy=${groupBy}`);
      setAnalytics(result.data.analytics);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <PageHeading eyebrow="Financial performance" title="Revenue & profit" description="Sales figures are calculated from completed, non-cancelled orders. Profit is withheld when cost data is incomplete." />
      <StatusNotice error={error} />
      <Panel title="Report range" description="Choose the reporting period and interval." className="mb-6">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <TextField type="date" label="From" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
          <TextField type="date" label="To" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
          <SelectField label="Group results" value={groupBy} onChange={(event) => setGroupBy(event.target.value)}><option value="day">Daily</option><option value="month">Monthly</option></SelectField>
          <Button onClick={load}><CalendarDays size={16} />Run report</Button>
        </div>
      </Panel>
      {loading && !analytics ? <LoadingState /> : analytics && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Net order revenue" value={money(analytics.totals.revenue)} note={`${analytics.totals.orderCount} completed orders`} icon={TrendingUp} />
            <StatCard label="Cost of goods" value={money(analytics.totals.costOfGoods)} note="Recorded product costs" icon={Coins} tone="amber" />
            <StatCard label="Gross profit" value={analytics.totals.grossProfit === null ? '—' : money(analytics.totals.grossProfit)} note={analytics.totals.unpricedItems ? `${analytics.totals.unpricedItems} units have no recorded cost` : 'Revenue less recorded cost'} icon={ShoppingBag} tone="violet" />
            <StatCard label="Unpriced units" value={analytics.totals.unpricedItems} note="Profit omitted when cost data is incomplete" icon={CalendarDays} tone="blue" />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
            <Panel title="Revenue trend" description={`${analytics.range.from} through ${analytics.range.to}`}>
              {analytics.series.length ? <SalesChart rows={analytics.series} /> : <p className="py-12 text-center text-sm text-slate-500">No completed sales in this period.</p>}
            </Panel>
            <Panel title="Period breakdown" description="Revenue and gross profit by interval">
              <div className="max-h-80 space-y-3 overflow-y-auto">{analytics.series.map((row) => <div key={row.period} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3"><div><p className="text-sm font-semibold text-slate-800">{row.period}</p><p className="mt-1 text-xs text-slate-500">{row.orderCount} orders · cost {money(row.costOfGoods)}</p></div><div className="text-right"><p className="text-sm font-semibold text-slate-900">{money(row.revenue)}</p><p className="mt-1 text-xs text-emerald-800">{row.grossProfit === null ? 'Cost incomplete' : `Profit ${money(row.grossProfit)}`}</p></div></div>)}</div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
