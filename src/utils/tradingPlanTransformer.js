/**
 * Trading Plan Data Transformer
 * Transforms calculated values API response to Trading Plan format
 */


const FIB_LEVELS = [
  '14.60%', '23.60%', '38.20%', '61.80%', '100.00%',
  '138.20%', '161.80%', '261.80%', '423.60%'
];

/**
 * Find where a price falls in the trading plan (RC, FC, or center)
 * @param {number} price - The price to locate
 * @param {Array} rcRows - Rising Channel rows
 * @param {Array} fcRows - Falling Channel rows
 * @returns {{ section: 'rc'|'fc'|'center', column: number, betweenLevels: [string, string] | null }}
 */
const findPricePosition = (price, rcRows, fcRows) => {
  if (price === null || price === undefined) return { section: 'center', column: -1, betweenLevels: null };

  const rcMiddle = rcRows[1].values;  // RC middle row has all 9 Fib values
  const fcMiddle = fcRows[1].values;  // FC middle row has all 9 Fib values

  // Get valid (non-null) values for range checking
  const rcValid = rcMiddle.filter(v => v !== null && v !== undefined);
  const fcValid = fcMiddle.filter(v => v !== null && v !== undefined);

  if (rcValid.length === 0 && fcValid.length === 0) {
    return { section: 'center', column: -1, betweenLevels: null };
  }

  const rcMin = rcValid.length > 0 ? Math.min(...rcValid) : Infinity;
  const rcMax = rcValid.length > 0 ? Math.max(...rcValid) : -Infinity;
  const fcMin = fcValid.length > 0 ? Math.min(...fcValid) : Infinity;
  const fcMax = fcValid.length > 0 ? Math.max(...fcValid) : -Infinity;

  // Check if price is in RC range
  if (price >= rcMin && price <= rcMax) {
    for (let i = 0; i < rcMiddle.length - 1; i++) {
      if (rcMiddle[i] !== null && rcMiddle[i + 1] !== null) {
        const lower = Math.min(rcMiddle[i], rcMiddle[i + 1]);
        const upper = Math.max(rcMiddle[i], rcMiddle[i + 1]);
        if (price >= lower && price <= upper) {
          return { section: 'rc', column: i, betweenLevels: [FIB_LEVELS[i], FIB_LEVELS[i + 1]] };
        }
      }
    }
  }

  // Check if price is in FC range
  if (price >= fcMin && price <= fcMax) {
    for (let i = 0; i < fcMiddle.length - 1; i++) {
      if (fcMiddle[i] !== null && fcMiddle[i + 1] !== null) {
        const lower = Math.min(fcMiddle[i], fcMiddle[i + 1]);
        const upper = Math.max(fcMiddle[i], fcMiddle[i + 1]);
        if (price >= lower && price <= upper) {
          return { section: 'fc', column: i, betweenLevels: [FIB_LEVELS[i], FIB_LEVELS[i + 1]] };
        }
      }
    }
  }

  // Price is in center (between RC and FC, or outside ranges)
  return { section: 'center', column: -1, betweenLevels: null };
};

