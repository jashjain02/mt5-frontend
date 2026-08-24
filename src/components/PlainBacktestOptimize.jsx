import { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronDown, Play, Square, Info, ArrowUp, ArrowDown, ArrowUpDown,
  RefreshCw, Trash2, Eye, AlertTriangle,
} from 'lucide-react';
import plainBacktestApi from '../services/plainBacktestApi';
import optimizeApi from '../services/plainBacktestOptimizeApi';
import { RC_CLOSE_LEVELS, FC_CLOSE_LEVELS } from '../utils/mergeThresholdBrackets';

/*
 * Plain Backtesting "Optimize" mode — MT5-Strategy-Tester-style exhaustive
 * grid search over Range/ATR merge_method values crossed with Close Filter
 * variants, scoped entirely to the Plain Backtesting tab (rendered by
 * PlainBacktest.jsx when its own `mode` state is 'optimize'). Talks only to
 * services/plainBacktestOptimizeApi.js for the grid job itself, and reuses
 * the EXISTING services/plainBacktestApi.js.runPlainBacktest() unmodified
 * for the "View Full Result" single-combo drill-down — the parent then
 * renders that result through its own existing single-run view/export.
 *
 * Input primitives/constants below are intentionally duplicated from
 * PlainBacktest.jsx (nothing there is factored into an importable
 * subcomponent) rather than imported, matching this codebase's convention
 * of keeping each tab/mode fully self-contained.
 */

/* ─── Option sets (duplicated from PlainBacktest.jsx) ──────────────────────── */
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
const MODELLING_OPTS = [
  'Every tick','Every tick based on real ticks',
  'OHLC on M1','Open prices only','Math calculations',
];
const CURRENCIES  = ['USD','EUR','GBP','JPY','CHF','AUD','CAD'];
const LEVERAGES   = ['1:1','1:2','1:5','1:10','1:25','1:50','1:100','1:200','1:500','1:1000'];

const MAX_COMBINATIONS = 2000;

/* ─── Date helpers (duplicated from PlainBacktest.jsx) ─────────────────────── */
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

/* ─── Formatters (duplicated from PlainBacktest.jsx) ────────────────────────── */
const fmtCurr = (v) => v == null ? '—' : `${v >= 0 ? '+' : '-'}$${Math.abs(Number(v)).toFixed(2)}`;
const fmtNum  = (v, dp=2) => v == null ? '—' : Number(v).toFixed(dp);
const fmtPct  = (v) => v == null ? '—' : `${Number(v).toFixed(2)}%`;

/* ─── Shared primitives (duplicated from PlainBacktest.jsx) ────────────────── */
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
  <label className="flex items-center gap-1.5 text-xs text-white cursor-pointer select-none">
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
      className="accent-accent w-3.5 h-3.5" />
    {label}
  </label>
);

/* ─── Grid-size estimation (client-side mirror of the backend's grid math) ──── */
const frangeCount = (start, step, stop) => {
  const s = parseFloat(start), st = parseFloat(step), e = parseFloat(stop);
  if (!Number.isFinite(s) || !Number.isFinite(st) || !Number.isFinite(e) || st <= 0 || s > e) return 0;
  return Math.floor((e - s) / st + 1e-9) + 1;
};
const intRangeCount = (start, step, stop) => {
  const s = parseInt(start, 10), st = parseInt(step, 10), e = parseInt(stop, 10);
  if (!Number.isInteger(s) || !Number.isInteger(st) || !Number.isInteger(e) || st < 1 || s > e) return 0;
  return Math.floor((e - s) / st) + 1;
};

