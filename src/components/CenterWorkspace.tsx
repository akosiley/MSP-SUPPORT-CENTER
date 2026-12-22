import {
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ACTION_TYPE_META, MODE_META, SHIFT_MODES } from '../constants';
import type {
  ActiveSession,
  PlaybookActionType,
  PlaybookItem,
  ShiftMode,
  TimeLogEntry,
} from '../types';
import {
  copyToClipboard,
  exportTimeLogsToCsv,
  formatDurationCompact,
  formatDurationHms,
  formatShortTime,
  generateId,
  isSameLocalDay,
  toDatetimeLocalValue,
} from '../utils';
import { Modal } from './Modal';

interface CenterWorkspaceProps {
  now: Date;
  activeSession: ActiveSession | null;
  timeLogs: TimeLogEntry[];
  playbooks: PlaybookItem[];
  onSavePlaybook: (item: PlaybookItem) => void;
  onDeletePlaybook: (id: string) => void;
  onSaveTimeLog: (entry: TimeLogEntry) => void;
  onDeleteTimeLog: (id: string) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

const ACTION_TYPES: PlaybookActionType[] = ['Resolve', 'Escalate', 'Loop In Person'];

export function CenterWorkspace({
  now,
  activeSession,
  timeLogs,
  playbooks,
  onSavePlaybook,
  onDeletePlaybook,
  onSaveTimeLog,
  onDeleteTimeLog,
  onNotify,
}: CenterWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'playbooks' | 'timelog'>('playbooks');

  // Playbook state
  const [playbookQuery, setPlaybookQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'All' | PlaybookActionType>('All');
  const [playbookModalOpen, setPlaybookModalOpen] = useState(false);
  const [editingPlaybook, setEditingPlaybook] = useState<PlaybookItem | null>(null);
  const [pbKeywords, setPbKeywords] = useState('');
  const [pbTool, setPbTool] = useState('');
  const [pbSteps, setPbSteps] = useState('');
  const [pbAction, setPbAction] = useState<PlaybookActionType>('Resolve');
  const [pbError, setPbError] = useState<string | null>(null);
  const [pendingDeletePbId, setPendingDeletePbId] = useState<string | null>(null);

  // Time log state
  const [logScope, setLogScope] = useState<'today' | 'all'>('today');
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<TimeLogEntry | null>(null);
  const [logMode, setLogMode] = useState<ShiftMode>('Ticket Work');
  const [logStart, setLogStart] = useState('');
  const [logEnd, setLogEnd] = useState('');
  const [logError, setLogError] = useState<string | null>(null);

  const filteredPlaybooks = useMemo(() => {
    const q = playbookQuery.trim().toLowerCase();
    return playbooks.filter((pb) => {
      if (actionFilter !== 'All' && pb.actionType !== actionFilter) return false;
      if (!q) return true;
      return (
        pb.issueKeywords.toLowerCase().includes(q) ||
        pb.toolSystem.toLowerCase().includes(q) ||
        pb.steps.toLowerCase().includes(q) ||
        pb.actionType.toLowerCase().includes(q)
      );
    });
  }, [playbooks, playbookQuery, actionFilter]);

  const visibleTimeLogs = useMemo(() => {
    const list =
      logScope === 'today'
        ? timeLogs.filter((entry) => isSameLocalDay(entry.startTime, now))
        : timeLogs;
    return [...list].sort(
      (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
    );
  }, [timeLogs, logScope, now]);

  const todayTotals = useMemo(() => {
    const totals: Record<ShiftMode, number> = {
      'Queue Scan': 0,
      'On Call': 0,
      'Ticket Work': 0,
      Break: 0,
      Lunch: 0,
    };

    for (const entry of timeLogs) {
      if (isSameLocalDay(entry.startTime, now)) {
        totals[entry.mode] += Math.max(0, entry.durationMs);
      }
    }

    if (activeSession && isSameLocalDay(activeSession.startTime, now)) {
      const elapsed = Math.max(0, now.getTime() - new Date(activeSession.startTime).getTime());
      totals[activeSession.mode] += elapsed;
    }

    const totalAll = Object.values(totals).reduce((sum, v) => sum + v, 0);
    return {
      ...totals,
      breakLunch: totals.Break + totals.Lunch,
      totalAll,
    };
  }, [timeLogs, activeSession, now]);

  const openNewPlaybook = () => {
    setEditingPlaybook(null);
    setPbKeywords('');
    setPbTool('');
    setPbSteps('');
    setPbAction('Resolve');
    setPbError(null);
    setPlaybookModalOpen(true);
  };

  const openEditPlaybook = (item: PlaybookItem) => {
    setEditingPlaybook(item);
    setPbKeywords(item.issueKeywords);
    setPbTool(item.toolSystem);
    setPbSteps(item.steps);
    setPbAction(item.actionType);
    setPbError(null);
    setPlaybookModalOpen(true);
  };

  const submitPlaybook = (e: FormEvent) => {
    e.preventDefault();
    if (!pbKeywords.trim()) {
      setPbError('Please enter issue keywords or title.');
      return;
    }
    if (!pbTool.trim()) {
      setPbError('Please enter the tool or system to check.');
      return;
    }
    if (!pbSteps.trim()) {
      setPbError('Please enter the step-by-step action.');
      return;
    }

    onSavePlaybook({
      id: editingPlaybook ? editingPlaybook.id : generateId('pb'),
      issueKeywords: pbKeywords.trim(),
      toolSystem: pbTool.trim(),
      steps: pbSteps.trim(),
      actionType: pbAction,
      updatedAt: new Date().toISOString(),
    });
    setPlaybookModalOpen(false);
    onNotify(editingPlaybook ? 'Playbook updated' : 'Playbook added', 'success');
  };

  const openNewTimeLog = () => {
    const end = new Date();
    const start = new Date(end.getTime() - 15 * 60 * 1000);
    setEditingLog(null);
    setLogMode('Ticket Work');
    setLogStart(toDatetimeLocalValue(start.toISOString()));
    setLogEnd(toDatetimeLocalValue(end.toISOString()));
    setLogError(null);
    setLogModalOpen(true);
  };

  const openEditTimeLog = (entry: TimeLogEntry) => {
    setEditingLog(entry);
    setLogMode(entry.mode);
    setLogStart(toDatetimeLocalValue(entry.startTime));
    setLogEnd(toDatetimeLocalValue(entry.endTime));
    setLogError(null);
    setLogModalOpen(true);
  };

  const submitTimeLog = (e: FormEvent) => {
    e.preventDefault();
    const startDate = new Date(logStart);
    const endDate = new Date(logEnd);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setLogError('Please enter valid start and end times.');
      return;
    }
    const durationMs = endDate.getTime() - startDate.getTime();
    if (durationMs < 0) {
      setLogError('End time must be after start time.');
      return;
    }

    onSaveTimeLog({
      id: editingLog ? editingLog.id : generateId('log'),
      mode: logMode,
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
      durationMs,
    });
    setLogModalOpen(false);
    onNotify(editingLog ? 'Time log entry updated' : 'Time log entry added', 'success');
  };

  const handleExportCsv = () => {
    const rowsToExport = [...visibleTimeLogs].reverse();
    if (rowsToExport.length === 0) {
      onNotify('No time log entries to export', 'info');
      return;
    }
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    exportTimeLogsToCsv(rowsToExport, `msp-shift-log-${dateStamp}.csv`);
    onNotify(`Exported ${rowsToExport.length} log entries to CSV`, 'success');
  };

  const activeElapsedMs = activeSession
    ? Math.max(0, now.getTime() - new Date(activeSession.startTime).getTime())
    : 0;

  return (
    <section
      className="flex flex-col min-h-0 bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden"
      aria-label="Playbook Matcher and Daily Time Log"
    >
      {/* Tab Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#1E293B]">
        <div className="flex items-center gap-1 p-0.5 bg-[#0B1120] border border-[#1E293B] rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('playbooks')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'playbooks'
                ? 'bg-[#1E293B] text-[#F1F5F9]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Playbook Matcher
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timelog')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
              activeTab === 'timelog'
                ? 'bg-[#1E293B] text-[#F1F5F9]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Daily Time Log ({visibleTimeLogs.length + (activeSession && (logScope === 'all' || isSameLocalDay(activeSession.startTime, now)) ? 1 : 0)})
          </button>
        </div>

        {activeTab === 'playbooks' ? (
          <button
            type="button"
            onClick={openNewPlaybook}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Playbook</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openNewTimeLog}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        )}
      </div>

      {activeTab === 'playbooks' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Search & Filter Toolbar */}
          <div className="shrink-0 p-4 pb-3 border-b border-[#1E293B] space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={playbookQuery}
                onChange={(e) => setPlaybookQuery(e.target.value)}
                placeholder="Type keyword, alert, tool, or issue (e.g. MFA, VPN, VoIP, disk)…"
                className="w-full pl-9 pr-8 py-2 rounded-lg bg-[#0B1120] border border-[#1E293B] focus:border-[#3B82F6] text-[13px] text-[#F1F5F9] placeholder:text-[#475569] transition-colors"
                aria-label="Search playbooks"
              />
              {playbookQuery && (
                <button
                  type="button"
                  onClick={() => setPlaybookQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                  aria-label="Clear playbook search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1" role="group" aria-label="Filter by action type">
                {(['All', ...ACTION_TYPES] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setActionFilter(type)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      actionFilter === type
                        ? 'bg-[#1E293B] text-[#F1F5F9]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                {filteredPlaybooks.length} of {playbooks.length} shown
              </span>
            </div>
          </div>

          {/* Playbook List */}
          <div className="flex-1 min-h-0 overflow-y-auto cmd-scroll px-4">
            {filteredPlaybooks.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-[#CBD5E1]">No matching playbooks</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Try a different keyword or add a new workflow for this alert.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPlaybookQuery('');
                    setActionFilter('All');
                  }}
                  className="mt-3 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#1E293B]">
                {filteredPlaybooks.map((pb) => {
                  const meta = ACTION_TYPE_META[pb.actionType];
                  const isConfirmDelete = pendingDeletePbId === pb.id;
                  return (
                    <li key={pb.id} className="py-4 group">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px]">
                            <span className={`font-semibold ${meta.textClass}`}>
                              {pb.actionType}
                            </span>
                            <span className="text-[#475569]" aria-hidden="true">·</span>
                            <span className="text-[#94A3B8] truncate">{pb.toolSystem}</span>
                          </div>
                          <h3 className="text-[13px] font-semibold text-[#F1F5F9] mt-1 leading-snug">
                            {pb.issueKeywords}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(
                                `${pb.issueKeywords}\nTool: ${pb.toolSystem}\nAction: ${pb.actionType}\n\n${pb.steps}`,
                              );
                              onNotify(ok ? 'Playbook steps copied' : 'Could not copy steps', ok ? 'success' : 'error');
                            }}
                            title="Copy playbook steps"
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#1E293B] transition-colors cursor-pointer"
                            aria-label="Copy playbook steps"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPlaybook(pb)}
                            title="Edit playbook"
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#1E293B] transition-colors cursor-pointer"
                            aria-label="Edit playbook"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {isConfirmDelete ? (
                            <div className="flex items-center gap-1 pl-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePlaybook(pb.id);
                                  setPendingDeletePbId(null);
                                  onNotify('Playbook deleted', 'info');
                                }}
                                className="px-2 py-1 rounded text-[11px] font-medium bg-rose-500/20 text-rose-200 border border-rose-500/40 cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeletePbId(null)}
                                className="px-1.5 py-1 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeletePbId(pb.id)}
                              title="Delete playbook"
                              className="p-1.5 rounded-md text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              aria-label="Delete playbook"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 text-[12.5px] leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                        {pb.steps}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* Daily Time Log Tab */
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Compact Daily Totals Strip */}
          <div className="shrink-0 grid grid-cols-5 border-b border-[#1E293B] bg-[#0B1120]/60 divide-x divide-[#1E293B]">
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8] truncate">On Call</div>
              <div className="font-mono text-[13px] font-semibold text-emerald-300 tabular-nums mt-0.5">
                {formatDurationCompact(todayTotals['On Call'])}
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8] truncate">Ticket Work</div>
              <div className="font-mono text-[13px] font-semibold text-blue-300 tabular-nums mt-0.5">
                {formatDurationCompact(todayTotals['Ticket Work'])}
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8] truncate">Queue Scan</div>
              <div className="font-mono text-[13px] font-semibold text-sky-300 tabular-nums mt-0.5">
                {formatDurationCompact(todayTotals['Queue Scan'])}
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8] truncate">Break/Lunch</div>
              <div className="font-mono text-[13px] font-semibold text-amber-300 tabular-nums mt-0.5">
                {formatDurationCompact(todayTotals.breakLunch)}
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8] truncate">Total Today</div>
              <div className="font-mono text-[13px] font-semibold text-[#F1F5F9] tabular-nums mt-0.5">
                {formatDurationCompact(todayTotals.totalAll)}
              </div>
            </div>
          </div>

          {/* Scope Bar */}
          <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-[#1E293B]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLogScope('today')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  logScope === 'today' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setLogScope('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  logScope === 'all' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                All Dates
              </button>
            </div>
            <span className="text-[11px] text-[#64748B]">
              Newest entries shown first
            </span>
          </div>

          {/* Chronological Table */}
          <div className="flex-1 min-h-0 overflow-y-auto cmd-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#0F172A] border-b border-[#1E293B] z-10">
                <tr className="text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 pl-4 pr-2">Mode</th>
                  <th className="py-2.5 px-2">Start</th>
                  <th className="py-2.5 px-2">End</th>
                  <th className="py-2.5 px-2 text-right">Duration</th>
                  <th className="py-2.5 pl-2 pr-4 text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B] text-xs">
                {activeSession && (logScope === 'all' || isSameLocalDay(activeSession.startTime, now)) && (
                  <tr className="bg-[#162033]/50">
                    <td className={`py-2.5 pl-4 pr-2 font-medium whitespace-nowrap ${MODE_META[activeSession.mode].textAccent}`}>
                      {activeSession.mode}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                      {formatShortTime(activeSession.startTime)}
                    </td>
                    <td className="py-2.5 px-2 text-[#94A3B8] whitespace-nowrap">
                      Active
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-semibold text-[#F1F5F9] tabular-nums whitespace-nowrap">
                      {formatDurationHms(activeElapsedMs)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right text-[11px] text-[#64748B]">
                      Live
                    </td>
                  </tr>
                )}

                {visibleTimeLogs.map((entry) => {
                  const meta = MODE_META[entry.mode];
                  return (
                    <tr key={entry.id} className="hover:bg-[#1E293B]/40 transition-colors">
                      <td className={`py-2.5 pl-4 pr-2 font-medium whitespace-nowrap ${meta.textAccent}`}>
                        {entry.mode}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        {formatShortTime(entry.startTime)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        {formatShortTime(entry.endTime)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#F1F5F9] tabular-nums whitespace-nowrap">
                        {formatDurationHms(entry.durationMs)}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEditTimeLog(entry)}
                            className="p-1.5 rounded text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
                            aria-label="Edit time log entry"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteTimeLog(entry.id);
                              onNotify('Time log entry removed', 'info');
                            }}
                            className="p-1.5 rounded text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                            aria-label="Delete time log entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {visibleTimeLogs.length === 0 && !activeSession && (
              <div className="py-12 px-4 text-center">
                <p className="text-sm font-medium text-[#CBD5E1]">No shift time logged yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Click a status mode in the top bar to begin tracking your shift automatically.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Playbook Add/Edit Modal */}
      <Modal
        open={playbookModalOpen}
        title={editingPlaybook ? 'Edit Playbook' : 'Add Playbook'}
        onClose={() => setPlaybookModalOpen(false)}
      >
        <form onSubmit={submitPlaybook} className="space-y-4">
          <div>
            <label htmlFor="pb-keywords" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Issue / Keywords
            </label>
            <input
              id="pb-keywords"
              type="text"
              value={pbKeywords}
              onChange={(e) => setPbKeywords(e.target.value)}
              placeholder="e.g. Outlook password prompt, MFA reset, Authenticator"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pb-tool" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Tool / System to Check
              </label>
              <input
                id="pb-tool"
                type="text"
                value={pbTool}
                onChange={(e) => setPbTool(e.target.value)}
                placeholder="e.g. Entra ID / RMM / Telanisys"
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
              />
            </div>

            <div>
              <label htmlFor="pb-action" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Action Type
              </label>
              <select
                id="pb-action"
                value={pbAction}
                onChange={(e) => setPbAction(e.target.value as PlaybookActionType)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9]"
              >
                {ACTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pb-steps" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Step-by-Step Action
            </label>
            <textarea
              id="pb-steps"
              rows={6}
              value={pbSteps}
              onChange={(e) => setPbSteps(e.target.value)}
              placeholder={'1. Check...\n2. Verify...\n3. Document in HaloPSA.'}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm leading-relaxed text-[#F1F5F9] placeholder:text-[#475569] resize-y"
            />
          </div>

          {pbError && <p className="text-xs text-rose-300">{pbError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={() => setPlaybookModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              {editingPlaybook ? 'Save Changes' : 'Add Playbook'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Time Log Add/Edit Modal */}
      <Modal
        open={logModalOpen}
        title={editingLog ? 'Edit Time Log Entry' : 'Add Manual Time Entry'}
        onClose={() => setLogModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={submitTimeLog} className="space-y-4">
          <div>
            <label htmlFor="log-mode" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Status Mode
            </label>
            <select
              id="log-mode"
              value={logMode}
              onChange={(e) => setLogMode(e.target.value as ShiftMode)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9]"
            >
              {SHIFT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label htmlFor="log-start" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Start Time
              </label>
              <input
                id="log-start"
                type="datetime-local"
                step="1"
                value={logStart}
                onChange={(e) => setLogStart(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm font-mono text-[#F1F5F9]"
              />
            </div>

            <div>
              <label htmlFor="log-end" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                End Time
              </label>
              <input
                id="log-end"
                type="datetime-local"
                step="1"
                value={logEnd}
                onChange={(e) => setLogEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm font-mono text-[#F1F5F9]"
              />
            </div>
          </div>

          {logError && <p className="text-xs text-rose-300">{logError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={() => setLogModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              {editingLog ? 'Save Entry' : 'Add Entry'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
