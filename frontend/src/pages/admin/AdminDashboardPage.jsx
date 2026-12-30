import { useEffect, useState } from 'react';
import { ArrowUpRight, Boxes, ClipboardList, Package, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { PageHeading, Panel, StatCard, StatusNotice, LoadingState, DataTable } from '../../components/admin/AdminUi';

const money = (amount) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(amount || 0));

export function AdminDashboardPage({ admin }) {
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canViewOrders = admin.roles.includes('super_admin') || admin.permissions.includes('orders.view');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [summaryResponse, orderResponse] = await Promise.all([
        apiClient.get('/admin/dashboard/summary'),
        canViewOrders
          ? apiClient.get('/admin/orders?page=1&limit=6&status=all')
          : Promise.resolve({ data: [] }),
      ]);
      setSummary(summaryResponse.data.summary);
      setOrders(orderResponse.data || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <PageHeading eyebrow="Business at a glance" title={`Good day, ${admin.fullName.split(' ')[0]}`} description="A real-time snapshot of your store activity and today's priorities." actions={<button onClick={load} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Refresh data</button>} />
      <StatusNotice error={error} />
      {loading && !summary ? <LoadingState /> : summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Revenue · last 30 days" value={money(summary.revenueLast30Days)} note="Non-cancelled order totals" icon={TrendingUp} />
            <StatCard label="Orders today" value={summary.ordersToday} note={`${summary.totalOrders} total orders`} icon={ClipboardList} tone="blue" />
            <StatCard label="Awaiting action" value={summary.pendingOrders} note="Orders currently pending" icon={Boxes} tone="amber" />
            <StatCard label="Active products" value={summary.activeProducts} note={`${summary.outOfStockItems} tracked items out of stock`} icon={Package} tone="violet" />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_.6fr]">
            {canViewOrders && <Panel title="Recent orders" description="Latest orders from the storefront" action={<Link to="/admin/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">All orders <ArrowUpRight size={14} /></Link>}>
              <DataTable loading={false} rows={orders} empty={{ title: 'No orders to show', body: 'New customer orders will appear here.' }} columns={[
                { key: 'orderNumber', label: 'Order', render: (row) => <span className="font-semibold text-slate-900">{row.orderNumber}</span> },
                { key: 'customerName', label: 'Customer', render: (row) => row.customerName || 'Restricted' },
                { key: 'placedAt', label: 'Placed', render: (row) => new Date(row.placedAt).toLocaleDateString() },
                { key: 'total', label: 'Total', render: (row) => money(row.total) },
                { key: 'orderStatus', label: 'Status', render: (row) => <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize">{row.orderStatus}</span> },
              ]} />
            </Panel>}
            <Panel title="Quick access" description="Common store operations">
              <div className="space-y-2">
                {[
                  ['/admin/products', 'Review catalog', 'Update product details and imagery'],
                  ['/admin/inventory', 'Check stock', 'Review movements and low stock'],
                  ...(canViewOrders ? [['/admin/orders', 'Process orders', 'Update fulfillment status']] : []),
                ].map(([to, label, detail]) => <Link key={to} to={to} className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 transition hover:border-emerald-200 hover:bg-emerald-50/40"><span><span className="block text-sm font-semibold text-slate-800">{label}</span><span className="mt-1 block text-xs text-slate-500">{detail}</span></span><ArrowUpRight size={16} className="text-slate-400" /></Link>)}
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
