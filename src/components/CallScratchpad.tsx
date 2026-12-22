import {
  Clock,
  Copy,
  Check,
  Loader2,
  PhoneCall,
  Save,
  Trash2,
  RotateCcw,
  Pause,
  Play,
  Wand2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STORAGE_KEYS } from '../constants';
import type { SavedCallNote } from '../types';
import {
  copyToClipboard,
  formatClockTime,
  formatDurationHms,
  formatDurationReadable,
  formatShortTime,
  generateId,
  loadFromStorage,
  saveToStorage,
} from '../utils';

interface DraftScratchpadState {
  rawNotes: string;
  draftedNote: string;
  callStartedAt: string | null;
  callRunning: boolean;
  accumulatedMs: number;
  lastResumedAt: string | null;
}

const EMPTY_DRAFT: DraftScratchpadState = {
  rawNotes: '',
  draftedNote: '',
  callStartedAt: null,
  callRunning: false,
  accumulatedMs: 0,
  lastResumedAt: null,
};

interface CallScratchpadProps {
  now: Date;
  history: SavedCallNote[];
  onSaveHistory: (note: SavedCallNote) => void;
  onDeleteHistory: (id: string) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export function CallScratchpad({
  now,
  history,
  onSaveHistory,
  onDeleteHistory,
  onNotify,
}: CallScratchpadProps) {
  const [view, setView] = useState<'draft' | 'history'>('draft');
  const [draft, setDraft] = useState<DraftScratchpadState>(() =>
    loadFromStorage<DraftScratchpadState>(STORAGE_KEYS.draftScratchpad, EMPTY_DRAFT),
  );
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.draftScratchpad, draft);
  }, [draft]);

  const callElapsedMs =
    draft.accumulatedMs +
    (draft.callRunning && draft.lastResumedAt
      ? Math.max(0, now.getTime() - new Date(draft.lastResumedAt).getTime())
      : 0);

  const startFreshEntry = () => {
    const stampIso = new Date().toISOString();
    const stampText = `[${formatClockTime(new Date(stampIso))}] `;
    setDraft({
      rawNotes: stampText,
      draftedNote: '',
      callStartedAt: stampIso,
      callRunning: true,
      accumulatedMs: 0,
      lastResumedAt: stampIso,
    });
    setDraftError(null);
    setConfirmReset(false);
    setView('draft');
    window.setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const len = stampText.length;
        textareaRef.current.setSelectionRange(len, len);
      }
    }, 20);
    onNotify(`New entry started at ${formatClockTime(new Date(stampIso))}`, 'info');
  };

  const handleNewCallClick = () => {
    if (draft.rawNotes.trim().length > 0 || draft.draftedNote.trim().length > 0) {
      setConfirmReset(true);
      return;
    }
    startFreshEntry();
  };

  const handleToggleCallTimer = () => {
    if (!draft.callStartedAt) {
      const stampIso = new Date().toISOString();
      setDraft((prev) => ({
        ...prev,
        callStartedAt: stampIso,
        callRunning: true,
        accumulatedMs: 0,
        lastResumedAt: stampIso,
      }));
      return;
    }

    if (draft.callRunning && draft.lastResumedAt) {
      const delta = Math.max(0, Date.now() - new Date(draft.lastResumedAt).getTime());
      setDraft((prev) => ({
        ...prev,
        callRunning: false,
        accumulatedMs: prev.accumulatedMs + delta,
        lastResumedAt: null,
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        callRunning: true,
        lastResumedAt: new Date().toISOString(),
      }));
    }
  };

  const handleInsertTimestamp = () => {
    const el = textareaRef.current;
    const stamp = `[${formatClockTime(new Date())}] `;
    if (!el) {
      setDraft((prev) => ({
        ...prev,
        rawNotes: prev.rawNotes ? `${prev.rawNotes}\n${stamp}` : stamp,
      }));
      return;
    }

    const start = el.selectionStart ?? draft.rawNotes.length;
    const end = el.selectionEnd ?? draft.rawNotes.length;
    const before = draft.rawNotes.slice(0, start);
    const after = draft.rawNotes.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith('\n') && !before.endsWith(' ');
    const inserted = `${needsNewline ? '\n' : ''}${stamp}`;
    const nextText = `${before}${inserted}${after}`;

    setDraft((prev) => ({ ...prev, rawNotes: nextText }));
    window.setTimeout(() => {
      el.focus();
      const cursor = before.length + inserted.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handleDraftNote = async () => {
    const notes = draft.rawNotes.trim();
    if (!notes) {
      setDraftError('Type your rough shorthand notes first before drafting.');
      return;
    }

    setIsDrafting(true);
    setDraftError(null);

    try {
      const res = await fetch('/api/draft-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes,
          callStart: draft.callStartedAt ? formatShortTime(draft.callStartedAt) : '',
          callDuration: draft.callStartedAt ? formatDurationReadable(callElapsedMs) : '',
        }),
      });
      const data = (await res.json()) as { note?: string; error?: string };
      if (!res.ok || !data.note) {
        setDraftError(data.error || 'Could not draft the internal note. Please try again.');
        return;
      }
      setDraft((prev) => ({ ...prev, draftedNote: data.note ?? '' }));
      onNotify('HaloPSA internal note drafted', 'success');
    } catch {
      setDraftError('Network error while contacting the server. Please try again.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draft.draftedNote.trim()) return;
    const ok = await copyToClipboard(draft.draftedNote);
    if (ok) {
      setCopiedDraft(true);
      onNotify('Internal note copied to clipboard', 'success');
      window.setTimeout(() => setCopiedDraft(false), 1800);
    } else {
      onNotify('Could not access clipboard', 'error');
    }
  };

  const handleSaveToHistory = () => {
    const raw = draft.rawNotes.trim();
    const drafted = draft.draftedNote.trim();
    if (!raw && !drafted) {
      onNotify('Nothing to save yet', 'info');
      return;
    }

    const entry: SavedCallNote = {
      id: generateId('note'),
      createdAt: new Date().toISOString(),
      callStartedAt: draft.callStartedAt,
      callDurationMs: callElapsedMs,
      rawNotes: raw,
      draftedNote: drafted,
    };

    onSaveHistory(entry);
    onNotify('Saved note to shift history', 'success');
  };

  const handleLoadHistoryItem = (item: SavedCallNote) => {
    setDraft({
      rawNotes: item.rawNotes,
      draftedNote: item.draftedNote,
      callStartedAt: item.callStartedAt,
      callRunning: false,
      accumulatedMs: item.callDurationMs,
      lastResumedAt: null,
    });
    setDraftError(null);
    setConfirmReset(false);
    setView('draft');
    onNotify('Loaded note into editor', 'info');
  };

  return (
    <section
      className="flex flex-col min-h-0 bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden"
      aria-label="Call Scratchpad and AI Note Drafter"
    >
      {/* Column Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#1E293B]">
        <h2 className="text-[13px] font-semibold text-[#F1F5F9] whitespace-nowrap">
          Call Scratchpad
        </h2>
        <div className="flex items-center gap-0.5 p-0.5 bg-[#0B1120] border border-[#1E293B] rounded-lg">
          <button
            type="button"
            onClick={() => setView('draft')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              view === 'draft'
                ? 'bg-[#1E293B] text-[#F1F5F9]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Active Draft
          </button>
          <button
            type="button"
            onClick={() => setView('history')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
              view === 'history'
                ? 'bg-[#1E293B] text-[#F1F5F9]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            History ({history.length})
          </button>
        </div>
      </div>

      {view === 'draft' ? (
        <div className="flex-1 min-h-0 flex flex-col p-4 gap-3 overflow-y-auto cmd-scroll">
          {/* New Call / Entry & Live Call Timer */}
          <div className="shrink-0 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleNewCallClick}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>New Call / Entry</span>
            </button>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 text-right">
                {draft.callStartedAt && (
                  <span className="text-[11px] text-[#64748B] font-mono tabular-nums whitespace-nowrap hidden sm:inline">
                    {formatShortTime(draft.callStartedAt)}
                  </span>
                )}
                <span
                  className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                    draft.callRunning ? 'text-emerald-300' : 'text-[#94A3B8]'
                  }`}
                >
                  {formatDurationHms(callElapsedMs)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleCallTimer}
                title={draft.callRunning ? 'Pause call timer' : 'Start / resume call timer'}
                className="p-1.5 rounded-md bg-[#0B1120] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors cursor-pointer"
                aria-label={draft.callRunning ? 'Pause call timer' : 'Start call timer'}
              >
                {draft.callRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {confirmReset && (
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B1120] border border-amber-500/40 text-xs">
              <span className="text-amber-200">Start fresh entry? Save current note first if needed.</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    handleSaveToHistory();
                    startFreshEntry();
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-medium cursor-pointer whitespace-nowrap"
                >
                  Save & New
                </button>
                <button
                  type="button"
                  onClick={startFreshEntry}
                  className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 font-medium cursor-pointer whitespace-nowrap"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Rough Shorthand Notes */}
          <div className="flex flex-col gap-1.5 flex-[1.05] min-h-[150px]">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="shorthand-notes"
                className="text-xs font-medium text-[#94A3B8]"
              >
                Rough Shorthand Notes
              </label>
              <button
                type="button"
                onClick={handleInsertTimestamp}
                className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#0B1120] hover:bg-[#1E293B] border border-[#1E293B] text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-3 h-3" />
                <span>+ Timestamp</span>
              </button>
            </div>
            <textarea
              ref={textareaRef}
              id="shorthand-notes"
              value={draft.rawNotes}
              onChange={(e) => setDraft((prev) => ({ ...prev, rawNotes: e.target.value }))}
              placeholder="e.g. Sarah @ Acme (0412 345 678) - outlook keeps prompting pwd after phone swap, checked entra sign-in logs = MFA fail, reset MFA, confirmed back in..."
              className="w-full flex-1 min-h-[120px] resize-none rounded-lg bg-[#0B1120] border border-[#1E293B] focus:border-[#3B82F6] px-3 py-2.5 text-[13px] leading-relaxed text-[#F1F5F9] placeholder:text-[#475569] font-mono cmd-scroll transition-colors"
            />
          </div>

          {/* Draft Internal Note Action */}
          <div className="shrink-0 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleDraftNote}
              disabled={isDrafting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-60 disabled:cursor-not-allowed text-white transition-colors cursor-pointer"
            >
              {isDrafting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Drafting HaloPSA Internal Note…</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Draft Internal Note</span>
                </>
              )}
            </button>

            {draftError && (
              <div
                className="flex items-start gap-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{draftError}</span>
              </div>
            )}
          </div>

          {/* Editable AI-Drafted HaloPSA Internal Note */}
          <div className="flex flex-col gap-1.5 flex-[1.2] min-h-[180px] pt-2 border-t border-[#1E293B]">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="drafted-note"
                className="text-xs font-medium text-[#94A3B8]"
              >
                HaloPSA Internal Note (Editable)
              </label>
              <span className="text-[11px] text-[#64748B]">
                4-section format
              </span>
            </div>
            <textarea
              id="drafted-note"
              value={draft.draftedNote}
              onChange={(e) => setDraft((prev) => ({ ...prev, draftedNote: e.target.value }))}
              placeholder={'Caller/Source:\n-\n\nIssue Summary:\n-\n\nTroubleshooting Done:\n-\n\nNext Steps / Escalation:\n-'}
              className="w-full flex-1 min-h-[145px] resize-none rounded-lg bg-[#0B1120] border border-[#1E293B] focus:border-[#3B82F6] px-3 py-2.5 text-[13px] leading-relaxed text-[#F1F5F9] placeholder:text-[#475569] cmd-scroll transition-colors"
            />
          </div>

          {/* Output Footer Actions */}
          <div className="shrink-0 flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyDraft}
              disabled={!draft.draftedNote.trim()}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                copiedDraft
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#162033] hover:bg-[#1E293B] border-[#334155] text-[#F1F5F9]'
              }`}
            >
              {copiedDraft ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy to Clipboard</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSaveToHistory}
              disabled={!draft.rawNotes.trim() && !draft.draftedNote.trim()}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save to History</span>
            </button>
          </div>
        </div>
      ) : (
        /* Shift Note History View */
        <div className="flex-1 min-h-0 overflow-y-auto cmd-scroll p-4">
          {history.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <p className="text-sm font-medium text-[#CBD5E1]">No saved notes yet</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-xs">
                Draft a HaloPSA internal note and click Save to History to review past entries from this shift.
              </p>
              <button
                type="button"
                onClick={() => setView('draft')}
                className="mt-4 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9] transition-colors cursor-pointer"
              >
                Back to Scratchpad
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {history.map((item) => {
                const isExpanded = expandedHistoryId === item.id;
                const preview = (item.draftedNote || item.rawNotes)
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .slice(0, 2)
                  .join(' — ');

                return (
                  <li key={item.id} className="py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                        className="flex-1 text-left cursor-pointer group min-w-0"
                      >
                        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] font-mono tabular-nums">
                          <span>{formatShortTime(item.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDurationReadable(item.callDurationMs)}</span>
                        </div>
                        <p className="text-xs text-[#E2E8F0] mt-1 line-clamp-2 group-hover:text-white">
                          {preview}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                        className="p-1 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                        aria-label={isExpanded ? 'Collapse note' : 'Expand note'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-2.5 space-y-2">
                        {item.draftedNote && (
                          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#E2E8F0] bg-[#0B1120] border border-[#1E293B] rounded-lg p-3 max-h-60 overflow-y-auto cmd-scroll">
                            {item.draftedNote}
                          </pre>
                        )}
                        {item.rawNotes && (
                          <details className="text-[11px] text-[#94A3B8]">
                            <summary className="cursor-pointer hover:text-[#F1F5F9]">
                              View original shorthand
                            </summary>
                            <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[11px] text-[#CBD5E1] bg-[#0B1120] border border-[#1E293B] rounded-lg p-2.5">
                              {item.rawNotes}
                            </pre>
                          </details>
                        )}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(item.draftedNote || item.rawNotes);
                              onNotify(ok ? 'Note copied to clipboard' : 'Could not copy note', ok ? 'success' : 'error');
                            }}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLoadHistoryItem(item)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Load</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHistory(item.id)}
                            className="ml-auto flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium text-[#94A3B8] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                            aria-label="Delete saved note"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
