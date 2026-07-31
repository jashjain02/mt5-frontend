import { useState } from 'react';
import { TrendingUp, TrendingDown, BarChart2 } from 'lucide-react';
import BatchTradingPlanModal from '../BatchTradingPlanModal';

/* Shared by Backtest.jsx (Merge/Cumulative Testing's own Plan tab) and
 * ExecutorDashboard.jsx (a live executor's Plan tab) — both now produce the
 * identical grouped {bar_plan, bar_plan_truncated} shape (one row per merged
 * group or standalone action bar), so this renders identically for either
 * source: same columns, same Merged?/Action badges, same modal wiring. */

const fmtPrice = (v) => (v == null ? '—' : Number(v).toFixed(5));

const DirBadge = ({ dir }) => {
  if (dir === 'BUY')  return <span className="flex items-center gap-1 text-xs font-semibold text-green-400"><TrendingUp size={12}/>BUY</span>;
  if (dir === 'SELL') return <span className="flex items-center gap-1 text-xs font-semibold text-red-400"><TrendingDown size={12}/>SELL</span>;
  return <span className="text-xs text-text-dim">—</span>;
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

export default PlanTable;
