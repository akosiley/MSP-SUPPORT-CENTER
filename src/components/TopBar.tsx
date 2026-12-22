import { ClipboardCopy, Square, Check } from 'lucide-react';
import { useState } from 'react';
import { MODE_META, SHIFT_MODES } from '../constants';
import type { ActiveSession, ShiftMode } from '../types';
import { formatClockTime, formatDurationHms, formatHeaderDate } from '../utils';

interface TopBarProps {
  now: Date;
  activeSession: ActiveSession | null;
  onSelectMode: (mode: ShiftMode) => void;
  onStopSession: () => void;
  onCopySummary: () => Promise<boolean>;
}

export function TopBar({
  now,
  activeSession,
  onSelectMode,
  onStopSession,
  onCopySummary,
}: TopBarProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);

  const activeElapsedMs = activeSession
    ? Math.max(0, now.getTime() - new Date(activeSession.startTime).getTime())
    : 0;

  const handleCopy = async () => {
    const ok = await onCopySummary();
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    }
  };

  return (
    <header className="shrink-0 bg-[#0F172A] border-b border-[#1E293B] px-4 py-2.5 lg:h-[60px] lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
      {/* Left: Brand & Live Shift Clock */}
      <div className="flex items-center gap-4 min-w-0 shrink-0">
        <h1 className="text-[15px] font-semibold tracking-tight text-[#F1F5F9] whitespace-nowrap">
          MSP Support Command Center
        </h1>
        <div className="hidden sm:block h-5 w-px bg-[#1E293B]" aria-hidden="true" />
        <div className="flex items-baseline gap-2.5 shrink-0">
          <span
            className="font-mono text-[15px] font-semibold text-[#F1F5F9] tabular-nums tracking-tight whitespace-nowrap"
            aria-label="Live shift clock"
          >
            {formatClockTime(now)}
          </span>
          <span className="text-xs text-[#94A3B8] whitespace-nowrap">
            {formatHeaderDate(now)}
          </span>
        </div>
      </div>

      {/* Center: One-Click Status Mode Toggles */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
        <div
          className="flex items-center gap-1 p-1 bg-[#0B1120] border border-[#1E293B] rounded-lg"
          role="group"
          aria-label="Shift status mode"
        >
          {SHIFT_MODES.map((mode) => {
            const isActive = activeSession?.mode === mode;
            const meta = MODE_META[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSelectMode(mode)}
                aria-pressed={isActive}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer border ${
                  isActive
                    ? `${meta.activeBg} ${meta.activeBorder} ${meta.activeText}`
                    : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B]/60'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isActive ? meta.dotColor : 'bg-[#475569]'
                  }`}
                  aria-hidden="true"
                />
                <span>{mode}</span>
                {isActive && (
                  <span className="font-mono text-[11px] tabular-nums opacity-95 pl-0.5">
                    {formatDurationHms(activeElapsedMs)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeSession && (
          <button
            type="button"
            onClick={onStopSession}
            title="Stop active timer and log entry"
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] bg-[#0B1120] hover:bg-[#1E293B] border border-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </button>
        )}
      </div>

      {/* Right: Copy Shift Summary */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer border ${
            copiedSummary
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-[#3B82F6] hover:bg-[#2563EB] border-[#3B82F6] text-white'
          }`}
        >
          {copiedSummary ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Summary Copied</span>
            </>
          ) : (
            <>
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>Copy Shift Summary</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
