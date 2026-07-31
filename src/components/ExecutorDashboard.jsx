import { useState, useEffect, useCallback } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import api from '../services/api';
import PlanTable from './shared/PlanTable';

/* ── Helpers ──────────────────────────────────────────────────────────────── */
const fmtPrice = (v) => (v == null ? '—' : Number(v).toFixed(5));
const fmtPts   = (v) => (v == null ? '—' : (v >= 0 ? '+' : '') + Number(v).toFixed(2));
const fmtNum   = (v, dp = 2) => (v == null ? '—' : Number(v).toFixed(dp));
const fmtCurr  = (v) => (v == null ? '—' : `${v >= 0 ? '+' : '-'}$${Math.abs(Number(v)).toFixed(2)}`);

const fmtDuration = (secs) => {
  if (secs == null) return '—';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${secs}s`;
};

const DirBadge = ({ dir }) => {
  if (dir === 'BUY')  return <span className="flex items-center gap-1 text-xs font-semibold text-green-400"><TrendingUp size={11}/>BUY</span>;
  if (dir === 'SELL') return <span className="flex items-center gap-1 text-xs font-semibold text-red-400"><TrendingDown size={11}/>SELL</span>;
  return <span className="text-xs text-text-dim">—</span>;
};

const StatTile = ({ label, value, color }) => (
  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 flex flex-col gap-0.5">
    <span className="text-[11px] text-text-dim uppercase tracking-wider">{label}</span>
    <span className={`text-sm font-mono font-semibold ${color || 'text-text-base'}`}>{value}</span>
  </div>
);

const relevantToExecutor = (msg, executorId) => msg && msg.executor_id === executorId;

/* ── Overview ─────────────────────────────────────────────────────────────── */
function OverviewPanel({ executorId, wsMessage }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!executorId) return;
    api.getExecutorOverview(executorId).then(res => { setData(res); setLoading(false); }).catch(() => setLoading(false));
  }, [executorId]);

  // No manual setLoading(true) here — `loading` starts true via useState and
  // ExecutorDashboard remounts each panel with key={executorId} on executor
  // switch, so a fresh mount already starts loading=true without needing to
  // call setState synchronously inside this effect.
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!relevantToExecutor(wsMessage, executorId)) return;
    if (['trade_opened', 'trade_closed', 'plan_recorded', 'executor_update'].includes(wsMessage.type)) load();
  }, [wsMessage, executorId, load]);

  if (loading) return <p className="text-sm text-text-dim text-center py-8">Loading…</p>;
  if (!data) return <p className="text-sm text-text-dim text-center py-8">No data.</p>;

  const { executor: ex, trade_summary: s, plan_stats: p, running_duration_seconds } = data;
  const netPtsColor = (s?.net_pnl_points ?? 0) >= 0 ? 'text-green-400' : 'text-red-400';
  const winRateColor = (s?.win_rate ?? 0) >= 50 ? 'text-green-400' : 'text-red-400';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-dim bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-2">
        <span>Status: <span className={ex?.status === 'running' ? 'text-green-400 font-medium' : ex?.status === 'error' ? 'text-red-400 font-medium' : 'text-text-base font-medium'}>{ex?.status}</span></span>
        <span>Running: <span className="text-text-base font-medium">{fmtDuration(running_duration_seconds)}</span></span>
        {ex?.open_trade && (
          <span className="flex items-center gap-1.5">Open: <DirBadge dir={ex.open_trade.direction} /> @ {fmtPrice(ex.open_trade.entry_price)}</span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatTile label="Total Trades" value={s?.total_trades ?? '—'} />
        <StatTile label="Win Rate" value={s?.win_rate != null ? `${s.win_rate}%` : '—'} color={winRateColor} />
        <StatTile label="Net P&L (pts)" value={fmtPts(s?.net_pnl_points)} color={netPtsColor} />
        <StatTile label="Net P&L ($)" value={s?.net_pnl_currency != null ? fmtCurr(s.net_pnl_currency) : '—'} color={netPtsColor} />
        <StatTile label="Open Trades" value={s?.open_trades ?? '—'} />
        <StatTile label="Profit Factor" value={s?.profit_factor != null ? fmtNum(s.profit_factor, 2) : '∞'} />
        <StatTile label="Total Bars" value={p?.total_bars ?? '—'} />
        <StatTile label="Action Bars" value={p?.action_bars ?? '—'} color="text-blue-400" />
        <StatTile label="Merged Bars" value={p?.merged_bars ?? '—'} color="text-indigo-400" />
        <StatTile label="Last Bar" value={p?.last_bar_ts ? p.last_bar_ts.slice(0, 16) : '—'} />
      </div>
    </div>
  );
}

/* ── Trades ───────────────────────────────────────────────────────────────── */
function TradesPanel({ executorId, wsMessage }) {
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!executorId) return;
    api.getExecutorTrades(executorId).then(res => { setTrades(res?.trades || []); setLoading(false); }).catch(() => setLoading(false));
  }, [executorId]);

  // No manual setLoading(true) here — `loading` starts true via useState and
  // ExecutorDashboard remounts each panel with key={executorId} on executor
  // switch, so a fresh mount already starts loading=true without needing to
  // call setState synchronously inside this effect.
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!relevantToExecutor(wsMessage, executorId)) return;
    if (wsMessage.type === 'trade_opened' || wsMessage.type === 'trade_closed') load();
  }, [wsMessage, executorId, load]);

  if (loading) return <p className="text-sm text-text-dim text-center py-8">Loading…</p>;
  if (trades.length === 0) return <p className="text-sm text-text-dim text-center py-8">No trades yet for this executor.</p>;

  const closed  = trades.filter(t => t.pnl_points != null);
  const wins    = closed.filter(t => t.pnl_points > 0);
  const netPts  = closed.reduce((sum, t) => sum + t.pnl_points, 0);
  const netCur  = closed.reduce((sum, t) => sum + (t.pnl_currency ?? 0), 0);
  const winRate = closed.length ? (wins.length / closed.length * 100).toFixed(1) : '—';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-dim bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-2">
        <span>Trades: <span className="text-text-base font-medium">{trades.length}</span></span>
        <span>W: <span className="text-green-400">{wins.length}</span> / L: <span className="text-red-400">{closed.length - wins.length}</span></span>
        <span>Win Rate: <span className={wins.length / (closed.length || 1) >= 0.5 ? 'text-green-400' : 'text-red-400'}>{winRate}%</span></span>
        <span>Net P&L: <span className={`font-mono font-semibold ${netPts >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPts(netPts)} pts</span></span>
        {netCur !== 0 && <span className={`font-mono ${netCur >= 0 ? 'text-green-400' : 'text-red-400'}`}>{netCur >= 0 ? '+' : ''}${netCur.toFixed(2)}</span>}
      </div>

      <div className="overflow-auto rounded-xl border border-white/[0.06]">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.03]">
              {['#','Entry Time','Exit Time','Dir','Lots','Entry','Exit','SL','Duration','P&L pts','P&L $','Comm','Reason'].map(h => (
                <th key={h} className="px-3 py-2.5 text-left font-medium text-text-dim">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...trades].reverse().map((t, idx) => {
              const pnl      = t.pnl_points;
              const isOpen   = t.exit_reason === 'open';
              const rowBg    = isOpen ? 'bg-yellow-400/[0.04]' : pnl > 0 ? 'bg-green-400/[0.04]' : 'bg-red-400/[0.04]';
              const pnlColor = isOpen ? 'text-yellow-400' : pnl > 0 ? 'text-green-400' : 'text-red-400';
              const curColor = (t.pnl_currency ?? 0) >= 0 ? 'text-green-400' : 'text-red-400';
              return (
                <tr key={t.id} className={`border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors ${rowBg}`}>
                  <td className="px-3 py-2 font-mono text-text-dim">{idx + 1}</td>
                  <td className="px-3 py-2 font-mono text-text-muted">{t.entry_time?.slice(0, 16) ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-text-muted">{t.exit_time?.slice(0, 16) ?? '—'}</td>
                  <td className="px-3 py-2"><DirBadge dir={t.direction} /></td>
                  <td className="px-3 py-2 font-mono text-text-muted">{t.lot_size ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-text-base">{fmtPrice(t.entry_price)}</td>
                  <td className="px-3 py-2 font-mono text-text-muted">{fmtPrice(t.exit_price)}</td>
                  <td className="px-3 py-2 font-mono text-text-dim">{fmtPrice(t.sl)}</td>
                  <td className="px-3 py-2 text-text-dim">{fmtDuration(t.duration_seconds)}</td>
                  <td className={`px-3 py-2 font-mono font-semibold ${pnlColor}`}>{fmtPts(pnl)}</td>
                  <td className={`px-3 py-2 font-mono ${curColor}`}>{t.pnl_currency != null ? `${t.pnl_currency>=0?'+':''}$${Math.abs(t.pnl_currency).toFixed(2)}` : '—'}</td>
                  <td className="px-3 py-2 font-mono text-red-400/70">{t.commission != null ? `$${Math.abs(t.commission).toFixed(4)}` : '—'}</td>
                  <td className="px-3 py-2">
                    {t.exit_reason === 'SL' ? <span className="text-red-400">SL hit</span>
                      : t.exit_reason === 'opposite_signal' ? <span className="text-blue-400">Opposite</span>
                      : t.exit_reason === 'open' ? <span className="text-yellow-400">Open</span>
                      : <span className="text-text-dim">{t.exit_reason}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Deals ────────────────────────────────────────────────────────────────── */
function DealsPanel({ executorId, wsMessage }) {
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!executorId) return;
    api.getExecutorDeals(executorId).then(res => { setDeals(res?.deals || []); setLoading(false); }).catch(() => setLoading(false));
  }, [executorId]);

  // No manual setLoading(true) here — `loading` starts true via useState and
  // ExecutorDashboard remounts each panel with key={executorId} on executor
  // switch, so a fresh mount already starts loading=true without needing to
  // call setState synchronously inside this effect.
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!relevantToExecutor(wsMessage, executorId)) return;
    if (wsMessage.type === 'trade_opened' || wsMessage.type === 'trade_closed') load();
  }, [wsMessage, executorId, load]);

  if (loading) return <p className="text-sm text-text-dim text-center py-8">Loading…</p>;
  if (deals.length === 0) return <p className="text-sm text-text-dim text-center py-8">No deals recorded.</p>;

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
                <td className="px-3 py-2 font-mono text-white">{d.commission ? fmtNum(d.commission, 4) : '0'}</td>
                <td className="px-3 py-2 font-mono text-white">{d.swap ? fmtNum(d.swap, 4) : '0'}</td>
                <td className={`px-3 py-2 font-mono ${profitColor}`}>{d.type === 'IN' ? '—' : fmtCurr(d.profit)}</td>
                <td className="px-3 py-2 font-mono text-text-dim">—</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Plan ─────────────────────────────────────────────────────────────────── */
function PlanPanel({ executorId, symbol, timeframe, wsMessage }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!executorId) return;
    api.getExecutorPlans(executorId).then(res => { setData(res); setLoading(false); }).catch(() => setLoading(false));
  }, [executorId]);

  // No manual setLoading(true) here — `loading` starts true via useState and
  // ExecutorDashboard remounts each panel with key={executorId} on executor
  // switch, so a fresh mount already starts loading=true without needing to
  // call setState synchronously inside this effect.
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!relevantToExecutor(wsMessage, executorId)) return;
    if (wsMessage.type === 'plan_recorded') load();
  }, [wsMessage, executorId, load]);

  // Safety-net poll — independent of WS delivery, since bars now get
  // detected within ~1s server-side; this just keeps the tab fresh even if
  // a WS message was missed.
  useEffect(() => {
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  if (loading) return <p className="text-sm text-text-dim text-center py-8">Loading…</p>;

  return <PlanTable barPlan={data?.bar_plan} truncated={data?.bar_plan_truncated} symbol={symbol} timeframe={timeframe} />;
}

/* ── Main ─────────────────────────────────────────────────────────────────── */
const TABS = [['overview', 'Overview'], ['trades', 'Trades'], ['deals', 'Deals'], ['plan', 'Plan']];

export default function ExecutorDashboard({ executorId, symbol, timeframe, wsMessage }) {
  const [tab, setTab] = useState('overview');

  if (!executorId) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center text-sm text-text-dim">
        Select an executor to view its dashboard.
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-text-dim uppercase tracking-wider">
          {symbol} {timeframe} — Dashboard
        </h3>
        <div className="flex gap-1">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                tab === k ? 'bg-white/[0.08] text-text-base border border-white/[0.10]' : 'text-text-dim hover:text-text-muted'
              }`}>{label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && <OverviewPanel key={executorId} executorId={executorId} wsMessage={wsMessage} />}
      {tab === 'trades'   && <TradesPanel   key={executorId} executorId={executorId} wsMessage={wsMessage} />}
      {tab === 'deals'    && <DealsPanel    key={executorId} executorId={executorId} wsMessage={wsMessage} />}
      {tab === 'plan'     && <PlanPanel     key={executorId} executorId={executorId} symbol={symbol} timeframe={timeframe} wsMessage={wsMessage} />}
    </div>
  );
}
