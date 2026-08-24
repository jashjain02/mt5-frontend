import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import api from '../services/api';
import { TradingPlanDiagram } from './TradingPlan';
import { transformApiDataToTradingPlan } from '../utils/tradingPlanTransformer';

// Builds the nested apiRecord shape transformApiDataToTradingPlan expects,
// directly from a bar_detail entry (row.bar_details[0]) — which already
// carries the correct, chain-anchor-recomputed plan-bar values. Avoids the
// separate getCalculatedValues fetch, which returns the plan bar's own stale
// individually-stored row whenever that bar was itself part of a merge chain.
function buildApiRecordFromBarDetail(bd, timeframe) {
  if (!bd) return null;

  // Condition sequencing — which rule's breakdown to reflect on the Trading
  // Plan diagram: the one that actually fired on this bar (see
  // condition_sequence_service.py / double_action_service.py). A double-action
  // bar uses the reversal's 2-condition second_condition_sequence instead
  // (no d_pat tracking there); a bar that never fired has neither.
  const seqEntry = !bd.double_action && bd.condition_sequence
    ? Object.values(bd.condition_sequence).find(r => r.rule_order === bd.rule_no) ?? null
    : null;
  const newExtremeRank = bd.double_action
    ? bd.second_condition_sequence?.new_extreme?.rank ?? null
    : seqEntry?.conditions?.new_extreme?.rank ?? null;
  const dPatRank = bd.double_action ? null : (seqEntry?.conditions?.d_pat?.rank ?? null);
  const triggerPrice = bd.double_action
    ? bd.second_condition_sequence?.trigger_price ?? null
    : seqEntry?.trigger_price ?? null;

  return {
    timeframe: timeframe || 'H1',
    timestamp_broker_formatted: bd.plan_bar_ts,
    high: bd.high ?? null, low: bd.low ?? null,
    close: bd.prev_close,
    open: null,
    atr: bd.atr_value ?? null, range: null,
    atrMultiplier: bd.atr_multiplier ?? null,
    atrThreshold: bd.atr_threshold ?? null,
    jgd: bd.prev_jgd,
    jwd: bd.prev_jwd,
    d_pat: bd.prev_d_pat,
    abs_range: bd.prev_abs_range,
    buffer: bd.prev_buffer,
    rising_channel: {
      '14.60%': bd.prev_rc_14_60, '23.60%': bd.prev_rc_23_60, '38.20%': bd.prev_rc_38_20,
      '61.80%': bd.prev_rc_61_80, '100.00%': bd.prev_rc_100_00, '138.20%': bd.prev_rc_138_20,
      '161.80%': bd.prev_rc_161_80, '261.80%': bd.prev_rc_261_80, '423.60%': bd.prev_rc_423_60,
    },
    falling_channel: {
      '14.60%': bd.prev_fc_14_60, '23.60%': bd.prev_fc_23_60, '38.20%': bd.prev_fc_38_20,
      '61.80%': bd.prev_fc_61_80, '100.00%': bd.prev_fc_100_00, '138.20%': bd.prev_fc_138_20,
      '161.80%': bd.prev_fc_161_80, '261.80%': bd.prev_fc_261_80, '423.60%': bd.prev_fc_423_60,
    },
    rising_channel_above: {
      '14.60%': bd.prev_rc_above_14_60, '23.60%': bd.prev_rc_above_23_60, '38.20%': bd.prev_rc_above_38_20,
      '61.80%': bd.prev_rc_above_61_80, '100.00%': bd.prev_rc_above_100_00, '138.20%': bd.prev_rc_above_138_20,
      '161.80%': bd.prev_rc_above_161_80, '261.80%': bd.prev_rc_above_261_80,
    },
    rising_channel_below: {
      '14.60%': bd.prev_rc_below_14_60, '23.60%': bd.prev_rc_below_23_60, '38.20%': bd.prev_rc_below_38_20,
      '61.80%': bd.prev_rc_below_61_80, '100.00%': bd.prev_rc_below_100_00, '138.20%': bd.prev_rc_below_138_20,
      '161.80%': bd.prev_rc_below_161_80, '261.80%': bd.prev_rc_below_261_80,
    },
    falling_channel_above: {
      '14.60%': bd.prev_fc_above_14_60, '23.60%': bd.prev_fc_above_23_60, '38.20%': bd.prev_fc_above_38_20,
      '61.80%': bd.prev_fc_above_61_80, '100.00%': bd.prev_fc_above_100_00, '138.20%': bd.prev_fc_above_138_20,
      '161.80%': bd.prev_fc_above_161_80, '261.80%': bd.prev_fc_above_261_80,
    },
    falling_channel_below: {
      '14.60%': bd.prev_fc_below_14_60, '23.60%': bd.prev_fc_below_23_60, '38.20%': bd.prev_fc_below_38_20,
      '61.80%': bd.prev_fc_below_61_80, '100.00%': bd.prev_fc_below_100_00, '138.20%': bd.prev_fc_below_138_20,
      '161.80%': bd.prev_fc_below_161_80, '261.80%': bd.prev_fc_below_261_80,
    },
    reference_levels: {
      bdpwdp_r1: bd.prev_ref_bdpwdp_r1,
      bdpwdp_r2: bd.prev_ref_bdpwdp_r2,
      col2_r1:   bd.prev_ref_col2_r1,
      col2_r2:   bd.prev_ref_col2_r2,
      col3_r1:   bd.prev_ref_col3_r1,
    },
    // New High / New Low / Action / D_Pat panel — sourced from this bar's own evaluation result
    new_high_target: bd.new_high_target,
    new_low_target:  bd.new_low_target,
    // Resolved % behind NEW HIGH/NEW LOW (shared by both sides) — present
    // for every bar_detail, Merge Testing included (see merge_chain_step.py).
    effective_threshold: bd.effective_threshold ?? null,
    // OG New High / OG New Low (+ the % actually used) — Cumulative-only
    // fields (see cumulative_merge_service.py's _process_cumulative_bar).
    // undefined on every Merge Testing bar_detail, so this is a harmless
    // no-op there.
    og_new_high: bd.og_new_high ?? null,
    og_new_low:  bd.og_new_low ?? null,
    og_high_pct_used: bd.og_high_pct_used ?? null,
    og_low_pct_used:  bd.og_low_pct_used ?? null,
    fired:           bd.fired,
    // direction/rule_order stay the row's primary (FINAL) action — the second
    // action when double_action fired, same as everywhere else in the UI —
    // the timeline below (first_direction/second_direction) shows both.
    direction:       bd.direction,
    rule_order:      bd.rule_no ?? null,
    actor_type:      bd.actor_type ?? null,
    current_d_pat:   bd.d_pat,
    // NUTP / NDTP inputs — fired bar's JGD/JWD as current, plan bar's as prev
    nutp_jgd:      bd.utp,
    nutp_jwd:      bd.dtp,
    nutp_prev_jgd: bd.prev_jgd,
    nutp_prev_jwd: bd.prev_jwd,
    nutp_d_pat:    bd.d_pat,
    // Double action — backend-computed at the M1 first-fire instant (more precise
    // than the bar-close-only client-side NUTP/NDTP/SL derivation below); see
    // tradingPlanTransformer.js, which prefers these when present.
    double_action:        bd.double_action ?? false,
    nutp_price_override:  bd.nutp_price ?? null,
    ndtp_price_override:  bd.ndtp_price ?? null,
    sl_price_override:    bd.sl_price ?? null,
    first_direction:      bd.first_direction ?? null,
    first_action_ts:      bd.first_action_ts ?? null,
    second_action_ts:     bd.second_action_ts ?? null,
    second_direction:     bd.double_action ? bd.direction : null,
    // Condition sequencing — achievement rank (1/2/3, red/yellow/green) for
    // the NEW HIGH/NEW LOW and D_PAT cells, plus the TRIGGER price (the price
    // recorded on whichever condition completed the set).
    new_extreme_rank: newExtremeRank,
    d_pat_rank:       dPatRank,
    trigger_price:    triggerPrice,
  };
}

