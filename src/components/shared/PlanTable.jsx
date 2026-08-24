import { useState, Fragment } from 'react';
import { TrendingUp, TrendingDown, BarChart2 } from 'lucide-react';
import BatchTradingPlanModal from '../BatchTradingPlanModal';

/* Shared by Backtest.jsx (Merge/Cumulative Testing's own Plan tab) and
 * ExecutorDashboard.jsx (a live executor's Plan tab) — both now produce the
 * identical grouped {bar_plan, bar_plan_truncated} shape (one row per merged
 * group or standalone action bar), so this renders identically for either
 * source: same columns, same Merged?/Action badges, same modal wiring. */

const fmtPrice = (v) => (v == null ? '—' : Number(v).toFixed(5));
const n = (v) => (v != null ? Number(v).toFixed(2) : '—');

const DirBadge = ({ dir }) => {
  if (dir === 'BUY')  return <span className="flex items-center gap-1 text-xs font-semibold text-green-400"><TrendingUp size={12}/>BUY</span>;
  if (dir === 'SELL') return <span className="flex items-center gap-1 text-xs font-semibold text-red-400"><TrendingDown size={12}/>SELL</span>;
  return <span className="text-xs text-text-dim">—</span>;
};

const PlanTable = ({ barPlan, truncated, symbol, timeframe }) => {
  const [tradingPlan, setTradingPlan] = useState(null);
  const [expandedRow, setExpandedRow] = useState(null);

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
              const isExpanded = expandedRow === idx;
              const hasBarDetails = Array.isArray(row.bar_details) && row.bar_details.length > 0;
              return (
                <Fragment key={idx}>
                <tr
                  onClick={() => row.is_merged && setExpandedRow(isExpanded ? null : idx)}
                  className={`border-b border-white/[0.04] hover:bg-white/[0.04] transition-colors ${
                    row.is_merged ? 'cursor-pointer hover:brightness-110' : ''
                  } ${row.is_merged ? 'bg-indigo-400/[0.03]' : fired ? 'bg-green-400/[0.03]' : ''}`}
                >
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
                        : row.bar_details?.[0]?.merge_decision != null
                          ? <span
                              className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                                row.bar_details[0].merge_decision === 'MERGE'
                                  ? 'bg-emerald-400/10 text-emerald-300' : 'bg-gray-400/10 text-gray-300'
                              }`}
                              title={row.bar_details[0].merge_method === 'atr'
                                ? `ATR(${row.bar_details[0].atr_period})=${n(row.bar_details[0].atr_value)} × ${row.bar_details[0].atr_multiplier} = threshold ${n(row.bar_details[0].atr_threshold)}`
                                : undefined}
                            >
                              {row.bar_details[0].merge_decision}
                            </span>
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
                      onClick={e => {
                        e.stopPropagation();
                        setTradingPlan({
                          ts: row.plan_bar_ts,
                          rowId: idx,
                          barDetail: row.bar_details?.[row.bar_details.length - 1] ?? null,
                          prevRows: barPlan.slice(Math.max(0, idx - 3), idx),
                          currentRow: row,
                        });
                      }}
                      style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.30)', color: '#10b981' }}
                      className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                    >
                      <BarChart2 size={11} /> Plan
                    </button>
                  </td>
                </tr>
                {isExpanded && row.is_merged && hasBarDetails && (
                  <tr style={{ background: 'rgba(99,102,241,0.08)' }}>
                    <td colSpan={10} className="px-4 py-3" style={{ borderBottom: '1px solid rgba(99,102,241,0.15)' }}>
                      <div className="text-xs font-semibold text-indigo-300 mb-2">
                        Bar-by-bar eval ({row.bar_details.length} bar{row.bar_details.length > 1 ? 's' : ''})
                      </div>
                      {(() => {
                        const planPat = row.bar_details[0]?.prev_d_pat;
                        const showMutp = planPat === '3+1' || planPat === '2+1';
                        const showMdtp = planPat === '2+2';
                        const chk = (v) => v == null
                          ? <span className="text-gray-600">—</span>
                          : v
                            ? <span className="text-emerald-400 font-bold">✓</span>
                            : <span className="text-red-400">✗</span>;
                        return (
                        <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="text-left text-gray-500" style={{ borderBottom: '1px solid rgba(99,102,241,0.20)' }}>
                              <th className="pr-3 py-1 font-semibold whitespace-nowrap">Time</th>
                              <th className="pr-3 py-1 font-semibold">Plan</th>
                              <th className="pr-3 py-1 font-semibold">Sit</th>
                              <th className="pr-3 py-1 font-semibold">UTP</th>
                              {showMutp && <th className="pr-3 py-1 font-semibold">MUTP</th>}
                              <th className="pr-3 py-1 font-semibold">DTP</th>
                              {showMdtp && <th className="pr-3 py-1 font-semibold">MDTP</th>}
                              <th className="pr-3 py-1 font-semibold text-gray-500">O</th>
                              <th className="pr-3 py-1 font-semibold text-emerald-500">H</th>
                              <th className="pr-3 py-1 font-semibold text-red-500">L</th>
                              <th className="pr-3 py-1 font-semibold text-gray-400">C</th>
                              <th className="pr-3 py-1 font-semibold whitespace-nowrap">NH/NL Target</th>
                              <th className="pr-3 py-1 font-semibold">NH ✓</th>
                              <th className="pr-3 py-1 font-semibold whitespace-nowrap">Station</th>
                              <th className="pr-3 py-1 font-semibold">Fired?</th>
                              <th className="pr-3 py-1 font-semibold whitespace-nowrap">Branches</th>
                              <th className="pr-3 py-1 font-semibold">Plan</th>
                            </tr>
                          </thead>
                          <tbody>
                            {row.bar_details.map((bd, bi) => {
                              const nhOk  = bd.new_high_cleared ?? bd.new_low_cleared;
                              const barFired = bd.fired;
                              return (
                                <tr key={bi} style={{ borderBottom: '1px solid rgba(99,102,241,0.10)', background: barFired ? 'rgba(59,130,246,0.10)' : 'transparent' }}>
                                  <td className="pr-3 py-1 font-mono whitespace-nowrap text-gray-400">{bd.ts ? String(bd.ts).slice(0, 16).replace('T', ' ') : '—'}</td>
                                  <td className="pr-3 py-1 font-mono font-bold text-violet-400">{bd.prev_d_pat ?? '—'}</td>
                                  <td className="pr-3 py-1 font-mono text-gray-300">{bd.d_pat ?? '—'}</td>
                                  <td className="pr-3 py-1 font-mono text-blue-400">{n(bd.utp)}</td>
                                  {showMutp && <td className="pr-3 py-1 font-mono text-blue-300">{n(bd.mutp)}</td>}
                                  <td className="pr-3 py-1 font-mono text-red-400">{n(bd.dtp)}</td>
                                  {showMdtp && <td className="pr-3 py-1 font-mono text-red-300">{n(bd.mdtp)}</td>}
                                  <td className="pr-3 py-1 font-mono text-gray-500">{n(bd.open)}</td>
                                  <td className="pr-3 py-1 font-mono text-emerald-400 font-medium">{n(bd.high)}</td>
                                  <td className="pr-3 py-1 font-mono text-red-400 font-medium">{n(bd.low)}</td>
                                  <td className="pr-3 py-1 font-mono text-gray-300">{n(bd.close)}</td>
                                  <td className="pr-3 py-1 font-mono text-gray-400">{n(bd.new_high_target ?? bd.new_low_target)}</td>
                                  <td className="pr-3 py-1 text-center">{chk(nhOk)}</td>
                                  <td className="pr-3 py-1 font-mono text-indigo-400">{bd.utp_trigger || bd.dtp_trigger || '—'}</td>
                                  <td className="pr-3 py-1 text-center">
                                    {bd.double_action ? (
                                      <span className="inline-flex items-center gap-1" title={`Double action: C${bd.first_rule_no} → C${bd.second_rule_no}`}>
                                        <span className="px-1.5 py-0.5 rounded text-emerald-300 font-bold" style={{ background: 'rgba(16,185,129,0.18)' }}>C{bd.first_rule_no}</span>
                                        <span className="text-gray-500">&rarr;</span>
                                        <span className="px-1.5 py-0.5 rounded text-blue-300 font-bold" style={{ background: 'rgba(59,130,246,0.18)' }}>C{bd.second_rule_no}</span>
                                      </span>
                                    ) : barFired ? (
                                      <span className="px-1.5 py-0.5 rounded text-blue-300 font-bold" style={{ background: 'rgba(59,130,246,0.18)' }}>C{bd.rule_no}</span>
                                    ) : <span className="text-gray-600">—</span>}
                                  </td>
                                  <td className="pr-3 py-1">
                                    {bd.double_action ? (
                                      <span className="flex flex-col gap-0.5" title={`First: ${bd.first_triggered_path ?? '—'} → Second: ${bd.triggered_path ?? '—'}`}>
                                        <span className="whitespace-nowrap text-emerald-400 font-semibold">1st: {bd.first_triggered_path ?? '—'}</span>
                                        <span className="whitespace-nowrap text-blue-400 font-semibold">2nd: {bd.triggered_path ?? '—'}</span>
                                      </span>
                                    ) : barFired && Array.isArray(bd.branches) && bd.branches.length > 0 ? (
                                      <span className="flex flex-col gap-0.5" title={`Triggered Path: ${bd.triggered_path ?? '—'}`}>
                                        {bd.branches.map((b, brIdx) => (
                                          <span key={brIdx} className={`whitespace-nowrap ${b.passed ? 'text-emerald-400 font-semibold' : 'text-gray-500'}`}>
                                            {b.passed ? '✓' : '✗'} {b.label}
                                          </span>
                                        ))}
                                      </span>
                                    ) : <span className="text-gray-600">—</span>}
                                  </td>
                                  <td className="pr-3 py-1">
                                    <button
                                      onClick={e => {
                                        e.stopPropagation();
                                        setTradingPlan({
                                          ts: bd.plan_bar_ts,
                                          rowId: bi === row.bar_details.length - 1 ? idx : null,
                                          barDetail: bd,
                                          prevRows: barPlan.slice(Math.max(0, idx - 3), idx),
                                          currentRow: {
                                            bar_end_uk: bd.ts, is_merged: false, bars_count: 1,
                                            high: bd.high, low: bd.low, close: bd.close,
                                            d_pat: bd.d_pat, jgd: bd.utp, jwd: bd.dtp,
                                          },
                                        });
                                      }}
                                      style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', color: '#10b981' }}
                                      className="rounded px-1.5 py-0.5 text-[10px] font-medium hover:bg-emerald-500/20 transition-colors"
                                    >
                                      Plan
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        </div>
                        );
                      })()}
                    </td>
                  </tr>
                )}
                </Fragment>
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
