import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button, Panel, StatusNotice, TextField } from './AdminUi';

const emptyArea = { areaName: '', cityName: '', shippingFee: '', isActive: true };

export function ShippingSettings() {
  const [config, setConfig] = useState({ defaultFee: 4, areas: [] });
  const [newArea, setNewArea] = useState(emptyArea);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get('/admin/settings/shipping');
      setConfig(response.data.shipping);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function perform(action, message) {
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const response = await action();
      if (response?.data?.shipping) setConfig(response.data.shipping);
      setSuccess(message);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function updateArea(id, field, value) {
    setConfig((current) => ({
      ...current,
      areas: current.areas.map((area) => area.id === id ? { ...area, [field]: value } : area),
    }));
  }

  async function saveArea(area) {
    return perform(
      () => apiClient.put(`/admin/settings/shipping/areas/${area.id}`, {
        areaName: area.areaName,
        cityName: area.cityName || null,
        shippingFee: area.shippingFee === '' ? null : Number(area.shippingFee),
        isActive: Boolean(area.isActive),
      }),
      `${area.areaName} delivery settings saved.`
    );
  }

  async function addArea(event) {
    event.preventDefault();
    const saved = await perform(
      () => apiClient.post('/admin/settings/shipping/areas', {
        ...newArea,
        cityName: newArea.cityName || null,
        shippingFee: newArea.shippingFee === '' ? null : Number(newArea.shippingFee),
      }),
      'Delivery area added.'
    );
    if (saved) setNewArea(emptyArea);
  }

  async function deleteArea(area) {
    if (!window.confirm(`Delete delivery area "${area.areaName}"? Existing orders retain their recorded fee.`)) return;
    await perform(
      () => apiClient.delete(`/admin/settings/shipping/areas/${area.id}`),
      'Delivery area deleted.'
    );
  }

  async function saveDefaultFee(event) {
    event.preventDefault();
    await perform(
      () => apiClient.put('/admin/settings/shipping', { defaultFee: Number(config.defaultFee) }),
      'Default delivery fee saved.'
    );
  }

  return (
    <Panel title="Shipping" description="Fees are recalculated by the backend and snapshotted on each order. Unpriced areas use the standard fee until configured.">
      <StatusNotice error={error} success={success} />
      {loading ? <p className="text-sm text-slate-500">Loading shipping configuration…</p> : (
        <div className="space-y-6">
          <form onSubmit={saveDefaultFee} className="flex flex-wrap items-end gap-3">
            <TextField
              label="Standard delivery fee (USD)"
              type="number"
              min="0"
              step="0.01"
              required
              value={config.defaultFee}
              onChange={(event) => setConfig((current) => ({ ...current, defaultFee: event.target.value }))}
            />
            <Button type="submit" disabled={saving}><Save size={15} />Save standard fee</Button>
          </form>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800">Delivery areas</h3>
            {config.areas.map((area) => (
              <div key={area.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[1fr_1fr_150px_auto_auto] md:items-end">
                <TextField label="Area" value={area.areaName} onChange={(event) => updateArea(area.id, 'areaName', event.target.value)} />
                <TextField label="City (optional)" value={area.cityName} onChange={(event) => updateArea(area.id, 'cityName', event.target.value)} />
                <TextField
                  label="Fee (blank = standard)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={area.shippingFee ?? ''}
                  onChange={(event) => updateArea(area.id, 'shippingFee', event.target.value)}
                />
                <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={area.isActive} onChange={(event) => updateArea(area.id, 'isActive', event.target.checked)} />
                  Enabled
                </label>
                <div className="flex gap-2">
                  <Button type="button" disabled={saving} onClick={() => saveArea(area)}><Save size={15} />Save</Button>
                  <Button type="button" variant="danger" disabled={saving} onClick={() => deleteArea(area)} aria-label={`Delete ${area.areaName}`}><Trash2 size={15} /></Button>
                </div>
              </div>
            ))}
            {config.areas.length === 0 && <p className="text-sm text-slate-500">No delivery areas configured.</p>}
          </div>

          <form onSubmit={addArea} className="grid gap-3 rounded-xl border border-dashed border-slate-300 p-4 md:grid-cols-[1fr_1fr_150px_auto] md:items-end">
            <TextField label="New area" required value={newArea.areaName} onChange={(event) => setNewArea((current) => ({ ...current, areaName: event.target.value }))} />
            <TextField label="City (optional)" value={newArea.cityName} onChange={(event) => setNewArea((current) => ({ ...current, cityName: event.target.value }))} />
            <TextField label="Fee (blank = standard)" type="number" min="0" step="0.01" value={newArea.shippingFee} onChange={(event) => setNewArea((current) => ({ ...current, shippingFee: event.target.value }))} />
            <Button type="submit" disabled={saving}><Plus size={15} />Add area</Button>
          </form>
        </div>
      )}
    </Panel>
  );
}
