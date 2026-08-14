import { DYNAMIC_BUFFER_PCTS, bracketLabel, RC_CLOSE_LEVELS, FC_CLOSE_LEVELS, LEVEL_OPTIONS } from '../../utils/mergeThresholdBrackets';

// Shared rule-checklist + threshold-selector panel — used by both Backtest
// and live Execute, rendered once per grouping mode (Merge Rules / Cumulative),
// each with its own independent state, so the two grouping modes never share
// a rule/threshold selection.
export default function RuleSelectionPanel({
  label, threshold, setThreshold, customThreshold, setCustomThreshold,
  dynamicBrackets, setDynamicBrackets,
  rules, rulesLoading,
  selectedRules, selectedExceptions,
  toggleRule, toggleException, toggleAllRules,
  excCloseFilters, setExcCloseFilter,
  levelOverrides, setLevelOverride,
  excMinAbsRange, setExcMinAbsRangeValue,
  requiredConditions, toggleRequiredCondition,
}) {
  const totalExceptions = rules.reduce((n, r) => n + (r.exceptions?.length || 0), 0);
  const activeExceptions = rules
    .filter(r => selectedRules.has(r.id))
    .reduce((n, r) => n + (r.exceptions || []).filter(e => selectedExceptions.has(e.id)).length, 0);

  return (
    <div className="flex flex-col gap-3 w-full mt-1">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-white">Threshold:</span>
          {['0.073', '0.146'].map(v => (
            <button
              key={v}
              onClick={() => setThreshold(v)}
              className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
                threshold === v
                  ? 'bg-violet-600 text-white border-violet-600'
                  : 'text-gray-300 border-white/10 hover:border-violet-500'
              }`}
              style={threshold !== v ? { background: 'rgba(255,255,255,0.06)' } : {}}
            >
              {v === '0.073' ? '7.3%' : '14.6%'}
            </button>
          ))}
          <button
            onClick={() => setThreshold('custom')}
            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
              threshold === 'custom'
                ? 'bg-violet-600 text-white border-violet-600'
                : 'text-gray-300 border-white/10 hover:border-violet-500'
            }`}
            style={threshold !== 'custom' ? { background: 'rgba(255,255,255,0.06)' } : {}}
          >
            Custom
          </button>
          {threshold === 'custom' && (
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={customThreshold}
                onChange={e => setCustomThreshold(e.target.value)}
                placeholder="e.g. 10"
                className="input-dark w-20 text-xs"
              />
              <span className="text-xs text-white">%</span>
            </div>
          )}
          <button
            onClick={() => setThreshold('dynamic')}
            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
              threshold === 'dynamic'
                ? 'bg-violet-600 text-white border-violet-600'
                : 'text-gray-300 border-white/10 hover:border-violet-500'
            }`}
            style={threshold !== 'dynamic' ? { background: 'rgba(255,255,255,0.06)' } : {}}
          >
            Dynamic (by range)
          </button>
        </div>
        {threshold === 'dynamic' && (
          <div className="rounded-lg border border-white/[0.08] p-3"
               style={{ background: 'rgba(255,255,255,0.02)' }}>
            <p className="text-xs text-gray-400 mb-2">
              Buffer % is picked per bar from the band its ABS-RANGE falls into.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {dynamicBrackets.map((b, i) => (
                <div key={i} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md" style={{ background: 'rgba(255,255,255,0.04)' }}>
                  <span className="text-xs text-gray-300 whitespace-nowrap">{bracketLabel(b)}</span>
                  <select
                    value={b.pct ?? ''}
                    onChange={e => {
                      const pct = e.target.value === '' ? null : parseFloat(e.target.value);
                      setDynamicBrackets(prev => prev.map((row, idx) => idx === i ? { ...row, pct } : row));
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

      <div className="flex flex-col gap-2">
        <span className="text-xs text-white">Firing Conditions:</span>
        <div className="flex items-center gap-2 flex-wrap">
          {[['station', 'Station Cross'], ['new_extreme', 'New High/Low'], ['d_pat', 'D_pat Correct']].map(([key, condLabel]) => {
            const checked = requiredConditions.has(key);
            return (
              <div
                key={key}
                onClick={() => toggleRequiredCondition(key)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer transition-all"
                style={checked
                  ? { background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.35)' }
                  : { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' }}
              >
                <span className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border transition-colors ${
                  checked ? 'bg-violet-600 border-violet-600' : 'bg-white/[0.06] border-white/[0.15]'
                }`}>
                  {checked && (
                    <svg viewBox="0 0 10 8" className="w-2 h-2 fill-none stroke-white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 4l2.5 2.5L9 1"/>
                    </svg>
                  )}
                </span>
                <span className={`text-xs ${checked ? 'text-white' : 'text-gray-400'}`}>{condLabel}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2 w-full rounded-lg border border-white/[0.08] p-3"
           style={{ background: 'rgba(255,255,255,0.02)' }}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
            {label} ({selectedRules.size}/{rules.length} selected
            {totalExceptions > 0 ? ` · ${activeExceptions}/${totalExceptions} exceptions` : ''})
          </span>
          {rules.length > 0 && (
            <button
              onClick={toggleAllRules}
              className="text-xs text-violet-400 hover:text-violet-300 font-medium"
            >
              {selectedRules.size === rules.length ? 'Deselect all' : 'Select all'}
            </button>
          )}
        </div>

        {rulesLoading && (
          <span className="text-xs text-gray-400">Loading rules…</span>
        )}
        {!rulesLoading && rules.length === 0 && (
          <span className="text-xs text-gray-500">No merge rules defined yet.</span>
        )}

        {rules.map(rule => {
          const ruleChecked = selectedRules.has(rule.id);
          const exceptions  = rule.exceptions || [];
          return (
            <div key={rule.id}>
              <div
                onClick={() => toggleRule(rule)}
                className="w-full flex items-start gap-3 p-2.5 rounded-lg cursor-pointer transition-all"
                style={ruleChecked
                  ? { background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.35)' }
                  : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                <span className={`mt-0.5 w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border transition-colors ${
                  ruleChecked ? 'bg-violet-600 border-violet-600' : 'bg-white/[0.06] border-white/[0.15]'
                }`}>
                  {ruleChecked && (
                    <svg viewBox="0 0 10 8" className="w-2 h-2 fill-none stroke-white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 4l2.5 2.5L9 1"/>
                    </svg>
                  )}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${ruleChecked ? 'text-violet-400' : 'text-gray-500'}`}>
                      #{rule.rule_order ?? rule.id}
                    </span>
                    <span className={`text-xs font-medium ${ruleChecked ? 'text-white' : 'text-gray-400'}`}>
                      {rule.name}
                    </span>
                  </div>
                  {rule.description && (
                    <span className="text-xs text-gray-500">{rule.description.split('\n')[0]}</span>
                  )}
                </div>
              </div>

              {ruleChecked && exceptions.length > 0 && (
                <div className="ml-7 mt-1 space-y-1">
                  {exceptions.map(exc => {
                    const excChecked = selectedExceptions.has(exc.id);
                    const closeLevels = exc.trigger_direction === 'ABOVE'
                      ? RC_CLOSE_LEVELS
                      : exc.trigger_direction === 'BELOW'
                        ? FC_CLOSE_LEVELS
                        : null;
                    const levelSlots = exc.level_slots || [];
                    return (
                      <div key={exc.id}>
                        <div
                          onClick={() => toggleException(exc.id)}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-md cursor-pointer transition-all"
                          style={excChecked
                            ? { background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.25)' }
                            : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
                        >
                          <span className={`w-3.5 h-3.5 rounded flex-shrink-0 flex items-center justify-center border transition-colors ${
                            excChecked ? 'bg-violet-500 border-violet-500' : 'bg-white/[0.06] border-white/[0.15]'
                          }`}>
                            {excChecked && (
                              <svg viewBox="0 0 10 8" className="w-2 h-2 fill-none stroke-white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 4l2.5 2.5L9 1"/>
                              </svg>
                            )}
                          </span>
                          <span className={`text-xs flex-1 ${excChecked ? 'text-violet-300' : 'text-gray-500 line-through'}`}>
                            {exc.name}
                          </span>
                          {excChecked && closeLevels && (
                            <select
                              value={excCloseFilters[exc.id] || ''}
                              onClick={e => e.stopPropagation()}
                              onChange={e => { e.stopPropagation(); setExcCloseFilter(exc.id, e.target.value); }}
                              className="text-xs rounded-md px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-violet-500 max-w-[160px]"
                              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#d1d5db' }}
                            >
                              <option value="">No close filter</option>
                              {closeLevels.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          )}
                          {excChecked && (
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={excMinAbsRange[exc.id] ?? ''}
                              onClick={e => e.stopPropagation()}
                              onChange={e => { e.stopPropagation(); setExcMinAbsRangeValue(exc.id, e.target.value); }}
                              placeholder="Min Abs Range"
                              title="Only fire this exception when prev_abs_range is above this value"
                              className="text-xs rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-violet-500 w-28 placeholder:text-gray-500"
                              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#d1d5db' }}
                            />
                          )}
                        </div>
                        {excChecked && levelSlots.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1 mb-1 ml-6">
                            {levelSlots.map(slot => (
                              <div
                                key={slot.var}
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
                              >
                                <span className="text-[10px] text-gray-500 font-mono uppercase">
                                  {slot.family}{slot.variant ? ` ${slot.variant}` : ''}
                                </span>
                                <select
                                  value={levelOverrides[exc.id]?.[slot.var] || slot.level}
                                  onChange={e => setLevelOverride(
                                    exc.id, slot.var,
                                    e.target.value === slot.level ? null : e.target.value,
                                  )}
                                  className="text-[10px] rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-violet-500"
                                  style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#d1d5db' }}
                                >
                                  {LEVEL_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
