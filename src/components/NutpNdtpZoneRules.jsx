import { useState, useEffect, useCallback } from 'react';
import { GitBranch, ToggleLeft, ToggleRight, Loader2, AlertCircle, RefreshCw, Plus, Trash2, ArrowUp, ArrowDown, Pencil } from 'lucide-react';
import api from '../services/api';
import { STATION_OPTIONS, SL_STATION_TABLE_OPTIONS, encodeSlOption, decodeSlOption } from '../utils/mergeThresholdBrackets';

const stationLabel = (value) => {
  if (value == null) return '—';
  return STATION_OPTIONS.find(o => o.value === value)?.label ?? value;
};

const slLabel = (station, table) => {
  if (station == null || table == null) return '(none — target only)';
  const suffix = table === 'above' ? 'TVHS' : 'TVLS';
  return `${stationLabel(station)} ${suffix}`;
};

function Toggle({ enabled, onToggle, disabled }) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      title={enabled ? 'Disable' : 'Enable'}
      className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded transition-colors
        ${enabled ? 'text-green-400 hover:text-green-300' : 'text-gray-500 hover:text-gray-400'}
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      {enabled ? <ToggleRight size={16} className="shrink-0" /> : <ToggleLeft size={16} className="shrink-0" />}
      <span>{enabled ? 'On' : 'Off'}</span>
    </button>
  );
}

