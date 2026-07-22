import { useState, useEffect, useCallback } from 'react';
import { Settings as SettingsIcon, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import api from '../services/api';
import NutpNdtpZoneRules from './NutpNdtpZoneRules';

const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN1'];

const SUB_TABS = [
  { id: 'lookback',      label: 'Lookback' },
  { id: 'stoploss-zones', label: 'Stoploss Zones' },
];

function LookbackRow({ timeframe, value, onSave, saving }) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => { setDraft(String(value)); }, [value]);

  const dirty = draft !== String(value);

  return (
    <div className="flex items-center gap-3 py-2 px-3 rounded bg-gray-800/40">
      <span className="text-xs font-mono text-gray-300 w-14 shrink-0">{timeframe}</span>
      <input
        type="number"
        min="0"
        step="1"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        className="text-xs rounded px-2 py-1 bg-gray-900 border border-gray-700 text-white w-24"
      />
      <span className="text-xs text-gray-500">candles</span>
      <button
        onClick={() => onSave(timeframe, parseInt(draft, 10) || 0)}
        disabled={!dirty || saving === timeframe}
        className="ml-auto text-xs px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40"
      >
        {saving === timeframe ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

function LookbackPanel() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [saving, setSaving]     = useState(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getLookbackSettings();
      setSettings(data?.settings ?? {});
    } catch (err) {
      setError(err?.message ?? 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const handleSave = useCallback(async (timeframe, lookback_plans) => {
    setSaving(timeframe);
    try {
      await api.updateLookbackSetting(timeframe, lookback_plans);
      setSettings(prev => ({ ...prev, [timeframe]: lookback_plans }));
    } catch (err) {
      setError(err?.message ?? 'Save failed.');
    } finally {
      setSaving(null);
    }
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end">
        <button
          onClick={fetchSettings}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700
            border border-gray-700 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20 gap-3 text-gray-400">
          <Loader2 size={20} className="animate-spin" />
          <span className="text-sm">Loading settings…</span>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-red-800 bg-red-950/30 text-red-300">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <div className="rounded-xl border-l-4 border-blue-600 bg-gray-900/50 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold tracking-widest text-gray-300 uppercase">Lookback</h3>
            <p className="text-xs text-gray-500 mt-1">
              How many candles of each timeframe to silently process before a requested start date, so merge-chain
              state is correctly rebuilt before real output begins.
            </p>
          </div>
          <div className="divide-y divide-gray-800/60 space-y-1">
            {TIMEFRAMES.map(tf => (
              <LookbackRow
                key={tf}
                timeframe={tf}
                value={settings[tf] ?? 50}
                onSave={handleSave}
                saving={saving}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Settings() {
  const [subTab, setSubTab] = useState('lookback');

  return (
    <div className="p-6 space-y-6 text-white max-w-5xl mx-auto">
      <div className="flex items-center gap-3">
        <SettingsIcon size={22} className="text-blue-400 shrink-0" />
        <div>
          <h1 className="text-xl font-bold">Settings</h1>
          <p className="text-xs text-gray-400 mt-0.5">Global configuration</p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              subTab === t.id
                ? 'bg-blue-600 text-white'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'lookback' && <LookbackPanel />}
      {subTab === 'stoploss-zones' && <NutpNdtpZoneRules />}
    </div>
  );
}
