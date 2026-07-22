import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Hash, Play, Loader2, AlertCircle, ChevronDown, ChevronRight, ArrowLeft,
} from 'lucide-react';
import api from '../services/api';
import BatchTradingPlanModal from './BatchTradingPlanModal';

const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'H5', '5H+', 'D1', 'W1', 'MN1'];

// Dynamic (range-based) buffer: each row of DEFAULT_DYNAMIC_BRACKETS covers an
// abs_range band (price points, half-open [min, max)); the user assigns one of
// these Fibonacci pcts to each band. The last row is open-ended (max: null).
const DYNAMIC_BUFFER_PCTS = [14.6, 23.6, 38.2, 61.8, 100, 138.2, 161.8, 261.8, 423.6];
const DEFAULT_DYNAMIC_BRACKETS = [
  { min: 0,   max: 5   },
  { min: 5,   max: 10  },
  { min: 10,  max: 20  },
  { min: 20,  max: 30  },
  { min: 30,  max: 40  },
  { min: 40,  max: 50  },
  { min: 50,  max: 60  },
  { min: 60,  max: 70  },
  { min: 70,  max: 80  },
  { min: 80,  max: 90  },
  { min: 90,  max: 100 },
  { min: 100, max: null },
].map(b => ({ ...b, pct: null }));
const bracketLabel = (b) => (b.max == null ? `> ${b.min}` : `${b.min} – ${b.max}`);

const glassStyle = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.30), inset 0 1px 0 rgba(255,255,255,0.06)',
};

const darkInput = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.10)',
  color: '#f3f4f6',
};

const fmtTs = (ts) => {
  if (!ts) return '—';
  return String(ts).replace('T', ' ').slice(0, 19);
};

const fmtNum = (v, decimals = 2) => {
  if (v == null) return '—';
  return Number(v).toFixed(decimals);
};

const VIEWS = { CONFIG: 'config', RESULTS: 'results' };

