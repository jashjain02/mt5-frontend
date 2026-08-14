import { useState } from 'react';
import { DEFAULT_DYNAMIC_BRACKETS, DEFAULT_OG_DYNAMIC_BRACKETS } from '../utils/mergeThresholdBrackets';

// Grouping-mode (None / Merge Rules / Cumulative) rule-selection + threshold
// state and handlers — shared by Backtest.jsx and Execute.jsx so both screens
// configure and submit an identical merge/cumulative payload shape. Does NOT
// fetch the rule list itself (callers already have their own "load rules"
// effect with different surrounding concerns — e.g. Backtest also loads a
// per-timeframe saved default); it only owns the selection state on top of
// whatever `rules` the caller feeds into its returned setters.
export default function useGroupingConfig() {
  const [mergeRules, setMergeRules] = useState([]);
  const [mergeRulesLoading, setMergeRulesLoading] = useState(false);

  // ── Grouping mode: 'none' | 'merge' | 'cumulative' — mutually exclusive ────
  const [groupingMode, setGroupingMode] = useState('none');
  const useMergeRules = groupingMode === 'merge';
  const useCumulative = groupingMode === 'cumulative';

  // ── Merge-rules state ──────────────────────────────────────────────────────
  const [selectedMergeRules, setSelectedMergeRules] = useState(new Set());
  const [selectedMergeExceptions, setSelectedMergeExceptions] = useState(new Set());
  const [mergeThreshold, setMergeThreshold] = useState('0.146');
  const [customMergeThreshold, setCustomMergeThreshold] = useState('');
  const [mergeDynamicBrackets, setMergeDynamicBrackets] = useState(() => DEFAULT_DYNAMIC_BRACKETS.map(b => ({ ...b })));
  const [excCloseFilters, setExcCloseFilters] = useState({});  // {excId: levelName}
  const [levelOverrides, setLevelOverrides] = useState({});    // {excId: {varName: newLevelSuffix}} — test-run-only
  const [excMinAbsRange, setExcMinAbsRange] = useState({});    // {excId: minAbsRangeThreshold} — test-run-only
  const [mergeRequiredConditions, setMergeRequiredConditions] = useState(() => new Set(['station', 'new_extreme', 'd_pat']));

  // ── Cumulative state — fully independent from Merge Rules' own selection,
  //    plus its own OG New High/Low threshold on top ─────────────────────────
  const [selectedCumulativeRules, setSelectedCumulativeRules] = useState(new Set());
  const [selectedCumulativeExceptions, setSelectedCumulativeExceptions] = useState(new Set());
  const [cumulativeThreshold, setCumulativeThreshold] = useState('0.146');
  const [customCumulativeThreshold, setCustomCumulativeThreshold] = useState('');
  const [cumulativeDynamicBrackets, setCumulativeDynamicBrackets] = useState(() => DEFAULT_DYNAMIC_BRACKETS.map(b => ({ ...b })));
  const [cumExcCloseFilters, setCumExcCloseFilters] = useState({});
  const [cumLevelOverrides, setCumLevelOverrides] = useState({});
  const [cumExcMinAbsRange, setCumExcMinAbsRange] = useState({});
  const [cumulativeRequiredConditions, setCumulativeRequiredConditions] = useState(() => new Set(['station', 'new_extreme', 'd_pat']));
  const [ogPct, setOgPct] = useState('20');            // fixed-mode OG % (High and Low share one value)
  const [ogThresholdMode, setOgThresholdMode] = useState('fixed'); // 'fixed' | 'dynamic'
  const [ogDynamicBrackets, setOgDynamicBrackets] = useState(() => DEFAULT_OG_DYNAMIC_BRACKETS.map(b => ({ ...b })));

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
  const setExcMinAbsRangeValue = (excId, value) => {
    setExcMinAbsRange(prev => {
      const next = { ...prev };
      if (value === '' || value == null) delete next[excId];
      else next[excId] = parseFloat(value);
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
  const setCumExcMinAbsRangeValue = (excId, value) => {
    setCumExcMinAbsRange(prev => {
      const next = { ...prev };
      if (value === '' || value == null) delete next[excId];
      else next[excId] = parseFloat(value);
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

  // ── "Save to Default"-style config shape (Backtest's per-timeframe default) ──
  const buildGroupingDefaultsConfig = () => ({
    groupingMode,
    merge: {
      selectedRules: Array.from(selectedMergeRules),
      selectedExceptions: Array.from(selectedMergeExceptions),
      threshold: mergeThreshold,
      customThreshold: customMergeThreshold,
      dynamicBrackets: mergeDynamicBrackets,
      excCloseFilters,
      levelOverrides,
      excMinAbsRange,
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
      excMinAbsRange: cumExcMinAbsRange,
    },
  });

  // ── The wire payload — the use_merge_rules/merge_*/use_cumulative/cumulative_*/
  //    og_* field set both Backtest and live Execute submit. Throws (with a
  //    user-facing message) on invalid threshold input, mirroring Backtest's
  //    original inline validation — callers should call this BEFORE flipping
  //    any "running" state, catching the error to show it and bail out.
  const buildGroupingPayload = () => {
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
          throw new Error('Invalid merge threshold value.');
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
          throw new Error('Invalid cumulative threshold value.');
        }
      }
      if (ogThresholdMode === 'dynamic') {
        ogDynamicBufferBrackets = ogDynamicBrackets.map(b => ({ min: b.min, max: b.max, pct: Math.round((b.pct ?? 14.6) * 10) / 1000 }));
      } else {
        parsedOgHighPct = parseFloat(ogPct) / 100;
        parsedOgLowPct  = parsedOgHighPct;
        if (!parsedOgHighPct || parsedOgHighPct <= 0 || parsedOgHighPct > 1) {
          throw new Error('Invalid OG New High/Low % value.');
        }
      }
    }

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

    return {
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
        merge_exception_min_abs_range: Object.keys(excMinAbsRange).length > 0 ? excMinAbsRange : null,
        // Only send merge_required_conditions if not all 3 are selected; null = all 3 (today's default behavior)
        merge_required_conditions: mergeRequiredConditions.size === 3 ? null : Array.from(mergeRequiredConditions),
      }),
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
        cumulative_exception_min_abs_range: Object.keys(cumExcMinAbsRange).length > 0 ? cumExcMinAbsRange : null,
        // Only send cumulative_required_conditions if not all 3 are selected; null = all 3 (today's default behavior)
        cumulative_required_conditions: cumulativeRequiredConditions.size === 3 ? null : Array.from(cumulativeRequiredConditions),
      }),
    };
  };

  return {
    mergeRules, setMergeRules, mergeRulesLoading, setMergeRulesLoading,

    groupingMode, setGroupingMode, useMergeRules, useCumulative,

    selectedMergeRules, setSelectedMergeRules,
    selectedMergeExceptions, setSelectedMergeExceptions,
    mergeThreshold, setMergeThreshold,
    customMergeThreshold, setCustomMergeThreshold,
    mergeDynamicBrackets, setMergeDynamicBrackets,
    excCloseFilters, setExcCloseFilters, setExcCloseFilter,
    levelOverrides, setLevelOverrides, setLevelOverride,
    excMinAbsRange, setExcMinAbsRange, setExcMinAbsRangeValue,
    mergeRequiredConditions, setMergeRequiredConditions,
    toggleMergeRule, toggleMergeException, toggleAllMergeRules, toggleMergeRequiredCondition,

    selectedCumulativeRules, setSelectedCumulativeRules,
    selectedCumulativeExceptions, setSelectedCumulativeExceptions,
    cumulativeThreshold, setCumulativeThreshold,
    customCumulativeThreshold, setCustomCumulativeThreshold,
    cumulativeDynamicBrackets, setCumulativeDynamicBrackets,
    cumExcCloseFilters, setCumExcCloseFilters, setCumExcCloseFilter,
    cumLevelOverrides, setCumLevelOverrides, setCumLevelOverride,
    cumExcMinAbsRange, setCumExcMinAbsRange, setCumExcMinAbsRangeValue,
    cumulativeRequiredConditions, setCumulativeRequiredConditions,
    ogPct, setOgPct, ogThresholdMode, setOgThresholdMode, ogDynamicBrackets, setOgDynamicBrackets,
    toggleCumulativeRule, toggleCumulativeException, toggleAllCumulativeRules, toggleCumulativeRequiredCondition,

    buildGroupingDefaultsConfig,
    buildGroupingPayload,
  };
}
