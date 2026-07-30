import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown, Play, Square, Clock, Info,
  TrendingUp, TrendingDown, Zap, BookOpen, BarChart2, Download,
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area,
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, Cell,
} from 'recharts';
import api from '../services/api';
import BatchTradingPlanModal from './BatchTradingPlanModal';
import { DYNAMIC_BUFFER_PCTS, DEFAULT_DYNAMIC_BRACKETS, bracketLabel, RC_CLOSE_LEVELS, FC_CLOSE_LEVELS, LEVEL_OPTIONS } from '../utils/mergeThresholdBrackets';

// OG's own dynamic bracket layout — 5-wide bands up to 50, then 10-wide bands
// beyond that (deliberately different shape from the normal threshold's
// 12-row table; keyed on the OG ROW's own high-low range, not abs_range —
// see cumulative_merge_service.py). Mirrors CumulativeTesting.jsx's own copy.
const DEFAULT_OG_DYNAMIC_BRACKETS = [
  { min: 0,   max: 5   },
  { min: 5,   max: 10  },
  { min: 10,  max: 15  },
  { min: 15,  max: 20  },
  { min: 20,  max: 25  },
  { min: 25,  max: 30  },
  { min: 30,  max: 35  },
  { min: 35,  max: 40  },
  { min: 40,  max: 45  },
  { min: 45,  max: 50  },
  { min: 50,  max: 60  },
  { min: 60,  max: 70  },
  { min: 70,  max: 80  },
  { min: 80,  max: 90  },
  { min: 90,  max: 100 },
  { min: 100, max: null },
].map(b => ({ ...b, pct: null }));

/* ─── Option sets ──────────────────────────────────────────────────────────── */
const SYMBOLS = [
  'XAUUSD','EURUSD','GBPUSD','USDJPY','USDCHF',
  'AUDUSD','USDCAD','NZDUSD','EURJPY','GBPJPY',
  'XAGUSD','US30','NAS100','SPX500',
];
const TIMEFRAMES = ['M1','M5','M15','M30','H1','H4','D1','W1','MN1'];
const DATE_PERIODS = [
  'Last year','Last 6 months','Last 3 months',
  'Last month','Last week','Custom range',
];
const DELAYS_OPTS = [
  'Zero latency, ideal execution',
  '1 ms','5 ms','10 ms','20 ms','50 ms','100 ms','500 ms','1000 ms',
  'Random delay','Custom delay...',
];
const MODELLING_OPTS = [
  'Every tick','Every tick based on real ticks',
  'OHLC on M1','Open prices only','Math calculations',
];
const CURRENCIES  = ['USD','EUR','GBP','JPY','CHF','AUD','CAD'];
const LEVERAGES   = ['1:1','1:2','1:5','1:10','1:25','1:50','1:100','1:200','1:500','1:1000'];
const FORWARD_OPTS = ['No','1/4 of test range','1/3 of test range','1/2 of test range','From date'];

/* ─── Date helpers ─────────────────────────────────────────────────────────── */
const toYMD = (d) => d.toISOString().slice(0, 10);
const periodToDates = (period) => {
  const now = new Date();
  const end = toYMD(now);
  const map = {
    'Last year':      () => { const d = new Date(now); d.setFullYear(d.getFullYear() - 1); return toYMD(d); },
    'Last 6 months':  () => { const d = new Date(now); d.setMonth(d.getMonth() - 6);       return toYMD(d); },
    'Last 3 months':  () => { const d = new Date(now); d.setMonth(d.getMonth() - 3);       return toYMD(d); },
    'Last month':     () => { const d = new Date(now); d.setMonth(d.getMonth() - 1);       return toYMD(d); },
    'Last week':      () => { const d = new Date(now); d.setDate(d.getDate() - 7);         return toYMD(d); },
  };
  return map[period] ? { start: map[period](), end } : null;
};

/* ─── Formatters ───────────────────────────────────────────────────────────── */
const fmt      = (secs) => `${String(Math.floor(secs / 60)).padStart(2,'0')}:${String(secs % 60).padStart(2,'0')}`;
const fmtPrice = (v)    => (v == null ? '—' : Number(v).toFixed(5));
const fmtPts   = (v)    => (v == null ? '—' : (v >= 0 ? '+' : '') + Number(v).toFixed(2));
const fmtCurr  = (v, c='USD') => v == null ? '—' : `${v >= 0 ? '+' : '-'}$${Math.abs(Number(v)).toFixed(2)}`;
const fmtNum   = (v, dp=2)    => v == null ? '—' : Number(v).toFixed(dp);
const fmtPct   = (v)          => v == null ? '—' : `${Number(v).toFixed(2)}%`;

const DARK_TOOLTIP = {
  contentStyle: {
    background: '#0d1421', border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '10px', color: '#f9fafb', fontSize: '11px',
  },
  itemStyle: { color: '#f9fafb' },
};

/* ─── Shared primitives ────────────────────────────────────────────────────── */
const selectCls = 'input-dark appearance-none cursor-pointer pr-8 bg-no-repeat bg-[right_0.6rem_center]';

const Row = ({ label, children }) => (
  <div className="flex items-center gap-4 py-2.5 border-b border-white/[0.05] last:border-0">
    <span className="w-28 flex-shrink-0 text-sm font-medium text-white">{label}</span>
    <div className="flex flex-1 items-center gap-3 flex-wrap">{children}</div>
  </div>
);

const Sel = ({ value, onChange, children, className = '' }) => (
  <div className={`relative ${className}`}>
    <select
      value={value} onChange={e => onChange(e.target.value)}
      className={`${selectCls} w-full`}
      style={{ background: '#0d1421', color: '#f9fafb', border: '1px solid rgba(255,255,255,0.10)' }}
    >
      {children}
    </select>
    <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
  </div>
);