export default function NumberOfInstances() {
  const [view, setView] = useState(VIEWS.CONFIG);

  // ── Config form state ──────────────────────────────────────────────────────
  const [symbol,    setSymbol]    = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('H1');
  const [startDate, setStartDate] = useState('');
  const [endDate,   setEndDate]   = useState('');
  const [threshold, setThreshold] = useState('0.073');
  const [customThreshold, setCustomThreshold] = useState('');
  const [dynamicBrackets, setDynamicBrackets] = useState(() => DEFAULT_DYNAMIC_BRACKETS.map(b => ({ ...b })));

  // ── Run state ──────────────────────────────────────────────────────────────
  const [running,  setRunning]  = useState(false);
  const [runError, setRunError] = useState(null);
  const [session,  setSession]  = useState(null);
  const pollRef  = useRef(null);
  const errorRef = useRef(null);

  // ── Counts (per-rule fired totals) ─────────────────────────────────────────
  const [counts,         setCounts]         = useState([]);
  const [countsLoading,  setCountsLoading]  = useState(false);
  const [countsError,    setCountsError]    = useState(null);
  const [expandedRuleId, setExpandedRuleId] = useState(null);

  // ── Instances (bars matching a clicked count) ──────────────────────────────
  const [instancesFor,     setInstancesFor]     = useState(null); // { label, ruleOrder, exceptionOrder }
  const [instances,        setInstances]        = useState([]);
  const [instancesLoading, setInstancesLoading] = useState(false);
  const [instancesError,   setInstancesError]   = useState(null);

  // ── Trading plan modal ──────────────────────────────────────────────────────
  const [tradingPlan, setTradingPlan] = useState(null);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  useEffect(() => {
    if (runError && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [runError]);

  const fetchCounts = async (sessionId) => {
    setCountsLoading(true);
    setCountsError(null);
    try {
      const resp = await api.getInstanceCounts(sessionId);
      if (resp?.success) setCounts(resp.rules || []);
      else setCountsError(resp?.message || 'Failed to load counts.');
    } catch (e) {
      setCountsError(e?.message || 'Failed to load counts.');
    } finally {
      setCountsLoading(false);
    }
  };

  // ── Run analysis ───────────────────────────────────────────────────────────
  const handleRun = async () => {
    if (!symbol || !timeframe || !startDate || !endDate) {
      setRunError('Please fill in all fields.');
      return;
    }
    setRunning(true);
    setRunError(null);
    setSession(null);
    setCounts([]);
    setExpandedRuleId(null);
    setInstancesFor(null);
    setInstances([]);

    try {
      let parsedThreshold = 0.146;
      let dynamicBufferBrackets = null;

      if (threshold === 'dynamic') {
        dynamicBufferBrackets = dynamicBrackets.map(b => ({ min: b.min, max: b.max, pct: Math.round((b.pct ?? 14.6) * 10) / 1000 }));
      } else {
        parsedThreshold = threshold === 'custom'
          ? parseFloat(customThreshold) / 100
          : parseFloat(threshold);

        if (!parsedThreshold || parsedThreshold <= 0 || parsedThreshold > 1) {
          setRunError('Invalid threshold value.');
          setRunning(false);
          return;
        }
      }

      const resp = await api.runMergeAnalysis({
        symbol,
        timeframe,
        start_date:              startDate.slice(0, 16),
        end_date:                endDate.slice(0, 16),
        rules:                   [],    // empty = all enabled rules
        threshold:               parsedThreshold,
        threshold_mode:          threshold === 'dynamic' ? 'dynamic' : 'fixed',
        dynamic_buffer_brackets: dynamicBufferBrackets,
        selected_exceptions:     null,  // null = all exceptions active
      });

      if (!resp?.success) {
        setRunError(resp?.message || 'Failed to start analysis.');
        setRunning(false);
        return;
      }

      const sid = resp.session_id;
      setSession({ session_id: sid, status: 'pending', table_name: resp.table_name });

      pollRef.current = setInterval(async () => {
        try {
          const statusResp = await api.getMergeSession(sid);
          const s = statusResp?.session;
          if (!s) return;
          setSession(s);

          if (s.status === 'complete') {
            clearInterval(pollRef.current);
            await fetchCounts(sid);
            setRunning(false);
            setView(VIEWS.RESULTS);
          } else if (s.status === 'error') {
            clearInterval(pollRef.current);
            setRunError(s.error_detail || 'Analysis failed.');
            setRunning(false);
          }
        } catch (e) {
          // poll errors are silent; keep trying
        }
      }, 2000);
    } catch (e) {
      setRunError(e?.message || 'Network error.');
      setRunning(false);
    }
  };

  const toggleRuleExpanded = (ruleId) => {
    setExpandedRuleId(prev => (prev === ruleId ? null : ruleId));
  };

  const handleShowInstances = async (label, ruleOrder, exceptionOrder) => {
    if (!session?.session_id) return;
    setInstancesFor({ label, ruleOrder, exceptionOrder });
    setInstances([]);
    setInstancesError(null);
    setInstancesLoading(true);
    try {
      const resp = await api.getInstances(session.session_id, { ruleOrder, exceptionOrder });
      if (resp?.success) setInstances(resp.instances || []);
      else setInstancesError(resp?.message || 'Failed to load instances.');
    } catch (e) {
      setInstancesError(e?.message || 'Failed to load instances.');
    } finally {
      setInstancesLoading(false);
    }
  };

  const handleOpenBar = (instance) => {
    const row = instance.row;
    setTradingPlan({
      ts:        row.plan_bar_ts,
      rowId:     row.id,
      barDetail: row.bar_details?.[0] ?? null,
      prevRows:  instance.prev_rows || [],
      currentRow: row,
    });
  };

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <>
    <div className="p-4 md:p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl" style={{ background: 'rgba(139,92,246,0.15)' }}>
            <Hash size={20} className="text-violet-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-100">Number of Instances</h2>
            <p className="text-xs text-gray-400">
              Check how often each merge rule actually fires
            </p>
          </div>
        </div>
        {view === VIEWS.RESULTS && (
          <button
            onClick={() => setView(VIEWS.CONFIG)}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-100 transition-colors"
          >
            <ArrowLeft size={14} /> Back to config
          </button>
        )}
      </div>

      {/* ─── CONFIG VIEW ──────────────────────────────────────────────────── */}
      {view === VIEWS.CONFIG && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="rounded-2xl p-5 space-y-5" style={glassStyle}>
            <div className="flex flex-wrap gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Symbol</label>
                <input
                  type="text"
                  value={symbol}
                  onChange={e => setSymbol(e.target.value.toUpperCase())}
                  placeholder="XAUUSD"
                  className="px-3 py-2 rounded-lg text-sm font-mono w-32 focus:outline-none focus:ring-2 focus:ring-violet-500 placeholder-gray-600"
                  style={darkInput}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Timeframe</label>
                <select
                  value={timeframe}
                  onChange={e => setTimeframe(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  style={darkInput}
                >
                  {TIMEFRAMES.map(tf => <option key={tf} value={tf}>{tf}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Start Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  style={darkInput}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">End Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  style={darkInput}
                />
              </div>
            </div>

            {/* Threshold selector */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                New High / Low Threshold
              </label>
              <div className="flex items-center gap-3 flex-wrap">
                {[['7.3%', '0.073'], ['14.6%', '0.146']].map(([label, val]) => (
                  <button
                    key={val}
                    onClick={() => setThreshold(val)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all
                      ${threshold === val
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'text-gray-300 hover:text-gray-100 hover:border-violet-500'}`}
                    style={threshold !== val ? { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' } : {}}
                  >
                    {label}
                  </button>
                ))}
                <button
                  onClick={() => setThreshold('custom')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all
                    ${threshold === 'custom'
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'text-gray-300 hover:text-gray-100 hover:border-violet-500'}`}
                  style={threshold !== 'custom' ? { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' } : {}}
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
                      className="w-24 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 placeholder-gray-600"
                      style={darkInput}
                    />
                    <span className="text-sm text-gray-400">%</span>
                  </div>
                )}
                <button
                  onClick={() => setThreshold('dynamic')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all
                    ${threshold === 'dynamic'
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'text-gray-300 hover:text-gray-100 hover:border-violet-500'}`}
                  style={threshold !== 'dynamic' ? { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' } : {}}
                >
                  Dynamic (by range)
                </button>
              </div>
              {threshold === 'dynamic' && (
                <div className="mt-2 rounded-lg p-3" style={glassStyle}>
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
                          className="text-xs rounded px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          style={darkInput}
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

            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-2 px-6 py-2.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-all shadow-sm"
            >
              {running
                ? <><Loader2 size={16} className="animate-spin" /> Running…</>
                : <><Play size={16} /> Run</>}
            </button>

            {running && session && (
              <div className="flex items-center gap-2 text-xs text-violet-400">
                <Loader2 size={12} className="animate-spin" />
                Status: <strong>{session.status}</strong>
              </div>
            )}
          </div>

          {runError && (
            <div ref={errorRef} className="flex items-center gap-2 px-4 py-3 rounded-xl text-red-400 text-sm" style={{ background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.20)' }}>
              <AlertCircle size={16} />
              {String(runError)}
            </div>
          )}
        </motion.div>
      )}

      {/* ─── RESULTS VIEW ─────────────────────────────────────────────────── */}
      {view === VIEWS.RESULTS && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {countsLoading && (
            <div className="flex items-center gap-2 text-sm text-gray-400 py-6 justify-center">
              <Loader2 size={16} className="animate-spin" /> Loading counts…
            </div>
          )}

          {countsError && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl text-red-400 text-sm" style={{ background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.20)' }}>
              <AlertCircle size={16} />
              {String(countsError)}
            </div>
          )}

          {!countsLoading && !countsError && (
            <div className="rounded-2xl overflow-hidden" style={glassStyle}>
              {counts.map(rule => {
                const expanded = expandedRuleId === rule.rule_id;
                return (
                  <div key={rule.rule_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <div className="flex items-center justify-between px-4 py-3">
                      <button
                        onClick={() => toggleRuleExpanded(rule.rule_id)}
                        className="flex items-center gap-2 text-left flex-1 min-w-0"
                      >
                        {expanded
                          ? <ChevronDown size={14} className="text-gray-500 shrink-0" />
                          : <ChevronRight size={14} className="text-gray-500 shrink-0" />}
                        <span className="text-sm font-semibold text-gray-100 truncate">{rule.name}</span>
                        {rule.description && (
                          <span className="text-xs text-gray-500 truncate hidden md:inline">— {rule.description}</span>
                        )}
                      </button>
                      <button
                        onClick={() => handleShowInstances(rule.name, rule.rule_order, undefined)}
                        disabled={rule.total_count === 0}
                        className={`ml-3 px-3 py-1 rounded-lg text-sm font-mono font-bold shrink-0 transition-all
                          ${rule.total_count > 0
                            ? 'bg-violet-600/20 text-violet-300 hover:bg-violet-600/30 cursor-pointer'
                            : 'text-gray-600 cursor-default'}`}
                      >
                        {rule.total_count}
                      </button>
                    </div>

                    {expanded && (
                      <div className="px-4 pb-3 pl-9 space-y-1">
                        <div className="flex items-center justify-between py-1.5 px-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                          <span className="text-xs text-gray-400">Main</span>
                          <button
                            onClick={() => handleShowInstances(`${rule.name} — Main`, rule.rule_order, -1)}
                            disabled={rule.main_count === 0}
                            className={`px-2 py-0.5 rounded text-xs font-mono font-bold
                              ${rule.main_count > 0 ? 'text-violet-300 hover:text-violet-200 cursor-pointer' : 'text-gray-600 cursor-default'}`}
                          >
                            {rule.main_count}
                          </button>
                        </div>
                        {rule.exceptions.map(exc => (
                          <div key={exc.exception_id} className="flex items-center justify-between py-1.5 px-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                            <span className="text-xs text-gray-400 truncate">{exc.name}</span>
                            <button
                              onClick={() => handleShowInstances(`${rule.name} — ${exc.name}`, rule.rule_order, exc.exception_order)}
                              disabled={exc.count === 0}
                              className={`px-2 py-0.5 rounded text-xs font-mono font-bold shrink-0
                                ${exc.count > 0 ? 'text-violet-300 hover:text-violet-200 cursor-pointer' : 'text-gray-600 cursor-default'}`}
                            >
                              {exc.count}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {counts.length === 0 && (
                <div className="text-center py-8 text-sm text-gray-500">No enabled rules found.</div>
              )}
            </div>
          )}

          {/* Instances panel */}
          {instancesFor && (
            <div className="rounded-2xl p-4 space-y-2" style={glassStyle}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-100">
                  {instancesFor.label}{' '}
                  <span className="text-gray-500 font-normal">({instances.length} bar{instances.length !== 1 ? 's' : ''})</span>
                </h3>
                <button onClick={() => setInstancesFor(null)} className="text-xs text-gray-400 hover:text-gray-100">Close</button>
              </div>
              {instancesLoading && (
                <div className="flex items-center gap-2 text-xs text-gray-400 py-3">
                  <Loader2 size={13} className="animate-spin" /> Loading bars…
                </div>
              )}
              {instancesError && <p className="text-red-400 text-xs">{instancesError}</p>}
              {!instancesLoading && !instancesError && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                        <th className="px-3 py-2 text-left font-semibold text-gray-500">Bar (MT5)</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-500">Bars</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-500">Close</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-500">Matched</th>
                      </tr>
                    </thead>
                    <tbody>
                      {instances.map((inst, i) => (
                        <tr
                          key={i}
                          onClick={() => handleOpenBar(inst)}
                          className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                          style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}
                        >
                          <td className="px-3 py-2 font-mono text-gray-200 whitespace-nowrap">{fmtTs(inst.row.plan_bar_ts)}</td>
                          <td className="px-3 py-2 text-center">
                            {inst.row.is_merged
                              ? <span className="px-1.5 py-0.5 rounded font-bold text-amber-300" style={{ background: 'rgba(245,158,11,0.18)' }}>{inst.row.bars_count}</span>
                              : <span className="text-gray-500">1</span>}
                          </td>
                          <td className="px-3 py-2 font-mono text-gray-300">{fmtNum(inst.row.close)}</td>
                          <td className="px-3 py-2 text-gray-400 capitalize">{inst.matched_via}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}
    </div>

    <BatchTradingPlanModal
      ts={tradingPlan?.ts}
      symbol={symbol}
      timeframe={session?.timeframe || timeframe}
      barDetail={tradingPlan?.barDetail}
      prevRows={tradingPlan?.prevRows}
      currentRow={tradingPlan?.currentRow}
      sessionId={session?.session_id}
      rowId={tradingPlan?.rowId}
      onClose={() => setTradingPlan(null)}
    />
    </>
  );
}