export const transformApiDataToTradingPlan = (apiRecord) => {
  if (!apiRecord) return null;

  const tick = apiRecord.tick || null;
  const formingBar = apiRecord.forming_bar || null;
  const isForming = apiRecord.is_forming || false;
  const rc = apiRecord.rising_channel || {};
  const fc = apiRecord.falling_channel || {};
  const rcAbove = apiRecord.rising_channel_above || {};
  const rcBelow = apiRecord.rising_channel_below || {};
  const fcAbove = apiRecord.falling_channel_above || {};
  const fcBelow = apiRecord.falling_channel_below || {};

  // RC rows: above (null for 423.60%), middle (all 9), below (null for 423.60%)
  const rcRows = [
    {
      values: [rcAbove['14.60%'], rcAbove['23.60%'], rcAbove['38.20%'], rcAbove['61.80%'], rcAbove['100.00%'], rcAbove['138.20%'], rcAbove['161.80%'], rcAbove['261.80%'], null],
      highlighted: [false, false, false, false, false, false, false, false, false]
    },
    {
      values: [rc['14.60%'], rc['23.60%'], rc['38.20%'], rc['61.80%'], rc['100.00%'], rc['138.20%'], rc['161.80%'], rc['261.80%'], rc['423.60%']],
      highlighted: [false, false, false, false, false, false, false, false, false]
    },
    {
      values: [rcBelow['14.60%'], rcBelow['23.60%'], rcBelow['38.20%'], rcBelow['61.80%'], rcBelow['100.00%'], rcBelow['138.20%'], rcBelow['161.80%'], rcBelow['261.80%'], null],
      highlighted: [false, false, false, false, false, false, false, false, false]
    }
  ];

  // FC rows: above (null for 423.60%), middle (all 9), below (null for 423.60%)
  const fcRows = [
    {
      values: [fcAbove['14.60%'], fcAbove['23.60%'], fcAbove['38.20%'], fcAbove['61.80%'], fcAbove['100.00%'], fcAbove['138.20%'], fcAbove['161.80%'], fcAbove['261.80%'], null],
      highlighted: [false, false, false, false, false, false, false, false, false]
    },
    {
      values: [fc['14.60%'], fc['23.60%'], fc['38.20%'], fc['61.80%'], fc['100.00%'], fc['138.20%'], fc['161.80%'], fc['261.80%'], fc['423.60%']],
      highlighted: [false, false, false, false, false, false, false, false, false]
    },
    {
      values: [fcBelow['14.60%'], fcBelow['23.60%'], fcBelow['38.20%'], fcBelow['61.80%'], fcBelow['100.00%'], fcBelow['138.20%'], fcBelow['161.80%'], fcBelow['261.80%'], null],
      highlighted: [false, false, false, false, false, false, false, false, false]
    }
  ];

  // ── Named marker objects (extracted so stoploss can reference them) ──────────
  const utpObj = (() => {
    const rl = apiRecord.reference_levels || {};
    const price = apiRecord.d_pat === '3+1' ? (rl.col3_r1 ?? null) : (rl.col2_r1 ?? null);
    const position = findPricePosition(price, rcRows, fcRows);
    if (price !== null) {
      console.log(`UTP (${price}) in ${position.section} section, column ${position.column}, between ${position.betweenLevels?.join(' and ') || 'N/A'}`);
    }
    return { price, ...position, label: 'UTP' };
  })();

  const dtpObj = (() => {
    const price = apiRecord.reference_levels?.bdpwdp_r2 ?? null;
    const position = findPricePosition(price, rcRows, fcRows);
    if (price !== null) {
      console.log(`DTP (${price}) in ${position.section} section, column ${position.column}, between ${position.betweenLevels?.join(' and ') || 'N/A'}`);
    }
    return { price, ...position, label: 'DTP' };
  })();

  const mutpObj = (() => {
    const dPat = apiRecord.d_pat;
    if (dPat === '2+1' || dPat === '3+1') {
      const price = apiRecord.reference_levels?.bdpwdp_r1 ?? null;
      const position = findPricePosition(price, rcRows, fcRows);
      return { price, ...position, label: 'MUTP' };
    }
    return null;
  })();

  const mdtpObj = (() => {
    const dPat = apiRecord.d_pat;
    if (dPat === '2+2') {
      const price = apiRecord.reference_levels?.col2_r2 ?? null;
      const position = findPricePosition(price, rcRows, fcRows);
      return { price, ...position, label: 'MDTP' };
    }
    return null;
  })();

  // ── NUTP / NDTP / Stoploss (batch merge testing only — when a rule fired) ──
  const computeNutpPrice = (jgd, jwd, prevJgd, prevJwd, dPat) => {
    const vals4 = [jgd, prevJgd, jwd, prevJwd].filter(v => v != null);
    const vals2 = [jgd, prevJgd].filter(v => v != null);
    if (dPat === '3+1') return prevJgd ?? null;
    if (dPat === '2+1') return vals2.length ? Math.max(...vals2) : null;
    return vals4.length ? Math.max(...vals4) : null;
  };

  const computeNdtpPrice = (jgd, jwd, prevJgd, prevJwd) => {
    const vals = [jgd, prevJgd, jwd, prevJwd].filter(v => v != null);
    return vals.length ? Math.min(...vals) : null;
  };

  const nutpObj = (() => {
    // Prefer the backend's computation (trading_plan_signal.compute_stoploss,
    // config-driven via the NUTP/NDTP zone rules admin screen) over re-deriving
    // from bar-close values here — populated for every fired bar, not just
    // double-action ones; this client-side formula is now only a fallback for
    // any record missing the override (e.g. older cached data, or the
    // live/historical TradingPlan.jsx path, which never sets these fields).
    if (apiRecord.fired === undefined || !apiRecord.fired) return null;
    if (apiRecord.actor_type === 'JGD_JWD') return null;
    if (apiRecord.nutp_price_override != null) {
      const price = apiRecord.nutp_price_override;
      return { price, ...findPricePosition(price, rcRows, fcRows), label: 'NUTP' };
    }
    const price = computeNutpPrice(
      apiRecord.nutp_jgd, apiRecord.nutp_jwd,
      apiRecord.nutp_prev_jgd, apiRecord.nutp_prev_jwd,
      apiRecord.nutp_d_pat
    );
    if (price == null) return null;
    return { price, ...findPricePosition(price, rcRows, fcRows), label: 'NUTP' };
  })();

  const ndtpObj = (() => {
    if (apiRecord.fired === undefined || !apiRecord.fired) return null;
    if (apiRecord.actor_type === 'JGD_JWD') return null;
    if (apiRecord.ndtp_price_override != null) {
      const price = apiRecord.ndtp_price_override;
      return { price, ...findPricePosition(price, rcRows, fcRows), label: 'NDTP' };
    }
    const price = computeNdtpPrice(
      apiRecord.nutp_jgd, apiRecord.nutp_jwd,
      apiRecord.nutp_prev_jgd, apiRecord.nutp_prev_jwd
    );
    if (price == null) return null;
    return { price, ...findPricePosition(price, rcRows, fcRows), label: 'NDTP' };
  })();

  const stoplossObj = (() => {
    // NUTP/NDTP (and therefore SL) don't conceptually apply to JGD/JWD-actor
    // rules — same exclusion nutpObj/ndtpObj enforce above.
    if (apiRecord.fired && apiRecord.actor_type !== 'JGD_JWD' && apiRecord.sl_price_override != null) {
      const price = apiRecord.sl_price_override;
      return { price, ...findPricePosition(price, rcRows, fcRows), label: 'SL' };
    }
    if (!nutpObj && !ndtpObj) return null;
    const action = apiRecord.direction === 'ABOVE' ? 'BUY'
                 : apiRecord.direction === 'BELOW' ? 'SELL'
                 : null;
    if (!action) return null;

    if (action === 'BUY') {
      // NDTP in FC: use floor station (column+1) TVLS
      // NDTP in center: use highest FC station (column 0, 14.60%) TVLS
      const tvls = ndtpObj?.section === 'fc' && ndtpObj.column >= 0
        ? (fcRows[2]?.values[ndtpObj.column + 1] ?? null)
        : ndtpObj?.section === 'center'
          ? (fcRows[2]?.values[0] ?? null)
          : null;
      const newLow = apiRecord.new_low_target ?? null;
      const slPrice = (tvls != null && newLow != null) ? Math.min(tvls, newLow)
                    : (tvls ?? newLow);
      if (slPrice == null) return null;
      return { price: slPrice, ...findPricePosition(slPrice, rcRows, fcRows), label: 'SL' };
    }

    if (action === 'SELL') {
      // NUTP in RC: use ceiling station (column+1) TVHS
      // NUTP in center: use lowest RC station (column 0, 14.60%) TVHS
      const tvhs = nutpObj?.section === 'rc' && nutpObj.column >= 0
        ? (rcRows[0]?.values[nutpObj.column + 1] ?? null)
        : nutpObj?.section === 'center'
          ? (rcRows[0]?.values[0] ?? null)
          : null;
      const newHigh = apiRecord.new_high_target ?? null;
      const slPrice = (tvhs != null && newHigh != null) ? Math.max(tvhs, newHigh)
                    : (tvhs ?? newHigh);
      if (slPrice == null) return null;
      return { price: slPrice, ...findPricePosition(slPrice, rcRows, fcRows), label: 'SL' };
    }

    return null;
  })();

  return {
    symbol: 'XAUUSD',
    timeframe: apiRecord.timeframe || 'H1',
    timestamp: apiRecord.timestamp_broker_formatted || apiRecord.timestamp_broker_formatted || '',
    date: (apiRecord.timestamp_broker_formatted || apiRecord.timestamp_broker_formatted || '').split(' ')[0],

    // Merge state — set by the backend when two consecutive bars were merged
    merged:      apiRecord.merged      || false,
    merged_ohlc: apiRecord.merged_ohlc || null,

    // Calculated values for display
    calculatedValues: {
      atr: apiRecord.atr,
      range: apiRecord.range,
      jgd: apiRecord.jgd,
      jwd: apiRecord.jwd,
      d_pat: apiRecord.d_pat,
      // ATR merge method only (Plain Backtesting) — undefined for every
      // other source, so the diagram's ATR info badge stays hidden elsewhere.
      atrMultiplier: apiRecord.atrMultiplier,
      atrThreshold: apiRecord.atrThreshold,
    },

    // Middle section values
    middleValues: {
      absRange: apiRecord.abs_range,
      buffer: apiRecord.buffer,
      prevClose: apiRecord.close,
    },

    // New High / New Low / Action / D_Pat panel — additive, only populated
    // when transformed from a Merge Testing bar_detail (undefined otherwise)
    actionPanel: {
      newHigh: apiRecord.new_high_target,
      newLow: apiRecord.new_low_target,
      action: apiRecord.fired === undefined ? null
        : !apiRecord.fired ? 'MERGED'
        : apiRecord.actor_type === 'JGD_JWD' ? 'HOLD'
        : apiRecord.direction === 'ABOVE' ? 'BUY'
        : apiRecord.direction === 'BELOW' ? 'SELL'
        : 'HOLD',
      dPat: apiRecord.current_d_pat ?? null,
      // Condition sequencing (batch merge testing only) — achievement rank
      // (1=red/1st, 2=yellow/2nd, 3=green/3rd, null=unmet) for whichever of
      // NEW HIGH/NEW LOW applies (per apiRecord.direction) and for D_PAT;
      // triggerPrice is the price recorded on whichever condition completed
      // the set (see condition_sequence_service.py / double_action_service.py).
      newExtremeRank: apiRecord.new_extreme_rank ?? null,
      dPatRank: apiRecord.d_pat_rank ?? null,
      triggerPrice: apiRecord.trigger_price ?? null,
      // Resolved % behind NEW HIGH/NEW LOW — one symmetric value shared by
      // both sides (present for Merge Testing and Cumulative alike).
      newHighPct: apiRecord.effective_threshold ?? null,
      newLowPct:  apiRecord.effective_threshold ?? null,
    },

    // OG New High / OG New Low — Cumulative-only panel. null/undefined on
    // every Merge Testing record, so TradingPlanDiagram's presence check
    // naturally hides this panel there.
    ogActionPanel: {
      ogNewHigh: apiRecord.og_new_high ?? null,
      ogNewLow:  apiRecord.og_new_low  ?? null,
      ogHighPct: apiRecord.og_high_pct_used ?? null,
      ogLowPct:  apiRecord.og_low_pct_used  ?? null,
    },

    // Double action — an intrabar reversal fired a second, opposite action
    // within the same bar (see double_action_service.py). null when this bar
    // only had a single action (or none).
    doubleAction: apiRecord.double_action ? {
      firstAction:  apiRecord.first_direction === 'ABOVE' ? 'BUY' : apiRecord.first_direction === 'BELOW' ? 'SELL' : null,
      firstTs:      apiRecord.first_action_ts ?? null,
      secondAction: apiRecord.second_direction === 'ABOVE' ? 'BUY' : apiRecord.second_direction === 'BELOW' ? 'SELL' : null,
      secondTs:     apiRecord.second_action_ts ?? null,
    } : null,

    // Whether this is a forming (open) bar or a completed bar
    isForming: apiRecord.is_forming || false,

    // Market data — use real MT5 tick data when available, fallback to bar data
    marketData: {
      symbol: 'XAUUSD',
      high: isForming && formingBar ? formingBar.high : apiRecord.high,
      low: isForming && formingBar ? formingBar.low : apiRecord.low,
      close: apiRecord.is_forming ? null : apiRecord.close,
      last: tick?.last ?? apiRecord.close,
      bid: tick?.bid ?? null,
      ask: tick?.ask ?? null,
      bidHigh: tick?.bid_high ?? null,
      bidLow: tick?.bid_low ?? null,
      askHigh: tick?.ask_high ?? null,
      askLow: tick?.ask_low ?? null,
      open: isForming && formingBar ? formingBar.open : apiRecord.open,
      prevClose: apiRecord.close,
      spread: tick?.spread ?? null,
      change: apiRecord.close && apiRecord.prev_close ? apiRecord.close - apiRecord.prev_close : null,
      d_pat: isForming && formingBar ? (formingBar.d_pat || '-') : (apiRecord.d_pat || null),
    },

    // Rising Channel
    rc: { rows: rcRows },

    // Falling Channel
    fc: { rows: fcRows },

    utp:  utpObj,
    dtp:  dtpObj,
    mutp: mutpObj,
    mdtp: mdtpObj,

    // Batch merge only — null in live/historical mode
    nutp:     nutpObj,
    ndtp:     ndtpObj,
    stoploss: stoplossObj,

    // Reference levels - layout varies by d_pat pattern, values pre-computed by backend
    referenceLevels: (() => {
      const dPat = apiRecord.d_pat;
      const rl = apiRecord.reference_levels || {};
      if (dPat === '3+1') {
        return {
          headers: ['BDP-WDP', 'DP', '3+1'],
          rows: [
            [rl.bdpwdp_r1 ?? null, rl.col2_r1 ?? null, rl.col3_r1 ?? null],
            [rl.bdpwdp_r2 ?? null, null, null],
          ],
        };
      }
      if (dPat === '2+1') {
        return {
          headers: ['BDP-WDP', '2+1'],
          rows: [
            [rl.bdpwdp_r1 ?? null, rl.col2_r1 ?? null],
            [rl.bdpwdp_r2 ?? null, null],
          ],
        };
      }
      // "2+2" (default)
      return {
        headers: ['BDP-WDP', dPat],
        rows: [
          [rl.bdpwdp_r1 ?? null, rl.col2_r1 ?? null],
          [rl.bdpwdp_r2 ?? null, rl.col2_r2 ?? null],
        ],
      };
    })(),

    // Trade logs (populated from API or WebSocket)
    tradeLogs: apiRecord.trade_logs || [],

    // Info section (keep minimal from API)
    info: {
      closingPrice: apiRecord.close,
      changeValue: null,
      changePoints: null,
      changePercent: null,
    }
  };
};