const Check = ({ checked, onChange, label }) => (
  <label className="flex items-center gap-2 cursor-pointer select-none group">
    <span
      onClick={onChange}
      className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border transition-colors duration-150 ${
        checked ? 'bg-accent border-accent' : 'bg-white/[0.06] border-white/[0.15] group-hover:border-accent/50'
      }`}
    >
      {checked && (
        <svg viewBox="0 0 10 8" className="w-2.5 h-2.5 fill-navy-900">
          <path d="M1 4l2.5 2.5L9 1" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )}
    </span>
    <span className="text-sm text-white group-hover:text-white transition-colors duration-150">{label}</span>
  </label>
);

// Shared rule-checklist + threshold-selector panel — renders once for Merge
// Rules and once for Cumulative mode (each with its own independent state),
// so the two grouping modes never share a rule/threshold selection.
const RuleSelectionPanel = ({
  label, threshold, setThreshold, customThreshold, setCustomThreshold,
  dynamicBrackets, setDynamicBrackets,
  rules, rulesLoading,
  selectedRules, selectedExceptions,
  toggleRule, toggleException, toggleAllRules,
  excCloseFilters, setExcCloseFilter,
  levelOverrides, setLevelOverride,
  requiredConditions, toggleRequiredCondition,
}) => {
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
};

// Cumulative-only OG New High/Low % panel — a second, independent threshold
// (fixed % or dynamic-by-OG-range) layered on top of RuleSelectionPanel's
// rule-fire threshold. Mirrors CumulativeTesting.jsx's own OG panel.
const OgThresholdPanel = ({ ogPct, setOgPct, ogThresholdMode, setOgThresholdMode, ogDynamicBrackets, setOgDynamicBrackets }) => (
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

const SubTab = ({ label, active, onClick }) => (
  <button
    onClick={onClick}
    className={`px-4 py-1.5 text-sm font-medium rounded-t-lg transition-all duration-150 ${
      active
        ? 'bg-white/[0.08] text-white border border-white/[0.10] border-b-transparent'
        : 'text-white/60 hover:text-white'
    }`}
  >
    {label}
  </button>
);

const DirBadge = ({ dir }) => {
  if (dir === 'BUY')  return <span className="flex items-center gap-1 text-xs font-semibold text-green-400"><TrendingUp size={12}/>BUY</span>;
  if (dir === 'SELL') return <span className="flex items-center gap-1 text-xs font-semibold text-red-400"><TrendingDown size={12}/>SELL</span>;
  return <span className="text-xs text-text-dim">—</span>;
};

/* ─── MT5-style statistics table ───────────────────────────────────────────── */
const MetricsSection = ({ title, rows }) => (
  <div className="flex flex-col gap-0">
    <div className="px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.06]">
      <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">{title}</span>
    </div>
    {rows.map(({ label, value, color }) => (
      <div key={label} className="flex items-center border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors">
        <span className="flex-1 px-3 py-1.5 text-xs text-white">{label}</span>
        <span className={`px-3 py-1.5 text-xs font-mono font-medium ${color || 'text-text-base'}`}>{value}</span>
      </div>
    ))}
  </div>
);

const MetricsTable = ({ metrics }) => {
  if (!metrics) return null;
  const { results: r, drawdown: d, trading: t, meta: m } = metrics;

  const pnlColor   = (v) => v == null ? 'text-text-dim' : v > 0 ? 'text-green-400' : v < 0 ? 'text-red-400' : 'text-text-base';
  const pfColor    = (v) => v == null ? 'text-text-dim' : v >= 1 ? 'text-green-400' : 'text-red-400';
  const ratioColor = (v) => v == null ? 'text-text-dim' : v >= 1 ? 'text-green-400' : v >= 0 ? 'text-yellow-400' : 'text-red-400';

  const resultRows = [
    { label: 'Total Net Profit',   value: r?.total_net_profit != null ? fmtCurr(r.total_net_profit) : '—',  color: pnlColor(r?.total_net_profit) },
    { label: 'Gross Profit',       value: r?.gross_profit != null ? fmtCurr(r.gross_profit) : '—',          color: 'text-green-400' },
    { label: 'Gross Loss',         value: r?.gross_loss != null ? fmtCurr(r.gross_loss) : '—',              color: 'text-red-400' },
    { label: 'Profit Factor',      value: r?.profit_factor != null ? fmtNum(r.profit_factor, 2) : '∞',      color: pfColor(r?.profit_factor) },
    { label: 'Expected Payoff',    value: r?.expected_payoff != null ? fmtCurr(r.expected_payoff) : '—',    color: pnlColor(r?.expected_payoff) },
    { label: 'Recovery Factor',    value: r?.recovery_factor != null ? fmtNum(r.recovery_factor, 2) : '—', color: ratioColor(r?.recovery_factor) },
    { label: 'Sharpe Ratio',       value: r?.sharpe_ratio != null ? fmtNum(r.sharpe_ratio, 4) : '—',        color: ratioColor(r?.sharpe_ratio) },
    { label: 'AHPR',               value: r?.ahpr != null ? fmtNum(r.ahpr * 100, 4) + '%' : '—',            color: pnlColor(r?.ahpr) },
    { label: 'GHPR',               value: r?.ghpr != null ? fmtNum(r.ghpr * 100, 4) + '%' : '—',            color: pnlColor(r?.ghpr) },
    { label: 'LR Correlation',     value: r?.lr_correlation != null ? fmtNum(r.lr_correlation, 4) : '—',    color: ratioColor(r?.lr_correlation) },
    { label: 'LR Standard Error',  value: r?.lr_std_error != null ? fmtCurr(r.lr_std_error).replace('+','') : '—', color: 'text-text-base' },
    { label: 'Z-Score',            value: r?.z_score != null ? `${fmtNum(r.z_score, 2)} (${fmtNum(r.z_score_probability, 1)}%)` : '—', color: ratioColor(r?.z_score) },
  ];

  const drawdownRows = [
    { label: 'Balance Drawdown Absolute',    value: d?.balance_dd_absolute != null ? `$${fmtNum(d.balance_dd_absolute)}` : '—', color: 'text-red-400' },
    { label: 'Balance Drawdown Maximal',     value: d?.balance_dd_maximal_abs != null ? `$${fmtNum(d.balance_dd_maximal_abs)} (${fmtPct(d.balance_dd_maximal_pct)})` : '—', color: 'text-red-400' },
    { label: 'Balance Drawdown Relative',    value: d?.balance_dd_relative_pct != null ? `${fmtPct(d.balance_dd_relative_pct)} ($${fmtNum(d.balance_dd_relative_abs)})` : '—', color: 'text-red-400' },
    { label: 'Equity Drawdown Absolute',     value: d?.equity_dd_absolute != null ? `$${fmtNum(d.equity_dd_absolute)}` : '—', color: 'text-red-400' },
    { label: 'Equity Drawdown Maximal',      value: d?.equity_dd_maximal_abs != null ? `$${fmtNum(d.equity_dd_maximal_abs)} (${fmtPct(d.equity_dd_maximal_pct)})` : '—', color: 'text-red-400' },
    { label: 'Equity Drawdown Relative',     value: d?.equity_dd_relative_pct != null ? `${fmtPct(d.equity_dd_relative_pct)} ($${fmtNum(d.equity_dd_relative_abs)})` : '—', color: 'text-red-400' },
  ];

  const tradingRows = [
    { label: 'Total Deals',                 value: t?.total_deals ?? '—' },
    { label: 'Short Trades (won)',           value: t != null ? `${t.short_trades} (${t.short_trades_won})` : '—' },
    { label: 'Short Win Rate',              value: t?.short_trades_won_pct != null ? fmtPct(t.short_trades_won_pct) : '—', color: ratioColor(t?.short_trades_won_pct - 50) },
    { label: 'Long Trades (won)',            value: t != null ? `${t.long_trades} (${t.long_trades_won})` : '—' },
    { label: 'Long Win Rate',               value: t?.long_trades_won_pct != null ? fmtPct(t.long_trades_won_pct) : '—', color: ratioColor(t?.long_trades_won_pct - 50) },
    { label: 'Profit Trades',               value: t?.profit_trades_count != null ? `${t.profit_trades_count} (${fmtPct(t.profit_trades_pct)})` : '—', color: 'text-green-400' },
    { label: 'Loss Trades',                 value: t?.loss_trades_count != null ? `${t.loss_trades_count} (${fmtPct(t.loss_trades_pct)})` : '—', color: 'text-red-400' },
    { label: 'Largest Profit Trade',        value: t?.largest_profit_trade != null ? fmtCurr(t.largest_profit_trade) : '—', color: 'text-green-400' },
    { label: 'Largest Loss Trade',          value: t?.largest_loss_trade != null ? fmtCurr(t.largest_loss_trade) : '—', color: 'text-red-400' },
    { label: 'Average Profit Trade',        value: t?.avg_profit_trade != null ? fmtCurr(t.avg_profit_trade) : '—', color: 'text-green-400' },
    { label: 'Average Loss Trade',          value: t?.avg_loss_trade != null ? fmtCurr(t.avg_loss_trade) : '—', color: 'text-red-400' },
    { label: 'Max Consecutive Wins',        value: t?.max_consecutive_wins != null ? `${t.max_consecutive_wins} ($${fmtNum(t.max_consecutive_wins_profit)})` : '—', color: 'text-green-400' },
    { label: 'Max Consecutive Losses',      value: t?.max_consecutive_losses != null ? `${t.max_consecutive_losses} ($${fmtNum(Math.abs(t.max_consecutive_losses_loss))})` : '—', color: 'text-red-400' },
    { label: 'Avg Consecutive Wins',        value: t?.avg_consecutive_wins != null ? fmtNum(t.avg_consecutive_wins, 1) : '—' },
    { label: 'Avg Consecutive Losses',      value: t?.avg_consecutive_losses != null ? fmtNum(t.avg_consecutive_losses, 1) : '—' },
  ];

  const metaRows = [
    { label: 'History Quality',   value: m?.history_quality != null ? `${m.history_quality}%` : '—' },
    { label: 'Bars',              value: m?.bars ?? '—' },
    { label: 'Ticks Simulated',   value: m?.ticks_simulated?.toLocaleString() ?? '—' },
    { label: 'Initial Deposit',   value: m?.initial_deposit != null ? `$${fmtNum(m.initial_deposit)}` : '—' },
    { label: 'Currency',          value: m?.currency ?? '—' },
    { label: 'Leverage',          value: m?.leverage ?? '—' },
    { label: 'Lot Size',          value: m?.lot_size ?? '—' },
    { label: 'Modelling',         value: m?.modelling ?? '—' },
    { label: 'Symbol / TF',       value: m != null ? `${m.symbol} ${m.timeframe}` : '—' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-white/[0.08] overflow-hidden">
        <MetricsSection title="Results" rows={resultRows} />
      </div>
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-white/[0.08] overflow-hidden">
          <MetricsSection title="Drawdown" rows={drawdownRows} />
        </div>
        <div className="rounded-xl border border-white/[0.08] overflow-hidden">
          <MetricsSection title="Simulation" rows={metaRows} />
        </div>
      </div>
      <div className="rounded-xl border border-white/[0.08] overflow-hidden lg:col-span-2">
        <MetricsSection title="Trades" rows={tradingRows} />
      </div>
    </div>
  );
};

/* ─── Trade & deal tables ───────────────────────────────────────────────────── */

// A trade's entry_time is the firing bar (the LAST bar of its merge group,
// see step.leg_ts in merge_chain_step.py), not the group's first bar. So it
// must be matched against the plan row's bar_end_uk, not bar_start_uk —
// bar_start_uk only coincides with the fire for single-bar (non-merged)
// groups, which is why matching on it left multi-bar groups unmatched.
const findPlanRowForTrade = (trade, barPlan) => {
  if (!trade?.entry_time || !barPlan) return null;
  let best = null;
  for (const r of barPlan) {
    if (r.action_condition_no == null || !r.bar_end_uk) continue;
    if (r.bar_end_uk <= trade.entry_time && (!best || r.bar_end_uk > best.bar_end_uk)) {
      best = r;
    }
  }
  return best;
};

const TradeTable = ({ trades, barPlan, symbol, timeframe }) => {
  const [tradingPlan, setTradingPlan] = useState(null);

  if (!trades || trades.length === 0) {
    return <p className="text-sm text-text-dim text-center py-8">No trades generated.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.03]">
              {['#','Entry Time','Dir','Entry','Entry SL','Final SL','Exit Time','Exit','Exit Reason','P&L (pts)','P&L ($)',''].map(h => (
                <th key={h} className="px-3 py-2.5 text-left font-medium text-white whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trades.map((t, idx) => {
              const pnl = t.pnl_currency;
              const pnlPts = t.pnl_points;
              const rowColor = pnl == null ? 'bg-yellow-400/[0.03]' : pnl > 0 ? 'bg-green-400/[0.03]' : 'bg-red-400/[0.03]';
              const pnlColor = pnl == null ? 'text-yellow-400' : pnl > 0 ? 'text-green-400' : 'text-red-400';
              const planRow = findPlanRowForTrade(t, barPlan);
              return (
                <tr key={idx} className={`border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors ${rowColor}`}>
                  <td className="px-3 py-2 font-mono text-white">{idx + 1}</td>
                  <td className="px-3 py-2 font-mono text-white whitespace-nowrap">{t.entry_time?.slice(0,16) ?? '—'}</td>
                  <td className="px-3 py-2"><DirBadge dir={t.direction} /></td>
                  <td className="px-3 py-2 font-mono text-white">{fmtPrice(t.entry_price)}</td>
                  <td className="px-3 py-2 font-mono text-white">{fmtPrice(t.entry_sl)}</td>
                  <td className="px-3 py-2 font-mono text-white">{fmtPrice(t.sl)}</td>
                  <td className="px-3 py-2 font-mono text-white whitespace-nowrap">{t.exit_time?.slice(0,16) ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-white">{fmtPrice(t.exit_price)}</td>
                  <td className="px-3 py-2">
                    {t.exit_reason === 'SL'
                      ? <span className="text-red-400">SL hit</span>
                      : (t.exit_reason === 'opposite_signal' || t.exit_reason === 'opposite_action')
                        ? <span className="text-blue-400">Opposite action</span>
                        : <span className="text-yellow-400">Open</span>}
                  </td>
                  <td className={`px-3 py-2 font-mono ${pnlColor}`}>{fmtPts(pnlPts)}</td>
                  <td className={`px-3 py-2 font-mono font-semibold ${pnlColor}`}>{fmtCurr(pnl)}</td>
                  <td className="px-3 py-2">
                    <button
                      disabled={!planRow}
                      title={planRow ? undefined : 'No prior bar data available to build a plan for this trade'}
                      onClick={() => planRow && setTradingPlan({
                        ts: planRow.plan_bar_ts,
                        rowId: idx,
                        barDetail: planRow.bar_details?.[planRow.bar_details.length - 1] ?? null,
                        prevRows: [],
                        currentRow: planRow,
                      })}
                      style={planRow
                        ? { background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.30)', color: '#10b981' }
                        : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#555' }}
                      className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium hover:bg-emerald-500/20 transition-colors whitespace-nowrap disabled:hover:bg-transparent disabled:cursor-not-allowed"
                    >
                      <BarChart2 size={11} /> Plan
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <BatchTradingPlanModal
        ts={tradingPlan?.ts}
        symbol={symbol}
        timeframe={timeframe}
        barDetail={tradingPlan?.barDetail}
        prevRows={tradingPlan?.prevRows}
        currentRow={tradingPlan?.currentRow}
        rowId={tradingPlan?.rowId}
        onClose={() => setTradingPlan(null)}
      />
    </div>
  );
};

const DealTable = ({ deals }) => {
  if (!deals || deals.length === 0) {
    return <p className="text-sm text-text-dim text-center py-8">No deals recorded.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-white/[0.08] bg-white/[0.03]">
            {['Ticket','Time','Type','Dir','Volume','Price','Entry','SL','Exit','Commission','Swap','Profit','Balance'].map(h => (
              <th key={h} className="px-3 py-2.5 text-left font-medium text-white whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {deals.map((d, idx) => {
            const profitColor = d.type === 'IN' ? 'text-text-dim'
              : d.profit > 0 ? 'text-green-400' : d.profit < 0 ? 'text-red-400' : 'text-text-dim';
            return (
              <tr key={idx} className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors">
                <td className="px-3 py-2 font-mono text-white">{d.ticket}</td>
                <td className="px-3 py-2 font-mono text-white whitespace-nowrap">{d.time?.slice(0,16)}</td>
                <td className="px-3 py-2">
                  <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                    d.type === 'IN' ? 'bg-blue-400/10 text-blue-400' : 'bg-orange-400/10 text-orange-400'
                  }`}>{d.type}</span>
                </td>
                <td className="px-3 py-2"><DirBadge dir={d.direction} /></td>
                <td className="px-3 py-2 font-mono text-white">{d.volume}</td>
                <td className="px-3 py-2 font-mono text-white">{fmtPrice(d.price)}</td>
                <td className="px-3 py-2 font-mono text-white">{d.entry_price != null ? fmtPrice(d.entry_price) : '—'}</td>
                <td className="px-3 py-2 font-mono text-white">{d.sl != null ? fmtPrice(d.sl) : '—'}</td>
                <td className="px-3 py-2 font-mono text-white">{d.exit_price != null ? fmtPrice(d.exit_price) : '—'}</td>
                <td className="px-3 py-2 font-mono text-white">{d.commission !== 0 ? fmtNum(d.commission, 4) : '0'}</td>
                <td className="px-3 py-2 font-mono text-white">{d.swap !== 0 ? fmtNum(d.swap, 4) : '0'}</td>
                <td className={`px-3 py-2 font-mono ${profitColor}`}>{d.type === 'IN' ? '—' : fmtCurr(d.profit)}</td>
                <td className="px-3 py-2 font-mono text-white">${fmtNum(d.balance)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const PlanTable = ({ barPlan, truncated, symbol, timeframe }) => {
  const [tradingPlan, setTradingPlan] = useState(null);

  if (!barPlan || barPlan.length === 0) {
    return <p className="text-sm text-text-dim text-center py-8">No plan data for this run.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {truncated && (
        <p className="text-xs text-yellow-400">
          This range produced more bars than can be shown at once — displaying the first {barPlan.length} rows.
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.03]">
              {['#','Start','End','Bars','Merged?','Action','Direction','Trigger Level','Trigger Price',''].map(h => (
                <th key={h} className="px-3 py-2.5 text-left font-medium text-white whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {barPlan.map((row, idx) => {
              const fired = row.action_condition_no != null;
              const dir = row.trigger_direction === 'ABOVE' ? 'BUY' : row.trigger_direction === 'BELOW' ? 'SELL' : null;
              return (
                <tr key={idx} className={`border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors ${
                  row.is_merged ? 'bg-indigo-400/[0.03]' : fired ? 'bg-green-400/[0.03]' : ''
                }`}>
                  <td className="px-3 py-2 font-mono text-white">{idx + 1}</td>
                  <td className="px-3 py-2 font-mono text-white whitespace-nowrap">{row.bar_start_uk?.slice(0,16) ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-white whitespace-nowrap">{row.bar_end_uk?.slice(0,16) ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-white">{row.bars_count}</td>
                  <td className="px-3 py-2">
                    {row.og_trigger_type != null
                      ? <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                          row.og_trigger_type === 'rule' ? 'bg-blue-400/10 text-blue-300' : 'bg-pink-400/10 text-pink-300'
                        }`}>
                          {row.og_trigger_type === 'rule' ? 'OG · RULE' : 'OG · THRESHOLD'}
                        </span>
                      : row.is_merged
                        ? <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-indigo-400/10 text-indigo-300">MERGED</span>
                        : <span className="text-xs text-text-dim">—</span>}
                  </td>
                  <td className="px-3 py-2">
                    {fired
                      ? <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-blue-400/10 text-blue-300">C{row.action_condition_no}</span>
                      : <span className="text-xs text-text-dim">—</span>}
                  </td>
                  <td className="px-3 py-2">{dir ? <DirBadge dir={dir} /> : <span className="text-text-dim">—</span>}</td>
                  <td className="px-3 py-2 text-white whitespace-nowrap">{row.trigger_level_name ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-white">{fmtPrice(row.trigger_level_value)}</td>
                  <td className="px-3 py-2">
                    <button
                      onClick={() => setTradingPlan({
                        ts: row.plan_bar_ts,
                        rowId: idx,
                        barDetail: row.bar_details?.[row.bar_details.length - 1] ?? null,
                        prevRows: barPlan.slice(Math.max(0, idx - 3), idx),
                        currentRow: row,
                      })}
                      style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.30)', color: '#10b981' }}
                      className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                    >
                      <BarChart2 size={11} /> Plan
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <BatchTradingPlanModal
        ts={tradingPlan?.ts}
        symbol={symbol}
        timeframe={timeframe}
        barDetail={tradingPlan?.barDetail}
        prevRows={tradingPlan?.prevRows}
        currentRow={tradingPlan?.currentRow}
        rowId={tradingPlan?.rowId}
        onClose={() => setTradingPlan(null)}
      />
    </div>
  );
};

const BacktestTab = ({ trades, deals, barPlan, barPlanTruncated, symbol, timeframe }) => {
  const [inner, setInner] = useState('trades');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1">
        {[['trades','Trades'],['deals','Deals'],['plan','Plan']].map(([k, label]) => (
          <button key={k} onClick={() => setInner(k)}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
              inner === k ? 'bg-white/[0.08] text-text-base border border-white/[0.10]' : 'text-text-dim hover:text-text-muted'
            }`}>{label}
          </button>
        ))}
      </div>
      {inner === 'trades' ? <TradeTable trades={trades} barPlan={barPlan} symbol={symbol} timeframe={timeframe} />
        : inner === 'deals' ? <DealTable deals={deals} />
        : <PlanTable barPlan={barPlan} truncated={barPlanTruncated} symbol={symbol} timeframe={timeframe} />}
    </div>
  );
};

/* ─── Graph tab ────────────────────────────────────────────────────────────── */
const tickFmt = (v) => {
  try { return new Date(v).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }); }
  catch { return ''; }
};

const WHITE_TICK = { fontSize: 10, fill: '#ffffff' };
const WHITE_TICK_SM = { fontSize: 9, fill: '#ffffff' };
const LEGEND_STYLE = { fontSize: '11px', color: '#ffffff' };

const EquityBalanceChart = ({ data }) => {
  if (!data || data.length === 0) return null;
  return (
    <div>
      <p className="text-xs text-white mb-2 font-medium">Balance & Equity</p>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="time" tickFormatter={tickFmt} tick={WHITE_TICK} minTickGap={60} />
          <YAxis tick={WHITE_TICK} tickFormatter={v => `$${v.toLocaleString()}`} width={72} />
          <Tooltip {...DARK_TOOLTIP} labelFormatter={tickFmt} formatter={(v, n) => [`$${Number(v).toFixed(2)}`, n]} />
          <Legend wrapperStyle={LEGEND_STYLE} />
          <Line type="monotone" dataKey="balance" stroke="#22c55e" dot={false} name="Balance" strokeWidth={1.5} />
          <Line type="monotone" dataKey="equity"  stroke="#3b82f6" dot={false} name="Equity"  strokeWidth={1} strokeDasharray="4 2" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

const DrawdownChart = ({ data }) => {
  if (!data || data.length === 0) return null;
  return (
    <div>
      <p className="text-xs text-white mb-2 font-medium">Equity Drawdown %</p>
      <ResponsiveContainer width="100%" height={140}>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="time" tickFormatter={tickFmt} tick={WHITE_TICK} minTickGap={60} />
          <YAxis tick={WHITE_TICK} tickFormatter={v => `${v.toFixed(1)}%`} width={52} />
          <Tooltip {...DARK_TOOLTIP} labelFormatter={tickFmt} formatter={(v) => [`${Number(v).toFixed(2)}%`, 'Drawdown']} />
          <Area type="monotone" dataKey="dd_pct" stroke="#ef4444" fill="#ef444420" strokeWidth={1} name="Drawdown %" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

const TimeBarChart = ({ data, title, labelKey = 'label', profitKey = 'profit', countKey = 'count' }) => {
  if (!data || data.length === 0) return null;
  return (
    <div>
      <p className="text-xs text-white mb-2 font-medium">{title}</p>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey={labelKey} tick={WHITE_TICK_SM} />
          <YAxis tick={WHITE_TICK_SM} tickFormatter={v => `$${v}`} width={48} />
          <Tooltip {...DARK_TOOLTIP} formatter={(v, n) => [`$${Number(v).toFixed(2)}`, n]} />
          <Bar dataKey={profitKey} name="Profit" radius={[2, 2, 0, 0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={(entry[profitKey] || 0) >= 0 ? '#22c55e' : '#ef4444'} opacity={0.8} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

const GraphTab = ({ equityCurve, drawdownCurve, timeAnalytics }) => (
  <div className="flex flex-col gap-6">
    <EquityBalanceChart data={equityCurve} />
    <DrawdownChart data={drawdownCurve} />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <TimeBarChart data={timeAnalytics?.by_hour}    title="P&L by Hour"    />
      <TimeBarChart data={timeAnalytics?.by_weekday} title="P&L by Weekday" />
      <TimeBarChart data={timeAnalytics?.by_month}   title="P&L by Month"   />
    </div>
  </div>
);

/* ─── Agents placeholder ───────────────────────────────────────────────────── */
const AgentsTab = () => (
  <div className="flex flex-col items-center justify-center h-full min-h-[200px] gap-3 text-center py-12">
    <Zap size={28} className="text-text-dim opacity-40" />
    <p className="text-sm text-text-muted">Optimization not yet supported.</p>
    <p className="text-xs text-text-dim max-w-xs">
      Parameter optimization (genetic / grid search across strategy inputs) will be available in a future release.
    </p>
  </div>
);

/* ─── Journal tab ───────────────────────────────────────────────────────────── */
const JournalTab = ({ journal }) => {
  if (!journal || journal.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[200px] gap-3 text-center py-12">
        <BookOpen size={28} className="text-text-dim opacity-40" />
        <p className="text-sm text-text-muted">No journal entries yet. Run a backtest to see logs.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col overflow-auto h-full font-mono text-xs">
      {journal.map((entry, i) => (
        <div key={i} className="flex gap-3 px-3 py-1.5 border-b border-white/[0.03] hover:bg-white/[0.02]">
          <span className="text-white flex-shrink-0 w-36">{entry.time?.slice(0,16)}</span>
          <span className={`flex-shrink-0 w-10 font-bold ${
            entry.level === 'ERROR' ? 'text-red-400' : entry.level === 'WARN' ? 'text-yellow-400' : 'text-blue-400'
          }`}>{entry.level}</span>
          <span className={`flex-1 break-words ${
            entry.level === 'ERROR' ? 'text-red-300' : entry.level === 'WARN' ? 'text-yellow-200' : 'text-white'
          }`}>{entry.message}</span>
        </div>
      ))}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   Main component
═══════════════════════════════════════════════════════════════════════════ */
export default function Backtest() {
  const [strategy,    setStrategy]    = useState('strategy_1');
  const [symbol,      setSymbol]      = useState('XAUUSD');
  const [timeframe,   setTimeframe]   = useState('H1');
  const [datePeriod,  setDatePeriod]  = useState('Last 3 months');
  const [startDate,   setStartDate]   = useState(() => toYMD((() => { const d = new Date(); d.setMonth(d.getMonth() - 3); return d; })()));
  const [endDate,     setEndDate]     = useState(() => toYMD(new Date()));
  const [forward,     setForward]     = useState('No');
  const [forwardDate, setForwardDate] = useState('');
  const [delays,      setDelays]      = useState('Zero latency, ideal execution');
  const [customDelay, setCustomDelay] = useState('50');
  const [modelling,   setModelling]   = useState('OHLC on M1');
  const [profitInPips,setProfitInPips]= useState(false);
  const [deposit,     setDeposit]     = useState('10000');
  const [currency,    setCurrency]    = useState('USD');
  const [leverage,    setLeverage]    = useState('1:100');
  const [lotSize,     setLotSize]     = useState('0.01');
  const [commission,  setCommission]  = useState('0.0');
  const [spread,      setSpread]      = useState('3.0');
  const [swapLong,    setSwapLong]    = useState('-6.4');
  const [swapShort,   setSwapShort]   = useState('-0.6');

  // ── Grouping mode: 'none' | 'merge' | 'cumulative' — mutually exclusive ────
  const [groupingMode, setGroupingMode] = useState('none');
  const useMergeRules = groupingMode === 'merge';
  const useCumulative = groupingMode === 'cumulative';

  // ── Merge-rules state ──────────────────────────────────────────────────────
  const [mergeRules,        setMergeRules]        = useState([]);          // from DB — shared with Cumulative below
  const [selectedMergeRules,setSelectedMergeRules]= useState(new Set());
  const [selectedMergeExceptions, setSelectedMergeExceptions] = useState(new Set());
  const [mergeThreshold,    setMergeThreshold]    = useState('0.146');
  const [customMergeThreshold, setCustomMergeThreshold] = useState('');
  const [mergeDynamicBrackets, setMergeDynamicBrackets] = useState(() => DEFAULT_DYNAMIC_BRACKETS.map(b => ({ ...b })));
  const [mergeRulesLoading, setMergeRulesLoading] = useState(false);
  const [excCloseFilters,   setExcCloseFilters]   = useState({});  // {excId: levelName}
  const [levelOverrides,    setLevelOverrides]    = useState({});  // {excId: {varName: newLevelSuffix}} — test-run-only
  const [mergeRequiredConditions, setMergeRequiredConditions] = useState(() => new Set(['station', 'new_extreme', 'd_pat']));

  // ── Cumulative state — fully independent from Merge Rules' own selection,
  //    plus its own OG New High/Low threshold on top ─────────────────────────
  const [selectedCumulativeRules,      setSelectedCumulativeRules]      = useState(new Set());
  const [selectedCumulativeExceptions, setSelectedCumulativeExceptions] = useState(new Set());
  const [cumulativeThreshold,       setCumulativeThreshold]       = useState('0.146');
  const [customCumulativeThreshold, setCustomCumulativeThreshold] = useState('');
  const [cumulativeDynamicBrackets, setCumulativeDynamicBrackets] = useState(() => DEFAULT_DYNAMIC_BRACKETS.map(b => ({ ...b })));
  const [cumExcCloseFilters, setCumExcCloseFilters] = useState({});
  const [cumLevelOverrides,  setCumLevelOverrides]  = useState({});
  const [cumulativeRequiredConditions, setCumulativeRequiredConditions] = useState(() => new Set(['station', 'new_extreme', 'd_pat']));
  const [ogPct,             setOgPct]             = useState('20');   // fixed-mode OG % (High and Low share one value)
  const [ogThresholdMode,   setOgThresholdMode]   = useState('fixed'); // 'fixed' | 'dynamic'
  const [ogDynamicBrackets, setOgDynamicBrackets] = useState(() => DEFAULT_OG_DYNAMIC_BRACKETS.map(b => ({ ...b })));

  const [activeSubTab, setActiveSubTab] = useState('overview');
  const [isRunning,   setIsRunning]   = useState(false);
  const [elapsed,     setElapsed]     = useState(0);
  const [results,     setResults]     = useState(null);
  const [error,       setError]       = useState(null);
  const [lastRequestPayload, setLastRequestPayload] = useState(null);
  const [exporting,   setExporting]   = useState(false);
  const [exportError, setExportError] = useState(null);
  const [savingDefault,     setSavingDefault]     = useState(false);
  const [saveDefaultNotice, setSaveDefaultNotice] = useState(null);

  const timerRef = useRef(null);
  const abortRef = useRef(false);

  useEffect(() => {
    if (datePeriod === 'Custom range') return;
    const dates = periodToDates(datePeriod);
    if (dates) { setStartDate(dates.start); setEndDate(dates.end); }
  }, [datePeriod]);

  useEffect(() => {
    // Shared rules table (MergeRuleModel) — fetched once, reused by both the
    // Merge Rules and Cumulative panels, since both select from the same list.
    // Also loads this timeframe's saved "Save to Default" config (if any) and
    // re-runs on every timeframe change, since defaults are saved per timeframe.
    let cancelled = false;
    (async () => {
      setMergeRulesLoading(true);
      try {
        let rules = mergeRules;
        if (rules.length === 0) {
          const rulesResp = await api.getMergeRules();
          rules = rulesResp?.rules || [];
          if (!cancelled) setMergeRules(rules);
        }

        const defResp = await api.getBacktestDefault(timeframe).catch(() => null);
        const cfg = defResp?.default?.config || null;
        if (cancelled) return;

        if (cfg) {
          if (cfg.symbol) setSymbol(cfg.symbol);
          if (cfg.modelling) setModelling(cfg.modelling);
          if (cfg.deposit != null) setDeposit(cfg.deposit);
          if (cfg.currency) setCurrency(cfg.currency);
          if (cfg.leverage) setLeverage(cfg.leverage);
          if (cfg.lotSize != null) setLotSize(cfg.lotSize);
          if (cfg.commission != null) setCommission(cfg.commission);
          if (cfg.spread != null) setSpread(cfg.spread);
          if (cfg.swapLong != null) setSwapLong(cfg.swapLong);
          if (cfg.swapShort != null) setSwapShort(cfg.swapShort);
          if (cfg.groupingMode) setGroupingMode(cfg.groupingMode);
          if (cfg.merge) {
            if (cfg.merge.threshold) setMergeThreshold(cfg.merge.threshold);
            if (cfg.merge.customThreshold != null) setCustomMergeThreshold(cfg.merge.customThreshold);
            if (cfg.merge.dynamicBrackets) setMergeDynamicBrackets(cfg.merge.dynamicBrackets);
            if (cfg.merge.excCloseFilters) setExcCloseFilters(cfg.merge.excCloseFilters);
            if (cfg.merge.levelOverrides) setLevelOverrides(cfg.merge.levelOverrides);
          }
          if (cfg.cumulative) {
            if (cfg.cumulative.threshold) setCumulativeThreshold(cfg.cumulative.threshold);
            if (cfg.cumulative.customThreshold != null) setCustomCumulativeThreshold(cfg.cumulative.customThreshold);
            if (cfg.cumulative.dynamicBrackets) setCumulativeDynamicBrackets(cfg.cumulative.dynamicBrackets);
            if (cfg.cumulative.ogPct != null) setOgPct(cfg.cumulative.ogPct);
            if (cfg.cumulative.ogThresholdMode) setOgThresholdMode(cfg.cumulative.ogThresholdMode);
            if (cfg.cumulative.ogDynamicBrackets) setOgDynamicBrackets(cfg.cumulative.ogDynamicBrackets);
            if (cfg.cumulative.excCloseFilters) setCumExcCloseFilters(cfg.cumulative.excCloseFilters);
            if (cfg.cumulative.levelOverrides) setCumLevelOverrides(cfg.cumulative.levelOverrides);
          }
        }

        const allRuleIds = rules.map(r => r.id);
        const allExcIds = rules.flatMap(r => (r.exceptions || []).map(e => e.id));
        const pick = (savedIds, allIds) => savedIds ? savedIds.filter(id => allIds.includes(id)) : allIds;
        setSelectedMergeRules(new Set(pick(cfg?.merge?.selectedRules, allRuleIds)));
        setSelectedMergeExceptions(new Set(pick(cfg?.merge?.selectedExceptions, allExcIds)));
        setSelectedCumulativeRules(new Set(pick(cfg?.cumulative?.selectedRules, allRuleIds)));
        setSelectedCumulativeExceptions(new Set(pick(cfg?.cumulative?.selectedExceptions, allExcIds)));
      } catch {
        // ignore — fall back to whatever state already exists
      } finally {
        if (!cancelled) setMergeRulesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [timeframe]);

  const toggleMergeRule = (rule) => {
    const excIds = (rule.exceptions || []).map(e => e.id);
    const isChecked = selectedMergeRules.has(rule.id);
    setSelectedMergeRules(prev => {
      const next = new Set(prev);
      isChecked ? next.delete(rule.id) : next.add(rule.id);
      return next;
    });
    setSelectedMergeExceptions(prev => {
      const next = new Set(prev);
      if (isChecked) excIds.forEach(id => next.delete(id));
      else            excIds.forEach(id => next.add(id));
      return next;
    });
  };

  const toggleMergeException = (excId) => {
    setSelectedMergeExceptions(prev => {
      const next = new Set(prev);
      next.has(excId) ? next.delete(excId) : next.add(excId);
      return next;
    });
  };

  const setExcCloseFilter = (excId, level) => {
    setExcCloseFilters(prev => {
      const next = { ...prev };
      if (level) next[excId] = level;
      else delete next[excId];
      return next;
    });
  };
  const setLevelOverride = (excId, varName, newLevel) => {
    setLevelOverrides(prev => {
      const next = { ...prev };
      const forExc = { ...(next[excId] || {}) };
      if (newLevel) forExc[varName] = newLevel;
      else delete forExc[varName];
      if (Object.keys(forExc).length > 0) next[excId] = forExc;
      else delete next[excId];
      return next;
    });
  };

  const toggleAllMergeRules = () => {
    const allSelected = selectedMergeRules.size === mergeRules.length;
    if (allSelected) {
      setSelectedMergeRules(new Set());
      setSelectedMergeExceptions(new Set());
    } else {
      setSelectedMergeRules(new Set(mergeRules.map(r => r.id)));
      setSelectedMergeExceptions(new Set(mergeRules.flatMap(r => (r.exceptions || []).map(e => e.id))));
    }
  };

  const toggleMergeRequiredCondition = (key) => {
    setMergeRequiredConditions(prev => {
      if (prev.has(key) && prev.size === 1) return prev; // keep at least one selected
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };
  const toggleCumulativeRequiredCondition = (key) => {
    setCumulativeRequiredConditions(prev => {
      if (prev.has(key) && prev.size === 1) return prev; // keep at least one selected
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  // ── Cumulative's own rule/exception toggles — independent state from Merge
  //    Rules', same underlying `mergeRules` list ─────────────────────────────
  const toggleCumulativeRule = (rule) => {
    const excIds = (rule.exceptions || []).map(e => e.id);
    const isChecked = selectedCumulativeRules.has(rule.id);
    setSelectedCumulativeRules(prev => {
      const next = new Set(prev);
      isChecked ? next.delete(rule.id) : next.add(rule.id);
      return next;
    });
    setSelectedCumulativeExceptions(prev => {
      const next = new Set(prev);
      if (isChecked) excIds.forEach(id => next.delete(id));
      else            excIds.forEach(id => next.add(id));
      return next;
    });
  };

  const toggleCumulativeException = (excId) => {
    setSelectedCumulativeExceptions(prev => {
      const next = new Set(prev);
      next.has(excId) ? next.delete(excId) : next.add(excId);
      return next;
    });
  };

  const setCumExcCloseFilter = (excId, level) => {
    setCumExcCloseFilters(prev => {
      const next = { ...prev };
      if (level) next[excId] = level;
      else delete next[excId];
      return next;
    });
  };
  const setCumLevelOverride = (excId, varName, newLevel) => {
    setCumLevelOverrides(prev => {
      const next = { ...prev };
      const forExc = { ...(next[excId] || {}) };
      if (newLevel) forExc[varName] = newLevel;
      else delete forExc[varName];
      if (Object.keys(forExc).length > 0) next[excId] = forExc;
      else delete next[excId];
      return next;
    });
  };

  const toggleAllCumulativeRules = () => {
    const allSelected = selectedCumulativeRules.size === mergeRules.length;
    if (allSelected) {
      setSelectedCumulativeRules(new Set());
      setSelectedCumulativeExceptions(new Set());
    } else {
      setSelectedCumulativeRules(new Set(mergeRules.map(r => r.id)));
      setSelectedCumulativeExceptions(new Set(mergeRules.flatMap(r => (r.exceptions || []).map(e => e.id))));
    }
  };

  // ── "Save to Default" — persists the current config as this user's default
  //    for the *currently selected timeframe* (each timeframe has its own). ──
  const buildDefaultsConfig = () => ({
    symbol, modelling,
    deposit, currency, leverage, lotSize, commission, spread, swapLong, swapShort,
    groupingMode,
    merge: {
      selectedRules: Array.from(selectedMergeRules),
      selectedExceptions: Array.from(selectedMergeExceptions),
      threshold: mergeThreshold,
      customThreshold: customMergeThreshold,
      dynamicBrackets: mergeDynamicBrackets,
      excCloseFilters,
      levelOverrides,
    },
    cumulative: {
      selectedRules: Array.from(selectedCumulativeRules),
      selectedExceptions: Array.from(selectedCumulativeExceptions),
      threshold: cumulativeThreshold,
      customThreshold: customCumulativeThreshold,
      dynamicBrackets: cumulativeDynamicBrackets,
      ogPct, ogThresholdMode, ogDynamicBrackets,
      excCloseFilters: cumExcCloseFilters,
      levelOverrides: cumLevelOverrides,
    },
  });

  const handleSaveDefault = async () => {
    setSavingDefault(true);
    setSaveDefaultNotice(null);
    try {
      await api.saveBacktestDefault(timeframe, buildDefaultsConfig());
      setSaveDefaultNotice({ ok: true, msg: `Saved as your default for ${timeframe}.` });
    } catch (err) {
      setSaveDefaultNotice({ ok: false, msg: err.message || 'Failed to save default.' });
    } finally {
      setSavingDefault(false);
    }
  };

  const handleStartStop = async () => {
    if (isRunning) {
      abortRef.current = true;
      clearInterval(timerRef.current);
      setIsRunning(false);
      return;
    }

    if (!strategy) { setError('Please select a strategy first.'); return; }

    let parsedMergeThreshold = 0.146;
    let mergeDynamicBufferBrackets = null;
    if (useMergeRules) {
      if (mergeThreshold === 'dynamic') {
        mergeDynamicBufferBrackets = mergeDynamicBrackets.map(b => ({ min: b.min, max: b.max, pct: Math.round((b.pct ?? 14.6) * 10) / 1000 }));
      } else {
        parsedMergeThreshold = mergeThreshold === 'custom'
          ? parseFloat(customMergeThreshold) / 100
          : parseFloat(mergeThreshold);
        if (!parsedMergeThreshold || parsedMergeThreshold <= 0 || parsedMergeThreshold > 1) {
          setError('Invalid merge threshold value.');
          return;
        }
      }
    }

    let parsedCumulativeThreshold = 0.146;
    let cumulativeDynamicBufferBrackets = null;
    let parsedOgHighPct = 0.2;
    let parsedOgLowPct = 0.2;
    let ogDynamicBufferBrackets = null;
    if (useCumulative) {
      if (cumulativeThreshold === 'dynamic') {
        cumulativeDynamicBufferBrackets = cumulativeDynamicBrackets.map(b => ({ min: b.min, max: b.max, pct: Math.round((b.pct ?? 14.6) * 10) / 1000 }));
      } else {
        parsedCumulativeThreshold = cumulativeThreshold === 'custom'
          ? parseFloat(customCumulativeThreshold) / 100
          : parseFloat(cumulativeThreshold);
        if (!parsedCumulativeThreshold || parsedCumulativeThreshold <= 0 || parsedCumulativeThreshold > 1) {
          setError('Invalid cumulative threshold value.');
          return;
        }
      }
      if (ogThresholdMode === 'dynamic') {
        ogDynamicBufferBrackets = ogDynamicBrackets.map(b => ({ min: b.min, max: b.max, pct: Math.round((b.pct ?? 14.6) * 10) / 1000 }));
      } else {
        parsedOgHighPct = parseFloat(ogPct) / 100;
        parsedOgLowPct  = parsedOgHighPct;
        if (!parsedOgHighPct || parsedOgHighPct <= 0 || parsedOgHighPct > 1) {
          setError('Invalid OG New High/Low % value.');
          return;
        }
      }
    }

    setResults(null);
    setError(null);
    setLastRequestPayload(null);
    setExportError(null);
    setElapsed(0);
    setIsRunning(true);
    setActiveSubTab('overview');
    abortRef.current = false;
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);

    try {
      // Only send *_selected_exceptions if the user actually deselected one;
      // null lets the backend default to "all active exceptions".
      const selectedParentExcIds = mergeRules
        .filter(r => selectedMergeRules.has(r.id))
        .flatMap(r => (r.exceptions || []).map(e => e.id));
      const someExcExcluded = selectedParentExcIds.some(id => !selectedMergeExceptions.has(id));

      const selectedCumParentExcIds = mergeRules
        .filter(r => selectedCumulativeRules.has(r.id))
        .flatMap(r => (r.exceptions || []).map(e => e.id));
      const someCumExcExcluded = selectedCumParentExcIds.some(id => !selectedCumulativeExceptions.has(id));

      const backtestPayload = {
        strategy, symbol, timeframe,
        start_date: startDate, end_date: endDate,
        deposit:  parseFloat(deposit)    || 10000,
        currency, leverage, modelling,
        lot_size:           Number.isFinite(parseFloat(lotSize))    ? parseFloat(lotSize)    : 0.01,
        commission_per_lot: Number.isFinite(parseFloat(commission)) ? parseFloat(commission) : 0,
        spread:             Number.isFinite(parseFloat(spread))     ? parseFloat(spread)     : 3,
        swap_long:          Number.isFinite(parseFloat(swapLong))   ? parseFloat(swapLong)   : -6.4,
        swap_short:         Number.isFinite(parseFloat(swapShort))  ? parseFloat(swapShort)  : -0.6,
        // Merge-aware mode
        use_merge_rules: useMergeRules,
        ...(useMergeRules && {
          merge_rules:      Array.from(selectedMergeRules).sort((a, b) => a - b),
          merge_threshold:  parsedMergeThreshold,
          merge_threshold_mode: mergeThreshold === 'dynamic' ? 'dynamic' : 'fixed',
          merge_dynamic_buffer_brackets: mergeDynamicBufferBrackets,
          merge_selected_exceptions: someExcExcluded
            ? Array.from(selectedMergeExceptions).sort((a, b) => a - b)
            : null,
          merge_exception_close_filters: Object.keys(excCloseFilters).length > 0 ? excCloseFilters : null,
          merge_level_overrides: Object.keys(levelOverrides).length > 0 ? levelOverrides : null,
          // Only send merge_required_conditions if not all 3 are selected; null = all 3 (today's default behavior)
          merge_required_conditions: mergeRequiredConditions.size === 3 ? null : Array.from(mergeRequiredConditions),
        }),
        // Cumulative-aware mode — OG-ROW grouping instead of plain merge grouping
        use_cumulative: useCumulative,
        ...(useCumulative && {
          cumulative_rules:      Array.from(selectedCumulativeRules).sort((a, b) => a - b),
          og_high_pct: parsedOgHighPct,
          og_low_pct:  parsedOgLowPct,
          og_threshold_mode: ogThresholdMode,
          og_dynamic_buffer_brackets: ogDynamicBufferBrackets,
          cumulative_threshold:  parsedCumulativeThreshold,
          cumulative_threshold_mode: cumulativeThreshold === 'dynamic' ? 'dynamic' : 'fixed',
          cumulative_dynamic_buffer_brackets: cumulativeDynamicBufferBrackets,
          cumulative_selected_exceptions: someCumExcExcluded
            ? Array.from(selectedCumulativeExceptions).sort((a, b) => a - b)
            : null,
          cumulative_exception_close_filters: Object.keys(cumExcCloseFilters).length > 0 ? cumExcCloseFilters : null,
          cumulative_level_overrides: Object.keys(cumLevelOverrides).length > 0 ? cumLevelOverrides : null,
          // Only send cumulative_required_conditions if not all 3 are selected; null = all 3 (today's default behavior)
          cumulative_required_conditions: cumulativeRequiredConditions.size === 3 ? null : Array.from(cumulativeRequiredConditions),
        }),
      };

      const data = await api.runBacktest(backtestPayload);
      if (!abortRef.current) {
        setResults(data);
        setLastRequestPayload(backtestPayload);
      }
    } catch (err) {
      if (!abortRef.current) setError(err.message || 'Backtest failed. Check backend logs.');
    } finally {
      clearInterval(timerRef.current);
      setIsRunning(false);
    }
  };

  const handleExportExcel = async () => {
    if (!results || !lastRequestPayload) return;
    setExporting(true);
    setExportError(null);
    try {
      const blob = await api.exportBacktestExcel({ request: lastRequestPayload, result: results });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backtest_${symbol}_${timeframe}_${Date.now()}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => () => clearInterval(timerRef.current), []);

  const isCustomDate    = datePeriod === 'Custom range';
  const showForwardDate = forward === 'From date';
  const showCustomDelay = delays === 'Custom delay...';

  const TABS = [
    { key: 'overview', label: 'Overview' },
    { key: 'backtest', label: 'Backtest' },
    { key: 'graph',    label: 'Graph' },
    { key: 'agents',   label: 'Agents' },
    { key: 'journal',  label: 'Journal' },
  ];

  const renderContent = () => {
    // Loading state
    if (isRunning) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[200px] gap-3 text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-muted">
            Running backtest on <span className="text-text-base font-medium">{symbol}</span> ({timeframe})…
          </p>
        </div>
      );
    }

    // Error state
    if (error) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[160px] gap-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      );
    }

    // Empty state
    if (!results) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[160px] gap-3 text-center">
          <BarChart2 size={28} className="text-text-dim opacity-40" />
          <p className="text-sm text-text-muted">
            Configure settings above and click <span className="text-text-base font-medium">Start</span> to run the backtest.
          </p>
        </div>
      );
    }

    // Results ready
    switch (activeSubTab) {
      case 'overview':
        return (
          <div className="flex flex-col gap-4">
            {results.metrics && <MetricsTable metrics={results.metrics} />}
            {results.summary && (
              <div className="flex items-center gap-3 text-xs text-text-muted">
                <span className="text-green-400 font-medium">{results.summary.winning_trades} wins</span>
                <span>/</span>
                <span className="text-red-400 font-medium">{results.summary.losing_trades} losses</span>
                <span>/</span>
                <span className="text-yellow-400 font-medium">{results.summary.open_trades} open</span>
              </div>
            )}
          </div>
        );
      case 'backtest':
        return (
          <BacktestTab
            trades={results.trades}
            deals={results.deals}
            barPlan={results.bar_plan}
            barPlanTruncated={results.bar_plan_truncated}
            symbol={symbol}
            timeframe={timeframe}
          />
        );
      case 'graph':
        return (
          <GraphTab
            equityCurve={results.equity_curve}
            drawdownCurve={results.drawdown_curve}
            timeAnalytics={results.time_analytics}
          />
        );
      case 'agents':
        return <AgentsTab />;
      case 'journal':
        return <JournalTab journal={results.journal} />;
      default:
        return null;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="p-6 flex flex-col gap-4 h-full"
    >
      {/* ── Config card ──────────────────────────────────────────────────── */}
      <div className="card-dark p-6 flex flex-col gap-0.5">

        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-text-dim">Backtest Configuration</span>
          <button
            onClick={handleSaveDefault}
            disabled={savingDefault}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border border-white/10 text-text-muted hover:border-accent hover:text-text-base transition-all disabled:opacity-50"
          >
            {savingDefault ? 'Saving…' : `Save as Default (${timeframe})`}
          </button>
        </div>
        {saveDefaultNotice && (
          <p className={`text-xs mb-2 ${saveDefaultNotice.ok ? 'text-green-400' : 'text-red-400'}`}>
            {saveDefaultNotice.msg}
          </p>
        )}

        <Row label="Strategy">
          <Sel value={strategy} onChange={setStrategy} className="flex-1 max-w-md">
            <option value="strategy_1">Strategy 1 — UTP/DTP Cross</option>
          </Sel>
        </Row>

        <Row label="Symbol">
          <Sel value={symbol} onChange={setSymbol} className="w-40">
            {SYMBOLS.map(s => <option key={s}>{s}</option>)}
          </Sel>
          <Sel value={timeframe} onChange={setTimeframe} className="w-28">
            {TIMEFRAMES.map(t => <option key={t}>{t}</option>)}
          </Sel>
        </Row>

        <Row label="Date">
          <Sel value={datePeriod} onChange={setDatePeriod} className="w-44">
            {DATE_PERIODS.map(d => <option key={d}>{d}</option>)}
          </Sel>
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
            disabled={!isCustomDate}
            className={`input-dark w-40 ${!isCustomDate ? 'opacity-50 cursor-not-allowed' : ''}`} />
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
            disabled={!isCustomDate}
            className={`input-dark w-40 ${!isCustomDate ? 'opacity-50 cursor-not-allowed' : ''}`} />
        </Row>

        <Row label="Forward">
          <Sel value={forward} onChange={setForward} className="w-44">
            {FORWARD_OPTS.map(o => <option key={o}>{o}</option>)}
          </Sel>
          {showForwardDate && (
            <input type="date" value={forwardDate} onChange={e => setForwardDate(e.target.value)} className="input-dark w-40" />
          )}
        </Row>

        <Row label="Delays">
          <Sel value={delays} onChange={setDelays} className="flex-1 max-w-xs">
            {DELAYS_OPTS.map(o => <option key={o}>{o}</option>)}
          </Sel>
          {showCustomDelay && (
            <div className="flex items-center gap-2">
              <input type="number" min="1" max="9999" value={customDelay} onChange={e => setCustomDelay(e.target.value)}
                className="input-dark w-24 text-right" />
              <span className="text-sm text-text-muted">ms</span>
            </div>
          )}
          <span className="flex items-center gap-1.5 text-xs text-white">
            <Info size={12} className="flex-shrink-0" />
            emulates slippage and requotes
          </span>
        </Row>

        <Row label="Modelling">
          <Sel value={modelling} onChange={setModelling} className="flex-1 max-w-xs">
            {MODELLING_OPTS.map(o => <option key={o}>{o}</option>)}
          </Sel>
          <Check checked={profitInPips} onChange={() => setProfitInPips(v => !v)} label="profit in pips for faster calculations" />
        </Row>

        <Row label="Deposit">
          <input type="number" value={deposit} onChange={e => setDeposit(e.target.value)}
            className="input-dark w-32 text-right" min="1" />
          <Sel value={currency} onChange={setCurrency} className="w-24">
            {CURRENCIES.map(c => <option key={c}>{c}</option>)}
          </Sel>
          <Sel value={leverage} onChange={setLeverage} className="w-28">
            {LEVERAGES.map(l => <option key={l}>{l}</option>)}
          </Sel>
          <span className="text-sm text-white">leverage</span>
          <input type="number" value={lotSize} onChange={e => setLotSize(e.target.value)}
            className="input-dark w-20 text-right" step="0.01" min="0.01" placeholder="0.01" />
          <span className="text-sm text-white">lot</span>
        </Row>

        {/* Commission / Spread / Swap — collapsed into a single row */}
        <Row label="Costs">
          <div className="flex items-center gap-2">
            <span className="text-xs text-white">Commission:</span>
            <input type="number" value={commission} onChange={e => setCommission(e.target.value)}
              className="input-dark w-20 text-right text-xs" step="0.1" />
            <span className="text-xs text-white">$/lot</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-white">Spread:</span>
            <input type="number" value={spread} onChange={e => setSpread(e.target.value)}
              className="input-dark w-20 text-right text-xs" step="0.1" />
            <span className="text-xs text-white">pts</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-white">Swap L/S:</span>
            <input type="number" value={swapLong} onChange={e => setSwapLong(e.target.value)}
              className="input-dark w-20 text-right text-xs" step="0.1" />
            <span className="text-xs text-white">/</span>
            <input type="number" value={swapShort} onChange={e => setSwapShort(e.target.value)}
              className="input-dark w-20 text-right text-xs" step="0.1" />
          </div>
        </Row>

        <Row label="Grouping Mode">
          <div className="flex items-center gap-2">
            {[
              ['none', 'None'],
              ['merge', 'Merge Rules'],
              ['cumulative', 'Cumulative'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setGroupingMode(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  groupingMode === mode
                    ? (mode === 'cumulative' ? 'bg-pink-600 text-white border-pink-600' : 'bg-violet-600 text-white border-violet-600')
                    : 'text-gray-300 border-white/10 hover:border-violet-500'
                }`}
                style={groupingMode !== mode ? { background: 'rgba(255,255,255,0.06)' } : {}}
              >
                {label}
              </button>
            ))}
          </div>
        </Row>

        {useMergeRules && (
          <Row label="Merge Rules">
            <RuleSelectionPanel
              label="Merge Rules"
              threshold={mergeThreshold} setThreshold={setMergeThreshold}
              customThreshold={customMergeThreshold} setCustomThreshold={setCustomMergeThreshold}
              dynamicBrackets={mergeDynamicBrackets} setDynamicBrackets={setMergeDynamicBrackets}
              rules={mergeRules} rulesLoading={mergeRulesLoading}
              selectedRules={selectedMergeRules} selectedExceptions={selectedMergeExceptions}
              toggleRule={toggleMergeRule} toggleException={toggleMergeException} toggleAllRules={toggleAllMergeRules}
              excCloseFilters={excCloseFilters} setExcCloseFilter={setExcCloseFilter}
              levelOverrides={levelOverrides} setLevelOverride={setLevelOverride}
              requiredConditions={mergeRequiredConditions} toggleRequiredCondition={toggleMergeRequiredCondition}
            />
          </Row>
        )}

        {useCumulative && (
          <Row label="Cumulative">
            <OgThresholdPanel
              ogPct={ogPct} setOgPct={setOgPct}
              ogThresholdMode={ogThresholdMode} setOgThresholdMode={setOgThresholdMode}
              ogDynamicBrackets={ogDynamicBrackets} setOgDynamicBrackets={setOgDynamicBrackets}
            />
            <RuleSelectionPanel
              label="Cumulative Rules"
              threshold={cumulativeThreshold} setThreshold={setCumulativeThreshold}
              customThreshold={customCumulativeThreshold} setCustomThreshold={setCustomCumulativeThreshold}
              dynamicBrackets={cumulativeDynamicBrackets} setDynamicBrackets={setCumulativeDynamicBrackets}
              rules={mergeRules} rulesLoading={mergeRulesLoading}
              selectedRules={selectedCumulativeRules} selectedExceptions={selectedCumulativeExceptions}
              toggleRule={toggleCumulativeRule} toggleException={toggleCumulativeException} toggleAllRules={toggleAllCumulativeRules}
              excCloseFilters={cumExcCloseFilters} setExcCloseFilter={setCumExcCloseFilter}
              levelOverrides={cumLevelOverrides} setLevelOverride={setCumLevelOverride}
              requiredConditions={cumulativeRequiredConditions} toggleRequiredCondition={toggleCumulativeRequiredCondition}
            />
          </Row>
        )}

      </div>

      {/* ── Results panel ─────────────────────────────────────────────────── */}
      <div className="card-dark flex flex-col flex-1 min-h-0">

        {/* Tab bar + controls */}
        <div className="flex items-center justify-between px-4 pt-3 pb-0 border-b border-white/[0.06]">
          <div className="flex items-end gap-1">
            {TABS.map(({ key, label }) => (
              <SubTab key={key} label={label}
                active={activeSubTab === key}
                onClick={() => !isRunning && setActiveSubTab(key)} />
            ))}
          </div>

          <div className="flex items-center gap-3 pb-2">
            {results && !isRunning && (
              <button
                onClick={handleExportExcel}
                disabled={exporting}
                title={exportError || undefined}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-sm font-medium border transition-all duration-200 ${
                  exportError
                    ? 'border-red-500/50 text-red-400'
                    : 'border-white/10 text-text-muted hover:border-accent hover:text-text-base'
                } ${exporting ? 'opacity-60 cursor-wait' : ''}`}
              >
                <Download size={14} />
                {exporting ? 'Exporting…' : 'Export to Excel'}
              </button>
            )}
            <div className="flex items-center gap-1.5 text-sm font-mono text-text-muted bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5">
              <Clock size={13} className="text-text-dim" />
              <span>{fmt(elapsed)}</span>
            </div>
            <button
              onClick={handleStartStop}
              className={`flex items-center gap-2 px-5 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200 ${
                isRunning
                  ? 'bg-red-500/90 hover:bg-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.35)]'
                  : 'btn-accent'
              }`}
            >
              {isRunning ? <Square size={14} /> : <Play size={14} />}
              {isRunning ? 'Stop' : 'Start'}
            </button>
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 p-5 overflow-auto">
          {renderContent()}
        </div>
      </div>
    </motion.div>
  );
}
