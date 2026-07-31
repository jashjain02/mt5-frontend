import { DYNAMIC_BUFFER_PCTS, bracketLabel } from '../../utils/mergeThresholdBrackets';

// Cumulative-only OG New High/Low % panel — a second, independent threshold
// (fixed % or dynamic-by-OG-range) layered on top of RuleSelectionPanel's
// rule-fire threshold. Shared by Backtest and live Execute's Cumulative mode.
export default function OgThresholdPanel({ ogPct, setOgPct, ogThresholdMode, setOgThresholdMode, ogDynamicBrackets, setOgDynamicBrackets }) {
  return (
    <div className="flex flex-col gap-2 w-full mt-1 pb-2 mb-1 border-b border-white/[0.06]">
      <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
        OG New High / Low % <span className="text-pink-400 normal-case font-normal">(splits a merging bar into its own OG row even without a rule firing)</span>
      </label>
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={() => setOgThresholdMode('fixed')}
          className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
            ogThresholdMode === 'fixed'
              ? 'bg-pink-600 text-white border-pink-600'
              : 'text-gray-300 border-white/10 hover:border-pink-500'
          }`}
          style={ogThresholdMode !== 'fixed' ? { background: 'rgba(255,255,255,0.06)' } : {}}
        >
          Fixed
        </button>
        {ogThresholdMode === 'fixed' && (
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-400">OG New High / Low</span>
            <input
              type="number" min="0.1" max="100" step="0.1"
              value={ogPct}
              onChange={e => setOgPct(e.target.value)}
              className="input-dark w-20 text-xs"
            />
            <span className="text-xs text-white">%</span>
          </div>
        )}
        <button
          onClick={() => setOgThresholdMode('dynamic')}
          className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
            ogThresholdMode === 'dynamic'
              ? 'bg-pink-600 text-white border-pink-600'
              : 'text-gray-300 border-white/10 hover:border-pink-500'
          }`}
          style={ogThresholdMode !== 'dynamic' ? { background: 'rgba(255,255,255,0.06)' } : {}}
        >
          Dynamic (by OG range)
        </button>
      </div>
      {ogThresholdMode === 'dynamic' && (
        <div className="rounded-lg border border-white/[0.08] p-3"
             style={{ background: 'rgba(255,255,255,0.02)' }}>
          <p className="text-xs text-gray-400 mb-2">
            One shared % (applied to both OG New High and OG New Low) is picked per bar from the band the active OG ROW's own high-low range falls into.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {ogDynamicBrackets.map((b, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md" style={{ background: 'rgba(255,255,255,0.04)' }}>
                <span className="text-xs text-gray-300 whitespace-nowrap">{bracketLabel(b)}</span>
                <select
                  value={b.pct ?? ''}
                  onChange={e => {
                    const pct = e.target.value === '' ? null : parseFloat(e.target.value);
                    setOgDynamicBrackets(prev => prev.map((row, idx) => idx === i ? { ...row, pct } : row));
                  }}
                  className="text-xs rounded px-1.5 py-1 input-dark"
                >
                  <option value="">—</option>
                  {DYNAMIC_BUFFER_PCTS.map(p => (
                    <option key={p} value={p}>{p}%</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