function StationSelect({ value, onChange, options, allowWildcard, wildcardLabel }) {
  return (
    <select
      value={value ?? ''}
      onChange={e => onChange(e.target.value || null)}
      className="text-xs rounded px-1.5 py-1 bg-gray-900 border border-gray-700 text-white min-w-[110px]"
    >
      {allowWildcard && <option value="">{wildcardLabel}</option>}
      {options.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}

function SlSelect({ station, table, onChange }) {
  return (
    <select
      value={encodeSlOption(station, table)}
      onChange={e => onChange(decodeSlOption(e.target.value))}
      className="text-xs rounded px-1.5 py-1 bg-gray-900 border border-gray-700 text-white min-w-[150px]"
    >
      <option value="">None (target only)</option>
      {SL_STATION_TABLE_OPTIONS.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}

function ZoneRuleRow({ rule, index, count, onToggle, toggling, onDelete, deleting, onMove, moving, onSave, saving }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({
    zone_low_station: rule.zone_low_station,
    zone_high_station: rule.zone_high_station,
    sl_station: rule.sl_station,
    sl_table: rule.sl_table,
  });

  useEffect(() => {
    if (isEditing) {
      setDraft({
        zone_low_station: rule.zone_low_station,
        zone_high_station: rule.zone_high_station,
        sl_station: rule.sl_station,
        sl_table: rule.sl_table,
      });
    }
  }, [isEditing, rule.zone_low_station, rule.zone_high_station, rule.sl_station, rule.sl_table]);

  const isCatchAll = rule.zone_low_station == null && rule.zone_high_station == null;

  return (
    <div className={`rounded ${rule.is_enabled ? 'bg-gray-800/40' : 'bg-gray-900/30 opacity-60'}`}>
      <div className="flex items-center gap-3 py-2 px-3 flex-wrap">
        <div className="flex flex-col gap-0.5 shrink-0">
          <button onClick={() => onMove(rule.id, -1)} disabled={index === 0 || moving} className="text-gray-500 hover:text-gray-300 disabled:opacity-30">
            <ArrowUp size={12} />
          </button>
          <button onClick={() => onMove(rule.id, 1)} disabled={index === count - 1 || moving} className="text-gray-500 hover:text-gray-300 disabled:opacity-30">
            <ArrowDown size={12} />
          </button>
        </div>

        {!isEditing ? (
          <div className="flex-1 flex items-center gap-2 text-xs text-gray-300 flex-wrap">
            {isCatchAll ? (
              <span className="italic text-gray-400">Any position (catch-all)</span>
            ) : (
              <span className="font-mono">{stationLabel(rule.zone_low_station)} – {stationLabel(rule.zone_high_station)}</span>
            )}
            <span className="text-gray-600">→ SL</span>
            <span className="font-mono text-blue-400">
              {slLabel(rule.sl_station, rule.sl_table)}
            </span>
          </div>
        ) : (
          <div className="flex-1 flex items-center gap-2 flex-wrap">
            <StationSelect
              value={draft.zone_low_station}
              onChange={v => setDraft(d => ({ ...d, zone_low_station: v, zone_high_station: v == null ? null : d.zone_high_station }))}
              options={STATION_OPTIONS}
              allowWildcard
              wildcardLabel="Any position"
            />
            {draft.zone_low_station != null && (
              <>
                <span className="text-gray-500 text-xs">to</span>
                <StationSelect
                  value={draft.zone_high_station}
                  onChange={v => setDraft(d => ({ ...d, zone_high_station: v }))}
                  options={STATION_OPTIONS}
                />
              </>
            )}
            <span className="text-gray-500 text-xs">→ SL</span>
            <SlSelect
              station={draft.sl_station}
              table={draft.sl_table}
              onChange={({ sl_station, sl_table }) => setDraft(d => ({ ...d, sl_station, sl_table }))}
            />
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {isEditing ? (
            <>
              <button onClick={() => setIsEditing(false)} className="text-xs px-2 py-1 rounded text-gray-400 hover:text-gray-300">
                Cancel
              </button>
              <button
                onClick={() => onSave(rule.id, draft).then(() => setIsEditing(false))}
                disabled={saving === rule.id}
                className="text-xs px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
              >
                {saving === rule.id ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : (
            <button onClick={() => setIsEditing(true)} className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300">
              <Pencil size={12} /> Edit
            </button>
          )}
          <Toggle enabled={rule.is_enabled} onToggle={() => onToggle(rule.id)} disabled={toggling === rule.id} />
          <button
            onClick={() => onDelete(rule.id)}
            disabled={deleting === rule.id}
            className="text-red-400 hover:text-red-300 disabled:opacity-40"
            title="Delete"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

function PointTypeSection({ pointType, rules, onToggle, toggling, onDelete, deleting, onMove, moving, onSave, saving, onAdd, adding }) {
  const sorted = rules.slice().sort((a, b) => (a.zone_order ?? 0) - (b.zone_order ?? 0));
  return (
    <div className="rounded-xl border-l-4 border-blue-600 bg-gray-900/50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold tracking-widest text-gray-300 uppercase">{pointType} Zones</h3>
        <button
          onClick={() => onAdd(pointType)}
          disabled={adding}
          className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 disabled:opacity-50"
        >
          <Plus size={12} /> Add zone
        </button>
      </div>
      <div className="divide-y divide-gray-800/60 space-y-1">
        {sorted.map((rule, i) => (
          <ZoneRuleRow
            key={rule.id}
            rule={rule}
            index={i}
            count={sorted.length}
            onToggle={onToggle}
            toggling={toggling}
            onDelete={onDelete}
            deleting={deleting}
            onMove={onMove}
            moving={moving}
            onSave={onSave}
            saving={saving}
          />
        ))}
        {sorted.length === 0 && (
          <p className="text-xs text-gray-600 italic px-1 py-2">No zone rules — falls back to target only for every {pointType} value.</p>
        )}
      </div>
    </div>
  );
}

export default function NutpNdtpZoneRules() {
  const [rules, setRules]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  const [toggling, setToggling] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [moving, setMoving]     = useState(false);
  const [saving, setSaving]     = useState(null);
  const [adding, setAdding]     = useState(false);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getNutpNdtpZoneRules();
      setRules(data?.rules ?? []);
    } catch (err) {
      setError(err?.message ?? 'Failed to load NUTP/NDTP zone rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchRules(); }, [fetchRules]);

  const handleToggle = useCallback(async (id) => {
    setToggling(id);
    try {
      await api.toggleNutpNdtpZoneRule(id);
      setRules(prev => prev.map(r => r.id === id ? { ...r, is_enabled: !r.is_enabled } : r));
    } catch (err) {
      setError(err?.message ?? 'Toggle failed.');
    } finally {
      setToggling(null);
    }
  }, []);

  const handleDelete = useCallback(async (id) => {
    setDeleting(id);
    try {
      await api.deleteNutpNdtpZoneRule(id);
      setRules(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      setError(err?.message ?? 'Delete failed.');
    } finally {
      setDeleting(null);
    }
  }, []);

  const handleSave = useCallback(async (id, draft) => {
    setSaving(id);
    try {
      const existing = rules.find(r => r.id === id);
      const resp = await api.updateNutpNdtpZoneRule(id, { ...existing, ...draft });
      setRules(prev => prev.map(r => r.id === id ? resp.rule : r));
    } catch (err) {
      setError(err?.message ?? 'Save failed.');
      throw err;
    } finally {
      setSaving(null);
    }
  }, [rules]);

  const handleMove = useCallback(async (id, delta) => {
    const rule = rules.find(r => r.id === id);
    if (!rule) return;
    const siblings = rules
      .filter(r => r.point_type === rule.point_type)
      .sort((a, b) => (a.zone_order ?? 0) - (b.zone_order ?? 0));
    const idx = siblings.findIndex(r => r.id === id);
    const swapIdx = idx + delta;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const other = siblings[swapIdx];

    setMoving(true);
    try {
      const items = [
        { id: rule.id, zone_order: other.zone_order },
        { id: other.id, zone_order: rule.zone_order },
      ];
      await api.reorderNutpNdtpZoneRules(items);
      setRules(prev => prev.map(r => {
        if (r.id === rule.id) return { ...r, zone_order: other.zone_order };
        if (r.id === other.id) return { ...r, zone_order: rule.zone_order };
        return r;
      }));
    } catch (err) {
      setError(err?.message ?? 'Reorder failed.');
    } finally {
      setMoving(false);
    }
  }, [rules]);

  const handleAdd = useCallback(async (pointType) => {
    setAdding(true);
    try {
      const siblingOrders = rules.filter(r => r.point_type === pointType).map(r => r.zone_order ?? 0);
      const nextOrder = siblingOrders.length ? Math.max(...siblingOrders) + 1 : 1;
      const resp = await api.createNutpNdtpZoneRule({
        point_type: pointType,
        zone_order: nextOrder,
        zone_low_station: null,
        zone_high_station: null,
        sl_station: null,
        sl_table: null,
        is_enabled: true,
      });
      setRules(prev => [...prev, resp.rule]);
    } catch (err) {
      setError(err?.message ?? 'Add failed.');
    } finally {
      setAdding(false);
    }
  }, [rules]);

  const nutpRules = rules.filter(r => r.point_type === 'NUTP');
  const ndtpRules = rules.filter(r => r.point_type === 'NDTP');

  return (
    <div className="p-6 space-y-6 text-white max-w-5xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <GitBranch size={22} className="text-blue-400 shrink-0" />
          <div>
            <h1 className="text-xl font-bold">Stoploss Zones</h1>
            <p className="text-xs text-gray-400 mt-0.5">
              NUTP/NDTP position → stoploss station mapping • {nutpRules.length} NUTP • {ndtpRules.length} NDTP rule(s)
            </p>
          </div>
        </div>
        <button
          onClick={fetchRules}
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
          <span className="text-sm">Loading zone rules…</span>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-red-800 bg-red-950/30 text-red-300">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-6">
          <PointTypeSection
            pointType="NUTP" rules={nutpRules}
            onToggle={handleToggle} toggling={toggling}
            onDelete={handleDelete} deleting={deleting}
            onMove={handleMove} moving={moving}
            onSave={handleSave} saving={saving}
            onAdd={handleAdd} adding={adding}
          />
          <PointTypeSection
            pointType="NDTP" rules={ndtpRules}
            onToggle={handleToggle} toggling={toggling}
            onDelete={handleDelete} deleting={deleting}
            onMove={handleMove} moving={moving}
            onSave={handleSave} saving={saving}
            onAdd={handleAdd} adding={adding}
          />
        </div>
      )}

      {!loading && (
        <div className="border border-gray-800 rounded-lg p-4 text-xs text-gray-500 space-y-1">
          <p className="font-semibold text-gray-400 mb-2">Legend</p>
          <p>Rows are evaluated top-to-bottom (use the arrows to reorder); the first zone that contains the current NUTP/NDTP value wins.</p>
          <p><span className="font-mono">Any position (catch-all)</span> — matches whenever no earlier zone matched.</p>
          <p><span className="font-mono">None (target only)</span> — this zone contributes no Fibonacci station; stoploss falls back to the new-high/new-low target alone.</p>
          <p>The SL dropdown lists every station's TVHS and TVLS directly — pick either one regardless of which section (NUTP/NDTP) the rule is in.</p>
          <p className="pt-1 italic">NUTP drives SELL stoplosses (combined via max with the new-high target); NDTP drives BUY stoplosses (combined via min with the new-low target).</p>
        </div>
      )}
    </div>
  );
}