const fmtTs = (ts) => {
  if (!ts) return '—';
  // Display as-is from server — timestamps are in broker (MT5/EET) time.
  // Avoid new Date() which would convert to local/UTC and shift the time.
  return String(ts).replace('T', ' ').slice(0, 19);
};

const fmtNum = (v, decimals = 2) => {
  if (v == null) return '—';
  return Number(v).toFixed(decimals);
};

export default function BatchTradingPlanModal({
  ts, symbol, timeframe, barDetail, prevRows, currentRow, sessionId, rowId, onClose,
  // Optional override so sibling batch-testing screens (e.g. Cumulative) can
  // point this same modal/diagram at their own session's intrabar-events
  // endpoint instead of Merge Testing's. Defaults to Merge Testing's own
  // fetcher, so existing callers are unaffected.
  fetchIntrabarEvents = (sid, rid) => api.getIntrabarEvents(sid, rid),
}) {
  const [planData, setPlanData] = useState(null);
  const [loading, setLoading]  = useState(false);
  const [error, setError]      = useState(null);
  const [intrabarEvents, setIntrabarEvents] = useState(null);

  // Intrabar (M1) sequencing — which of NEW HIGH/NEW LOW cleared first within
  // this bar, and the full d_pat flip history. Computed lazily on the backend
  // and cached there, so reopening the same row's plan doesn't recompute it.
  useEffect(() => {
    setIntrabarEvents(null);
    if (!sessionId || !rowId) return;
    let cancelled = false;
    fetchIntrabarEvents(sessionId, rowId)
      .then(res => { if (!cancelled && res?.success) setIntrabarEvents(res); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [sessionId, rowId]);

  useEffect(() => {
    if (!ts) return;
    setError(null);
    setPlanData(null);

    // Preferred path: build straight from the backend's already-correct,
    // chain-anchor-recomputed bar_detail snapshot — no fetch needed, and no
    // risk of showing the plan bar's stale individually-stored row when it
    // was itself part of a merge chain.
    if (barDetail) {
      setLoading(false);
      setPlanData(transformApiDataToTradingPlan(buildApiRecordFromBarDetail(barDetail, timeframe)));
      return;
    }

    // Fallback only — shouldn't normally trigger, since every row carries
    // bar_details. Falls back to the plan bar's own raw stored row.
    setLoading(true);
    const tsNorm = String(ts).replace('T', ' ').slice(0, 19);
    api.getCalculatedValues(symbol, timeframe, { startDate: tsNorm, endDate: tsNorm, limit: 1 })
      .then(res => {
        const record = res?.data?.[0];
        if (!record) { setError('No data found for this bar.'); return; }
        setPlanData(transformApiDataToTradingPlan(record));
      })
      .catch(e => setError(e.message || 'Failed to load trading plan.'))
      .finally(() => setLoading(false));
  }, [ts, symbol, timeframe, barDetail]);

  return (
    <AnimatePresence>
      {ts && (
        <div className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 9999 }}>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="relative flex flex-col"
            style={{
              width: '92vw', height: '90vh',
              background: 'rgba(13,17,23,0.98)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '16px', overflow: 'hidden',
            }}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.06] shrink-0">
              <span className="text-sm font-semibold text-text-base">
                Trading Plan —{' '}
                <span className="font-mono text-text-muted">
                  {String(ts).replace('T', ' ').slice(0, 19)}
                  {currentRow?.is_merged ? ' (merged)' : ''}
                </span>
              </span>
              <button
                onClick={onClose}
                className="text-text-muted hover:text-text-base transition-colors p-1 rounded-lg hover:bg-white/[0.06]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto p-4 flex-1">
              {(prevRows?.length > 0 || currentRow) && (
                <div className="mb-4 rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.03)' }}>
                  <div className="px-3 py-2 text-xs font-semibold text-gray-400" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    {prevRows?.length > 0
                      ? `Preceding ${prevRows.length} row${prevRows.length > 1 ? 's' : ''}${currentRow ? ' + current' : ''}`
                      : 'Current bar'}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500 whitespace-nowrap">Bar (MT5)</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">Bars</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">High</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">Low</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">Close</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">Pat</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">JGD</th>
                          <th className="px-3 py-2 text-left font-semibold text-gray-500">JWD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(prevRows || []).map((r, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: r.is_merged ? 'rgba(251,191,36,0.06)' : 'transparent' }}>
                            <td className="px-3 py-2 font-mono text-gray-300 whitespace-nowrap">{fmtTs(r.bar_end_uk)}</td>
                            <td className="px-3 py-2 text-center">
                              {r.is_merged
                                ? <span className="px-1.5 py-0.5 rounded font-bold text-amber-300" style={{ background: 'rgba(245,158,11,0.18)' }}>{r.bars_count}</span>
                                : <span className="text-gray-500">1</span>}
                            </td>
                            <td className="px-3 py-2 font-mono text-emerald-400">{fmtNum(r.high)}</td>
                            <td className="px-3 py-2 font-mono text-red-400">{fmtNum(r.low)}</td>
                            <td className="px-3 py-2 font-mono text-gray-200">{fmtNum(r.close)}</td>
                            <td className="px-3 py-2">
                              <span className="px-1.5 py-0.5 rounded font-mono text-gray-300" style={{ background: 'rgba(255,255,255,0.08)' }}>{r.d_pat ?? '—'}</span>
                            </td>
                            <td className="px-3 py-2 font-mono text-gray-300">{fmtNum(r.jgd)}</td>
                            <td className="px-3 py-2 font-mono text-gray-300">{fmtNum(r.jwd)}</td>
                          </tr>
                        ))}
                        {currentRow && (
                          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: 'rgba(99,102,241,0.10)' }}>
                            <td className="px-3 py-2 font-mono text-indigo-300 whitespace-nowrap">
                              {fmtTs(currentRow.bar_end_uk)}
                              <span className="ml-1.5 text-[10px] font-semibold text-indigo-400 uppercase tracking-wide">current</span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              {currentRow.is_merged
                                ? <span className="px-1.5 py-0.5 rounded font-bold text-amber-300" style={{ background: 'rgba(245,158,11,0.18)' }}>{currentRow.bars_count}</span>
                                : <span className="text-gray-500">1</span>}
                            </td>
                            {/* Current row shows the raw single-bar OHLC (from bar_details), not
                                the merged group's accumulated OHLC, so it can be compared against it. */}
                            <td className="px-3 py-2 font-mono text-emerald-400">{fmtNum(barDetail?.high ?? currentRow.high)}</td>
                            <td className="px-3 py-2 font-mono text-red-400">{fmtNum(barDetail?.low ?? currentRow.low)}</td>
                            <td className="px-3 py-2 font-mono text-gray-200">{fmtNum(barDetail?.close ?? currentRow.close)}</td>
                            <td className="px-3 py-2">
                              <span className="px-1.5 py-0.5 rounded font-mono text-gray-300" style={{ background: 'rgba(255,255,255,0.08)' }}>{currentRow.d_pat ?? '—'}</span>
                            </td>
                            <td className="px-3 py-2 font-mono text-gray-300">{fmtNum(currentRow.jgd)}</td>
                            <td className="px-3 py-2 font-mono text-gray-300">{fmtNum(currentRow.jwd)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {loading  && <p className="text-gray-400 text-sm text-center py-10">Loading…</p>}
              {error    && <p className="text-red-400 text-sm text-center py-10">{error}</p>}
              {planData && <TradingPlanDiagram data={planData} intrabarEvents={intrabarEvents} />}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
