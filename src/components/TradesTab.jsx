import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown } from 'lucide-react';
import api from '../services/api';

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const fmtPrice = (v) => (v == null ? '—' : Number(v).toFixed(5));
const fmtPts   = (v) => (v == null ? '—' : (v >= 0 ? '+' : '') + Number(v).toFixed(2));
const fmtCur   = (v) => (v == null ? '—' : (v >= 0 ? '+$' : '-$') + Math.abs(Number(v)).toFixed(2));
const fmtLots  = (v) => (v == null ? '—' : Number(v).toFixed(2));

function fmtDate(iso) {
  if (!iso) return '—';
  return iso.slice(0, 16).replace('T', ' ');
}

function fmtDuration(secs) {
  if (secs == null || secs < 0) return '—';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

const DirBadge = ({ dir }) => {
  if (dir === 'BUY')  return <span className="flex items-center gap-1 text-xs font-semibold text-green-400"><TrendingUp size={11}/>BUY</span>;
  if (dir === 'SELL') return <span className="flex items-center gap-1 text-xs font-semibold text-red-400"><TrendingDown size={11}/>SELL</span>;
  return <span className="text-xs text-text-dim">{dir || '—'}</span>;
};

const SourceBadge = ({ source }) =>
  source === 'mt5_history'
    ? <span className="text-[10px] font-medium text-purple-400 bg-purple-400/10 px-1.5 py-0.5 rounded">MT5</span>
    : <span className="text-[10px] font-medium text-accent bg-accent/10 px-1.5 py-0.5 rounded">BOT</span>;

/* ─── Active view — polls MT5's own live positions every 1s ────────────────── */
function ActiveView() {
  const [trades,  setTrades]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [now,     setNow]     = useState(() => Date.now());

  useEffect(() => {
    let mounted = true;
    const load = () => {
      api.getActiveTrades().then(res => {
        if (!mounted) return;
        setTrades(res?.trades || []);
        setNow(Date.now());
        setError('');
        setLoading(false);
      }).catch(err => {
        if (!mounted) return;
        setError(err.message || 'Failed to load active trades.');
        setLoading(false);
      });
    };
    load();
    const id = setInterval(load, 1000);
    return () => { mounted = false; clearInterval(id); };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-text-muted text-sm">
        <span className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        Loading active trades…
      </div>
    );
  }

  const totalPnl = trades.reduce((sum, t) => sum + (t.profit ?? 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-dim bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-2">
        <span>Open: <span className="text-text-base font-medium">{trades.length}</span></span>
        <span>Total P&L: <span className={`font-mono font-semibold ${totalPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtCur(totalPnl)}</span></span>
        <span className="ml-auto text-[11px] text-text-dim/70">Refreshing every 1s — live from MT5</span>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {trades.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-sm text-text-dim">
          No active trades right now.
        </div>
      ) : (
        <div className="overflow-auto rounded-xl border border-white/[0.06]">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-white/[0.08] bg-[#0d1421]">
                {['#','Symbol','TF','Strategy','Dir','Lots','Entry','P&L','SL','TP','Open','Account'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-left font-medium text-text-dim">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trades.map((t, idx) => {
                const pnl      = t.profit ?? 0;
                const pnlColor = pnl > 0 ? 'text-green-400' : pnl < 0 ? 'text-red-400' : 'text-text-dim';
                const rowBg    = pnl > 0 ? 'bg-green-400/[0.03]' : pnl < 0 ? 'bg-red-400/[0.03]' : '';
                const elapsedSecs = t.open_time ? (now - new Date(t.open_time).getTime()) / 1000 : null;
                return (
                  <tr key={t.ticket ?? idx} className={`border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors ${rowBg}`}>
                    <td className="px-3 py-2 font-mono text-text-dim">{idx + 1}</td>
                    <td className="px-3 py-2 font-medium text-text-base">{t.symbol || '—'}</td>
                    <td className="px-3 py-2 text-text-dim">{t.timeframe || '—'}</td>
                    <td className="px-3 py-2 text-text-dim">{t.strategy || 'Manual'}</td>
                    <td className="px-3 py-2"><DirBadge dir={t.direction} /></td>
                    <td className="px-3 py-2 font-mono text-text-muted">{fmtLots(t.volume)}</td>
                    <td className="px-3 py-2 font-mono text-text-base">{fmtPrice(t.entry_price)}</td>
                    <td className={`px-3 py-2 font-mono font-semibold ${pnlColor}`}>{fmtCur(pnl)}</td>
                    <td className="px-3 py-2 font-mono text-text-dim">{t.sl ? fmtPrice(t.sl) : '—'}</td>
                    <td className="px-3 py-2 font-mono text-text-dim">{t.tp ? fmtPrice(t.tp) : '—'}</td>
                    <td className="px-3 py-2 text-text-dim">{fmtDuration(elapsedSecs)}</td>
                    <td className="px-3 py-2 font-mono text-text-dim">{t.account_number ? `#${t.account_number}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ─── History view — reuses the same journal data the standalone Trade
 * Journal tab shows, as a compact read-only second entry point ─────────── */
function HistoryView() {
  const [trades,  setTrades]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  const load = useCallback(() => {
    // No setLoading(true) here — `loading` already starts true via useState,
    // and `load` currently only ever runs once on mount (no refresh trigger
    // yet), so there's no case where it needs to flip back to true.
    api.getTradeJournal({ limit: 500 }).then(res => {
      setTrades(res?.trades || []);
      setError('');
      setLoading(false);
    }).catch(err => {
      setError(err.message || 'Failed to load trade history.');
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-text-muted text-sm">
        <span className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        Loading trade history…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-xs text-red-400">{error}</p>}

      {trades.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-sm text-text-dim">
          No trade history yet. Full filtering/MT5 import is available on the Trade Journal tab.
        </div>
      ) : (
        <div className="overflow-auto rounded-xl border border-white/[0.06]">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-white/[0.08] bg-[#0d1421]">
                {['#','Source','Placed','Closed','Symbol','TF','Dir','Lots','Entry','Exit','P&L pts','P&L $','Reason','Strategy'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-left font-medium text-text-dim">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trades.map((t, idx) => {
                const pnl      = t.pnl_points;
                const isOpen   = t.exit_reason === 'open';
                const pnlColor = isOpen ? 'text-yellow-400' : pnl == null ? 'text-text-dim' : pnl > 0 ? 'text-green-400' : 'text-red-400';
                const curColor = (t.pnl_currency ?? 0) >= 0 ? 'text-green-400' : 'text-red-400';
                return (
                  <tr key={`${t.id ?? t.ticket}-${idx}`} className="border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors">
                    <td className="px-3 py-2 font-mono text-text-dim">{idx + 1}</td>
                    <td className="px-3 py-2"><SourceBadge source={t.source} /></td>
                    <td className="px-3 py-2 font-mono text-text-muted">{fmtDate(t.entry_time)}</td>
                    <td className="px-3 py-2 font-mono text-text-muted">{fmtDate(t.exit_time)}</td>
                    <td className="px-3 py-2 font-medium text-text-base">{t.symbol || '—'}</td>
                    <td className="px-3 py-2 text-text-dim">{t.timeframe || '—'}</td>
                    <td className="px-3 py-2"><DirBadge dir={t.direction} /></td>
                    <td className="px-3 py-2 font-mono text-text-muted">{fmtLots(t.lot_size)}</td>
                    <td className="px-3 py-2 font-mono text-text-base">{fmtPrice(t.entry_price)}</td>
                    <td className="px-3 py-2 font-mono text-text-muted">{fmtPrice(t.exit_price)}</td>
                    <td className={`px-3 py-2 font-mono font-semibold ${pnlColor}`}>{fmtPts(pnl)}</td>
                    <td className={`px-3 py-2 font-mono font-semibold ${curColor}`}>{t.pnl_currency != null ? fmtCur(t.pnl_currency) : '—'}</td>
                    <td className="px-3 py-2">
                      {t.exit_reason === 'SL' ? <span className="text-red-400">SL hit</span>
                        : t.exit_reason === 'opposite_signal' ? <span className="text-blue-400">Opposite</span>
                        : isOpen ? <span className="text-yellow-400">Open</span>
                        : <span className="text-text-dim">{t.exit_reason || '—'}</span>}
                    </td>
                    <td className="px-3 py-2 text-text-dim">{t.strategy || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-text-dim">
        Showing the {trades.length} most recent trade{trades.length !== 1 ? 's' : ''}. For filters and MT5 history import, use the Trade Journal tab.
      </p>
    </div>
  );
}

/* ─── Main ───────────────────────────────────────────────────────────────── */
export default function TradesTab() {
  const [view, setView] = useState('active');

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="p-6 flex flex-col gap-4 h-full overflow-auto"
    >
      <div className="flex gap-1">
        {[['active', 'Active'], ['history', 'History']].map(([k, label]) => (
          <button key={k} onClick={() => setView(k)}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors ${
              view === k ? 'bg-white/[0.08] text-text-base border border-white/[0.10]' : 'text-text-dim hover:text-text-muted'
            }`}>{label}
          </button>
        ))}
      </div>

      {view === 'active' ? <ActiveView /> : <HistoryView />}
    </motion.div>
  );
}
