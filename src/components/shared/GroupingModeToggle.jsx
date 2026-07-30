// None / Merge Rules / Cumulative toggle — shared by Backtest and live Execute.
// Mutually exclusive: exactly one mode is active at a time.
export default function GroupingModeToggle({ groupingMode, setGroupingMode }) {
  return (
    <div className="flex items-center gap-2">
      {[
        ['none', 'None'],
        ['merge', 'Merge Rules'],
        ['cumulative', 'Cumulative'],
      ].map(([mode, label]) => (
        <button
          key={mode}
          onClick={() => setGroupingMode(mode)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
            groupingMode === mode
              ? (mode === 'cumulative' ? 'bg-pink-600 text-white border-pink-600' : 'bg-violet-600 text-white border-violet-600')
              : 'text-gray-300 border-white/10 hover:border-violet-500'
          }`}
          style={groupingMode !== mode ? { background: 'rgba(255,255,255,0.06)' } : {}}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
