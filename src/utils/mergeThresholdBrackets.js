// Shared constants for the merge-rule buffer threshold / close-filter /
// level-override pickers used by Backtest.jsx, MergeRules.jsx, and (originally)
// MergeTesting.jsx.

// Dynamic (range-based) buffer: each row of DEFAULT_DYNAMIC_BRACKETS covers an
// abs_range band (price points, half-open [min, max)); the user assigns one of
// these Fibonacci pcts to each band. The last row is open-ended (max: null).
export const DYNAMIC_BUFFER_PCTS = [14.6, 23.6, 38.2, 61.8, 100, 138.2, 161.8, 261.8, 423.6];

export const DEFAULT_DYNAMIC_BRACKETS = [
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

export const bracketLabel = (b) => (b.max == null ? `> ${b.min}` : `${b.min} – ${b.max}`);

export const RC_CLOSE_LEVELS = [
  { value: 'RC_14_60',  label: 'Close > RC 14.6%' },
  { value: 'RC_23_60',  label: 'Close > RC 23.6%' },
  { value: 'RC_38_20',  label: 'Close > RC 38.2%' },
  { value: 'RC_61_80',  label: 'Close > RC 61.8%' },
  { value: 'RC_100_00', label: 'Close > RC 100%'  },
  { value: 'RC_138_20', label: 'Close > RC 138.2%'},
  { value: 'RC_161_80', label: 'Close > RC 161.8%'},
  { value: 'RC_261_80', label: 'Close > RC 261.8%'},
];

export const FC_CLOSE_LEVELS = [
  { value: 'FC_14_60',  label: 'Close < FC 14.6%' },
  { value: 'FC_23_60',  label: 'Close < FC 23.6%' },
  { value: 'FC_38_20',  label: 'Close < FC 38.2%' },
  { value: 'FC_61_80',  label: 'Close < FC 61.8%' },
  { value: 'FC_100_00', label: 'Close < FC 100%'  },
  { value: 'FC_138_20', label: 'Close < FC 138.2%'},
  { value: 'FC_161_80', label: 'Close < FC 161.8%'},
  { value: 'FC_261_80', label: 'Close < FC 261.8%'},
];

// Station level dropdown options — the Fibonacci level(s) an exception's
// expression checks (see level_slots from GET /merge-rules/, backed by
// services/rule_level_overrides.py).
export const LEVEL_OPTIONS = [
  { value: '14_60',  label: '14.6%'  },
  { value: '23_60',  label: '23.6%'  },
  { value: '38_20',  label: '38.2%'  },
  { value: '61_80',  label: '61.8%'  },
  { value: '100_00', label: '100%'   },
  { value: '138_20', label: '138.2%' },
  { value: '161_80', label: '161.8%' },
  { value: '261_80', label: '261.8%' },
];