/* ─── Leaderboard columns ────────────────────────────────────────────────────── */
const COLUMNS = [
  { key: 'label',                  label: 'Params',        sortable: false },
  { key: 'net_profit',             label: 'Net Profit',    fmt: fmtCurr },
  { key: 'profit_factor',          label: 'Profit Factor', fmt: v => fmtNum(v, 2) },
  { key: 'recovery_factor',        label: 'Recovery Factor', fmt: v => fmtNum(v, 2) },
  { key: 'sharpe_ratio',           label: 'Sharpe Ratio',  fmt: v => fmtNum(v, 4) },
  { key: 'balance_dd_maximal_abs', label: 'Max Balance DD', fmt: v => v == null ? '—' : `$${fmtNum(v)}` },
  { key: 'total_trades',           label: 'Trades',        fmt: v => v ?? '—' },
  { key: 'win_rate',               label: 'Win Rate',      fmt: fmtPct },
];

export default function PlainBacktestOptimize({ onViewFullResult }) {
  /* Execution settings — same shape/defaults as PlainBacktest.jsx's single-run form. */
  const [symbol,      setSymbol]      = useState('XAUUSD');
  const [timeframe,   setTimeframe]   = useState('H1');
  const [datePeriod,  setDatePeriod]  = useState('Last 3 months');
  const [startDate,   setStartDate]   = useState(() => toYMD((() => { const d = new Date(); d.setMonth(d.getMonth() - 3); return d; })()));
  const [endDate,     setEndDate]     = useState(() => toYMD(new Date()));
  const [modelling,   setModelling]   = useState('OHLC on M1');
  const [deposit,     setDeposit]     = useState('10000');
  const [currency,    setCurrency]    = useState('USD');
  const [leverage,    setLeverage]    = useState('1:100');
  const [lotSize,     setLotSize]     = useState('0.01');
  const [commission,  setCommission]  = useState('0.0');
  const [spread,      setSpread]      = useState('3.0');
  const [swapLong,    setSwapLong]    = useState('-6.4');
  const [swapShort,   setSwapShort]   = useState('-0.6');

  /* Grid definition — Range branch, ATR branch (either or both), Close Filter. */
  const [rangeEnabled, setRangeEnabled] = useState(true);
  const [rangeStart, setRangeStart] = useState('0.3');
  const [rangeStep,  setRangeStep]  = useState('0.1');
  const [rangeStop,  setRangeStop]  = useState('0.7');

  const [atrEnabled, setAtrEnabled] = useState(false);
  const [atrPeriodStart, setAtrPeriodStart] = useState('10');
  const [atrPeriodStep,  setAtrPeriodStep]  = useState('2');
  const [atrPeriodStop,  setAtrPeriodStop]  = useState('20');
  const [atrMultStart, setAtrMultStart] = useState('1.0');
  const [atrMultStep,  setAtrMultStep]  = useState('0.2');
  const [atrMultStop,  setAtrMultStop]  = useState('2.0');

  const [closeFilterLevels, setCloseFilterLevels] = useState([]); // string[]
  const [closeFilterModes,  setCloseFilterModes]  = useState(['and']); // subset of ['and','or']
  const [includeBaseline,   setIncludeBaseline]   = useState(true);

  /* Job lifecycle */
  const [jobStatus, setJobStatus] = useState('idle'); // idle|pending|running|complete|error|cancelled
  const [sessionId, setSessionId] = useState(null); // needed by the Stop button, not just to kick off polling
  const [totalCombinations, setTotalCombinations] = useState(0);
  const [completedCombinations, setCompletedCombinations] = useState(0);
  const [jobError, setJobError] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const [stopping, setStopping] = useState(false);

  /* Leaderboard */
  const [results, setResults] = useState(null);
  const [sortColumn, setSortColumn] = useState('net_profit');
  const [sortDirection, setSortDirection] = useState('desc');

  /* Drill-down */
  const [viewingComboId, setViewingComboId] = useState(null);
  const [viewError, setViewError] = useState(null);

  /* History */
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const pollRef = useRef(null);
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  useEffect(() => {
    if (datePeriod === 'Custom range') return;
    const dates = periodToDates(datePeriod);
    if (dates) { setStartDate(dates.start); setEndDate(dates.end); }
  }, [datePeriod]);

  const isCustomDate = datePeriod === 'Custom range';
  const isBusy = jobStatus === 'pending' || jobStatus === 'running';

  const toggleCloseFilterLevel = (value) => {
    setCloseFilterLevels(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  };
  const toggleCloseFilterMode = (mode) => {
    setCloseFilterModes(prev => prev.includes(mode) ? prev.filter(m => m !== mode) : [...prev, mode]);
  };

  const estimatedCombinations = useMemo(() => {
    let methodCount = 0;
    if (rangeEnabled) methodCount += frangeCount(rangeStart, rangeStep, rangeStop);
    if (atrEnabled) {
      const periods = intRangeCount(atrPeriodStart, atrPeriodStep, atrPeriodStop);
      const mults   = frangeCount(atrMultStart, atrMultStep, atrMultStop);
      methodCount += periods * mults;
    }
    const filterCount = (includeBaseline ? 1 : 0) + closeFilterLevels.length * Math.max(closeFilterModes.length, 1);
    return methodCount * filterCount;
  }, [rangeEnabled, rangeStart, rangeStep, rangeStop, atrEnabled,
      atrPeriodStart, atrPeriodStep, atrPeriodStop, atrMultStart, atrMultStep, atrMultStop,
      closeFilterLevels, closeFilterModes, includeBaseline]);

  const validate = () => {
    if (!rangeEnabled && !atrEnabled) return 'Enable at least one of Range or ATR.';
    if (rangeEnabled) {
      const s = parseFloat(rangeStart), st = parseFloat(rangeStep), e = parseFloat(rangeStop);
      if (!Number.isFinite(s) || s <= 0) return 'Range Start must be a positive number.';
      if (!Number.isFinite(st) || st <= 0) return 'Range Step must be a positive number.';
      if (!Number.isFinite(e) || e < s) return 'Range Stop must be >= Range Start.';
    }
    if (atrEnabled) {
      const ps = parseInt(atrPeriodStart, 10), pst = parseInt(atrPeriodStep, 10), pe = parseInt(atrPeriodStop, 10);
      if (!Number.isInteger(ps) || ps < 2) return 'ATR Period Start must be an integer of 2 or more.';
      if (!Number.isInteger(pst) || pst < 1) return 'ATR Period Step must be a positive integer.';
      if (!Number.isInteger(pe) || pe < ps) return 'ATR Period Stop must be >= Period Start.';
      const ms = parseFloat(atrMultStart), mst = parseFloat(atrMultStep), me = parseFloat(atrMultStop);
      if (!Number.isFinite(ms) || ms <= 0) return 'ATR Multiplier Start must be a positive number.';
      if (!Number.isFinite(mst) || mst <= 0) return 'ATR Multiplier Step must be a positive number.';
      if (!Number.isFinite(me) || me < ms) return 'ATR Multiplier Stop must be >= Multiplier Start.';
    }
    if (!includeBaseline && closeFilterLevels.length === 0) {
      return 'Select at least one Close Filter level, or enable "Include no-filter baseline".';
    }
    if (estimatedCombinations <= 0) return 'Grid produced 0 combinations — check your Start/Step/Stop values.';
    if (estimatedCombinations > MAX_COMBINATIONS) {
      return `Grid too large: ${estimatedCombinations} combinations, max allowed is ${MAX_COMBINATIONS}. Narrow your ranges or reduce close-filter selections.`;
    }
    return null;
  };

  const pollSession = (sid) => {
    pollRef.current = setInterval(async () => {
      try {
        const resp = await optimizeApi.getPlainBacktestOptimizeSession(sid);
        const s = resp.session;
        setCompletedCombinations(s.completed_combinations);
        setJobStatus(s.status);
        // Live leaderboard, MT5-style: the backend now persists results
        // after every completed combo (not just at the end), so pick up
        // whatever's landed on every poll tick — sorted-by-net-profit by
        // default, so the current best-so-far naturally sits on top as
        // rows keep appending while the job is still running.
        if (s.results) setResults(s.results);
        if (s.status === 'complete' || s.status === 'cancelled') {
          clearInterval(pollRef.current);
        } else if (s.status === 'error') {
          clearInterval(pollRef.current);
          setJobError(s.error_detail || 'Optimization failed.');
        }
      } catch (e) {
        // poll errors are silent; keep trying (mirrors CumulativeTesting.jsx)
      }
    }, 2000);
  };

  const handleStartOptimize = async () => {
    if (isBusy) return;
    const err = validate();
    if (err) { setValidationError(err); return; }

    setValidationError(null);
    setJobError(null);
    setResults(null);
    setSessionId(null);
    setStopping(false);
    setCompletedCombinations(0);
    setJobStatus('pending');

    try {
      const payload = {
        symbol, timeframe, start_date: startDate, end_date: endDate,
        range_grid: {
          enabled: rangeEnabled,
          start: parseFloat(rangeStart), step: parseFloat(rangeStep), stop: parseFloat(rangeStop),
        },
        atr_grid: {
          enabled: atrEnabled,
          period_start: parseInt(atrPeriodStart, 10), period_step: parseInt(atrPeriodStep, 10), period_stop: parseInt(atrPeriodStop, 10),
          multiplier_start: parseFloat(atrMultStart), multiplier_step: parseFloat(atrMultStep), multiplier_stop: parseFloat(atrMultStop),
        },
        close_filter_levels: closeFilterLevels,
        close_filter_modes: closeFilterModes.length ? closeFilterModes : ['and'],
        include_no_filter_baseline: includeBaseline,
        deposit:  parseFloat(deposit) || 10000,
        currency, leverage, modelling,
        lot_size:           Number.isFinite(parseFloat(lotSize))    ? parseFloat(lotSize)    : 0.01,
        commission_per_lot: Number.isFinite(parseFloat(commission)) ? parseFloat(commission) : 0,
        spread:             Number.isFinite(parseFloat(spread))     ? parseFloat(spread)     : 3,
        swap_long:          Number.isFinite(parseFloat(swapLong))   ? parseFloat(swapLong)   : -6.4,
        swap_short:         Number.isFinite(parseFloat(swapShort))  ? parseFloat(swapShort)  : -0.6,
      };

      const resp = await optimizeApi.runPlainBacktestOptimize(payload);
      setSessionId(resp.session_id);
      setTotalCombinations(resp.total_combinations);
      pollSession(resp.session_id);
    } catch (err) {
      setJobStatus('idle');
      setJobError(err.message || 'Failed to start optimization. Check backend logs.');
    }
  };

  // First click: graceful stop (backend sends SIGTERM — worker finishes
  // whatever combo is already in flight, keeps its result, then exits).
  // Second click, if it's still going (e.g. one combo hung): backend
  // escalates to SIGKILL, an unconditional stop. Either way we don't need
  // to touch polling here — it already treats 'cancelled' as terminal and
  // will pick up the status change on its next tick.
  const handleStopOptimize = async () => {
    if (!sessionId || stopping) return;
    setStopping(true);
    try {
      await optimizeApi.stopPlainBacktestOptimize(sessionId);
    } catch (err) {
      setJobError(err.message || 'Failed to stop optimization.');
    } finally {
      setStopping(false);
    }
  };

  const handleSort = (key) => {
    if (sortColumn === key) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(key);
      setSortDirection('desc');
    }
  };

  const sortedResults = useMemo(() => {
    if (!results) return [];
    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...results].sort((a, b) => {
      const av = a[sortColumn], bv = b[sortColumn];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;   // nulls (failed combos) always sort last
      if (bv == null) return -1;
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }, [results, sortColumn, sortDirection]);

  const handleViewFullResult = async (row) => {
    setViewingComboId(row.combo_id);
    setViewError(null);
    try {
      const payload = {
        symbol, timeframe, start_date: startDate, end_date: endDate,
        merge_method: row.merge_method,
        ...(row.merge_method === 'range'
          ? { range_merge_threshold: row.range_merge_threshold }
          : { atr_period: row.atr_period, atr_multiplier: row.atr_multiplier }),
        ...(row.close_filter_level
          ? { close_filter_level: row.close_filter_level, close_filter_mode: row.close_filter_mode }
          : {}),
        deposit:  parseFloat(deposit) || 10000,
        currency, leverage, modelling,
        lot_size:           Number.isFinite(parseFloat(lotSize))    ? parseFloat(lotSize)    : 0.01,
        commission_per_lot: Number.isFinite(parseFloat(commission)) ? parseFloat(commission) : 0,
        spread:             Number.isFinite(parseFloat(spread))     ? parseFloat(spread)     : 3,
        swap_long:          Number.isFinite(parseFloat(swapLong))   ? parseFloat(swapLong)   : -6.4,
        swap_short:         Number.isFinite(parseFloat(swapShort))  ? parseFloat(swapShort)  : -0.6,
      };
      const result = await plainBacktestApi.runPlainBacktest(payload);
      onViewFullResult?.(payload, result);
    } catch (err) {
      setViewError(err.message || 'Failed to load full result for this combination.');
    } finally {
      setViewingComboId(null);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const resp = await optimizeApi.getPlainBacktestOptimizeSessions({});
      if (resp?.success) setSessions(resp.sessions || []);
    } catch (e) {
      // silent
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleToggleHistory = () => {
    setShowHistory(v => !v);
    if (!showHistory) loadHistory();
  };

  const handleLoadHistorySession = async (s) => {
    try {
      const resp = await optimizeApi.getPlainBacktestOptimizeSession(s.session_id);
      if (resp?.success) {
        const sess = resp.session;
        setSessionId(sess.session_id);
        setJobStatus(sess.status);
        setTotalCombinations(sess.total_combinations);
        setCompletedCombinations(sess.completed_combinations);
        setResults(sess.results || []);
        setJobError(sess.error_detail || null);
        setShowHistory(false);
      }
    } catch (e) {
      // silent
    }
  };

  const handleDeleteHistorySession = async (sid, e) => {
    e.stopPropagation();
    try {
      await optimizeApi.deletePlainBacktestOptimizeSession(sid);
      setSessions(prev => prev.filter(s => s.session_id !== sid));
    } catch (err) {
      // silent
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* ── Config card ──────────────────────────────────────────────────── */}
      <div className="card-dark p-6 flex flex-col gap-0.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-text-dim">Optimize — Range / ATR × Close Filter grid search</span>
          <button
            onClick={handleToggleHistory}
            className="flex items-center gap-1.5 px-3 py-1 text-xs text-text-muted hover:text-text-base rounded-lg border border-white/[0.08] bg-white/[0.04] transition-all"
          >
            <RefreshCw size={12} className={loadingHistory ? 'animate-spin' : ''} />
            {showHistory ? 'Hide Past Runs' : 'Past Runs'}
          </button>
        </div>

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

        <Row label="Modelling">
          <Sel value={modelling} onChange={setModelling} className="flex-1 max-w-xs">
            {MODELLING_OPTS.map(o => <option key={o}>{o}</option>)}
          </Sel>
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

        <Row label="Range Grid">
          <Check checked={rangeEnabled} onChange={setRangeEnabled} label="Enable" />
          <span className="text-xs text-white">Start:</span>
          <input type="number" value={rangeStart} onChange={e => setRangeStart(e.target.value)}
            disabled={!rangeEnabled} className="input-dark w-20 text-right text-xs" step="0.01" min="0.001" />
          <span className="text-xs text-white">Step:</span>
          <input type="number" value={rangeStep} onChange={e => setRangeStep(e.target.value)}
            disabled={!rangeEnabled} className="input-dark w-20 text-right text-xs" step="0.01" min="0.001" />
          <span className="text-xs text-white">Stop:</span>
          <input type="number" value={rangeStop} onChange={e => setRangeStop(e.target.value)}
            disabled={!rangeEnabled} className="input-dark w-20 text-right text-xs" step="0.01" min="0.001" />
        </Row>

        <Row label="ATR Grid">
          <Check checked={atrEnabled} onChange={setAtrEnabled} label="Enable" />
          <span className="text-xs text-white">Period start/step/stop:</span>
          <input type="number" value={atrPeriodStart} onChange={e => setAtrPeriodStart(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="1" min="2" />
          <input type="number" value={atrPeriodStep} onChange={e => setAtrPeriodStep(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="1" min="1" />
          <input type="number" value={atrPeriodStop} onChange={e => setAtrPeriodStop(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="1" min="2" />
        </Row>
        <Row label="">
          <span className="text-xs text-white">Multiplier start/step/stop:</span>
          <input type="number" value={atrMultStart} onChange={e => setAtrMultStart(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="0.1" min="0.01" />
          <input type="number" value={atrMultStep} onChange={e => setAtrMultStep(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="0.1" min="0.01" />
          <input type="number" value={atrMultStop} onChange={e => setAtrMultStop(e.target.value)}
            disabled={!atrEnabled} className="input-dark w-16 text-right text-xs" step="0.1" min="0.01" />
        </Row>

        <Row label="Close Filter">
          <div className="flex flex-col gap-2 w-full">
            <div className="flex items-center gap-4 flex-wrap">
              <Check checked={includeBaseline} onChange={setIncludeBaseline} label="Include no-filter baseline" />
              <Check checked={closeFilterModes.includes('and')} onChange={() => toggleCloseFilterMode('and')} label="AND mode" />
              <Check checked={closeFilterModes.includes('or')}  onChange={() => toggleCloseFilterMode('or')}  label="OR mode" />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 max-w-2xl">
              {[...RC_CLOSE_LEVELS, ...FC_CLOSE_LEVELS].map(opt => (
                <Check key={opt.value}
                  checked={closeFilterLevels.includes(opt.value)}
                  onChange={() => toggleCloseFilterLevel(opt.value)}
                  label={opt.label} />
              ))}
            </div>
          </div>
        </Row>

        <div className="flex items-center justify-between pt-3 mt-1 border-t border-white/[0.06]">
          <div className={`flex items-center gap-1.5 text-xs ${
            estimatedCombinations > MAX_COMBINATIONS || estimatedCombinations <= 0 ? 'text-red-400' : 'text-text-muted'
          }`}>
            {estimatedCombinations > MAX_COMBINATIONS && <AlertTriangle size={12} />}
            Estimated combinations: <span className="font-mono font-semibold">{estimatedCombinations}</span> (max {MAX_COMBINATIONS})
          </div>
          {isBusy ? (
            <button
              onClick={handleStopOptimize}
              disabled={stopping}
              title={stopping ? 'Sending stop request…' : 'Finishes the combination in flight, then stops — click again if it does not stop soon'}
              className={`flex items-center gap-2 px-5 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200 ${
                stopping ? 'bg-red-500/50 text-white cursor-wait' : 'bg-red-500/90 hover:bg-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.35)]'
              }`}
            >
              <Square size={14} />
              {stopping ? 'Stopping…' : 'Stop'}
            </button>
          ) : (
            <button
              onClick={handleStartOptimize}
              className="flex items-center gap-2 px-5 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200 btn-accent"
            >
              <Play size={14} />
              Run Optimization
            </button>
          )}
        </div>

        {validationError && <p className="text-xs text-red-400 pt-2">{validationError}</p>}
        {jobError && <p className="text-xs text-red-400 pt-2">{jobError}</p>}
        {jobStatus === 'cancelled' && (
          <p className="text-xs text-yellow-400 pt-2">
            Optimization stopped — showing the {completedCombinations} combination{completedCombinations === 1 ? '' : 's'} completed before stopping.
          </p>
        )}
      </div>

      {/* ── Past runs ────────────────────────────────────────────────────── */}
      {showHistory && (
        <div className="card-dark p-4 flex flex-col gap-2">
          {loadingHistory ? (
            <div className="p-6 text-center text-text-dim text-sm">Loading past runs…</div>
          ) : sessions.length === 0 ? (
            <div className="p-6 text-center text-text-dim text-sm">No past optimize runs found.</div>
          ) : (
            sessions.map(s => (
              <div key={s.session_id}
                onClick={() => handleLoadHistorySession(s)}
                className="flex items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 cursor-pointer hover:bg-white/[0.06] transition-all">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono font-semibold text-text-base">{s.symbol}/{s.timeframe}</span>
                  <span className={`px-2 py-0.5 rounded-full font-medium ${
                    s.status === 'complete' ? 'text-emerald-300 bg-emerald-500/15'
                      : s.status === 'error' ? 'text-red-400 bg-red-500/15'
                      : s.status === 'cancelled' ? 'text-yellow-400 bg-yellow-500/15'
                      : 'text-blue-300 bg-blue-500/15'
                  }`}>{s.status}</span>
                  <span className="text-text-dim">{s.completed_combinations}/{s.total_combinations} combos</span>
                  <span className="text-text-dim">{s.created_at && new Date(s.created_at).toLocaleString()}</span>
                </div>
                <button onClick={(e) => handleDeleteHistorySession(s.session_id, e)}
                  className="p-1.5 text-text-dim hover:text-red-400 rounded-lg bg-white/[0.04] transition-all">
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Progress ─────────────────────────────────────────────────────── */}
      {isBusy && (
        <div className="card-dark p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-text-muted">
              Running optimization on <span className="text-text-base font-medium">{symbol}</span> ({timeframe})…
            </span>
            <span className="font-mono text-text-base">{completedCombinations} / {totalCombinations}</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div className="h-full bg-accent transition-all duration-300"
              style={{ width: `${totalCombinations ? (completedCombinations / totalCombinations) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {/* ── Leaderboard ──────────────────────────────────────────────────── */}
      {results && results.length > 0 && (
        <div className="card-dark flex flex-col flex-1 min-h-0">
          <div className="overflow-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                  {COLUMNS.map(col => (
                    <th key={col.key}
                      onClick={() => col.sortable !== false && handleSort(col.key)}
                      className={`px-3 py-2.5 text-left font-medium text-white whitespace-nowrap ${col.sortable !== false ? 'cursor-pointer select-none hover:text-accent' : ''}`}>
                      <span className="flex items-center gap-1">
                        {col.label}
                        {col.sortable !== false && (
                          sortColumn === col.key
                            ? (sortDirection === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
                            : <ArrowUpDown size={11} className="opacity-30" />
                        )}
                      </span>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-left font-medium text-white whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedResults.map((row) => (
                  <tr key={row.combo_id} className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors">
                    {COLUMNS.map(col => (
                      <td key={col.key} className="px-3 py-2 font-mono text-white whitespace-nowrap">
                        {col.key === 'label'
                          ? row.label
                          : row.error != null
                            ? <span className="text-red-400 font-sans">Failed</span>
                            : (col.fmt ? col.fmt(row[col.key]) : row[col.key])}
                      </td>
                    ))}
                    <td className="px-3 py-2 whitespace-nowrap">
                      <button
                        onClick={() => handleViewFullResult(row)}
                        disabled={viewingComboId === row.combo_id || row.error != null}
                        title={row.error || undefined}
                        className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium border border-white/10 text-text-muted hover:border-accent hover:text-text-base transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Eye size={11} />
                        {viewingComboId === row.combo_id ? 'Loading…' : 'View Full Result'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {viewError && <p className="text-xs text-red-400 p-3">{viewError}</p>}
        </div>
      )}

      {results && results.length === 0 && !isBusy && (
        <div className="p-8 text-center text-text-dim text-sm rounded-xl border border-white/[0.08] bg-white/[0.02]">
          Optimization complete — no combinations produced results.
        </div>
      )}

      {!results && !isBusy && (
        <div className="flex flex-col items-center justify-center min-h-[160px] gap-3 text-center rounded-xl border border-white/[0.08] bg-white/[0.02] p-8">
          <Info size={24} className="text-text-dim opacity-40" />
          <p className="text-sm text-text-muted">
            Configure Range/ATR and Close Filter ranges above, then click <span className="text-text-base font-medium">Run Optimization</span>.
          </p>
        </div>
      )}
    </div>
  );
}
