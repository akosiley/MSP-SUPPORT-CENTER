import { useCallback, useEffect, useState } from 'react';
import { CallScratchpad } from './components/CallScratchpad';
import { CenterWorkspace } from './components/CenterWorkspace';
import { RightPanel } from './components/RightPanel';
import { ToastStack } from './components/ToastStack';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_DIRECTORY,
  DEFAULT_PLAYBOOKS,
  STORAGE_KEYS,
} from './constants';
import type {
  ActiveSession,
  DirectoryEntry,
  PlaybookItem,
  SavedCallNote,
  ShiftMode,
  TimeLogEntry,
  ToastMessage,
  ToolBookmark,
} from './types';
import {
  copyToClipboard,
  formatDurationCompact,
  formatDurationReadable,
  formatHeaderDate,
  formatShortTime,
  generateId,
  isSameLocalDay,
  loadFromStorage,
  saveToStorage,
} from './utils';

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() =>
    loadFromStorage<ActiveSession | null>(STORAGE_KEYS.activeSession, null),
  );
  const [timeLogs, setTimeLogs] = useState<TimeLogEntry[]>(() =>
    loadFromStorage<TimeLogEntry[]>(STORAGE_KEYS.timeLogs, []),
  );
  const [callNotes, setCallNotes] = useState<SavedCallNote[]>(() =>
    loadFromStorage<SavedCallNote[]>(STORAGE_KEYS.callNotes, []),
  );
  const [playbooks, setPlaybooks] = useState<PlaybookItem[]>(() =>
    loadFromStorage<PlaybookItem[]>(STORAGE_KEYS.playbooks, DEFAULT_PLAYBOOKS),
  );
  const [directory, setDirectory] = useState<DirectoryEntry[]>(() =>
    loadFromStorage<DirectoryEntry[]>(STORAGE_KEYS.directory, DEFAULT_DIRECTORY),
  );
  const [bookmarks, setBookmarks] = useState<ToolBookmark[]>(() =>
    loadFromStorage<ToolBookmark[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS),
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Live 1-second clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist all slices to localStorage
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.activeSession, activeSession);
  }, [activeSession]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.timeLogs, timeLogs);
  }, [timeLogs]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.callNotes, callNotes);
  }, [callNotes]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.playbooks, playbooks);
  }, [playbooks]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.directory, directory);
  }, [directory]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.bookmarks, bookmarks);
  }, [bookmarks]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'info') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Status Mode Switcher
  const handleSelectMode = useCallback(
    (nextMode: ShiftMode) => {
      const clickDate = new Date();
      const clickIso = clickDate.toISOString();

      if (activeSession?.mode === nextMode) {
        return;
      }

      if (activeSession) {
        const startMs = new Date(activeSession.startTime).getTime();
        const durationMs = Math.max(0, clickDate.getTime() - startMs);
        const completedEntry: TimeLogEntry = {
          id: generateId('log'),
          mode: activeSession.mode,
          startTime: activeSession.startTime,
          endTime: clickIso,
          durationMs,
        };
        setTimeLogs((prev) => [completedEntry, ...prev]);
      }

      setActiveSession({ mode: nextMode, startTime: clickIso });
      notify(`Switched to ${nextMode}`, 'info');
    },
    [activeSession, notify],
  );

  const handleStopSession = useCallback(() => {
    if (!activeSession) return;
    const stopDate = new Date();
    const stopIso = stopDate.toISOString();
    const startMs = new Date(activeSession.startTime).getTime();
    const durationMs = Math.max(0, stopDate.getTime() - startMs);

    const completedEntry: TimeLogEntry = {
      id: generateId('log'),
      mode: activeSession.mode,
      startTime: activeSession.startTime,
      endTime: stopIso,
      durationMs,
    };
    setTimeLogs((prev) => [completedEntry, ...prev]);
    setActiveSession(null);
    notify(`Logged ${activeSession.mode} (${formatDurationReadable(durationMs)})`, 'success');
  }, [activeSession, notify]);

  const handleCopyShiftSummary = useCallback(async (): Promise<boolean> => {
    const refDate = new Date();
    const todayEntries = timeLogs
      .filter((entry) => isSameLocalDay(entry.startTime, refDate))
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

    const totals: Record<ShiftMode, number> = {
      'Queue Scan': 0,
      'On Call': 0,
      'Ticket Work': 0,
      Break: 0,
      Lunch: 0,
    };

    for (const entry of todayEntries) {
      totals[entry.mode] += Math.max(0, entry.durationMs);
    }

    let activeLine = '';
    if (activeSession && isSameLocalDay(activeSession.startTime, refDate)) {
      const elapsed = Math.max(0, refDate.getTime() - new Date(activeSession.startTime).getTime());
      totals[activeSession.mode] += elapsed;
      activeLine = `${formatShortTime(activeSession.startTime)} – Active | ${activeSession.mode} | ${formatDurationReadable(elapsed)}`;
    }

    const totalMs = Object.values(totals).reduce((sum, v) => sum + v, 0);
    const summaryLine = `Calls: ${formatDurationCompact(totals['On Call'])} | Ticket Work: ${formatDurationCompact(totals['Ticket Work'])} | Queue Scan: ${formatDurationCompact(totals['Queue Scan'])} | Break/Lunch: ${formatDurationCompact(totals.Break + totals.Lunch)}`;

    const logLines = todayEntries.map(
      (e) =>
        `${formatShortTime(e.startTime)} – ${formatShortTime(e.endTime)} | ${e.mode} | ${formatDurationReadable(e.durationMs)}`,
    );
    if (activeLine) {
      logLines.push(activeLine);
    }

    const text = [
      `Shift Summary — ${formatHeaderDate(refDate)}`,
      summaryLine,
      `Total Tracked: ${formatDurationCompact(totalMs)}`,
      '',
      'Chronological Log:',
      ...(logLines.length > 0 ? logLines : ['No entries recorded today.']),
    ].join('\n');

    const ok = await copyToClipboard(text);
    notify(
      ok ? 'Shift summary copied to clipboard' : 'Could not access clipboard',
      ok ? 'success' : 'error',
    );
    return ok;
  }, [timeLogs, activeSession, notify]);

  // Call Notes CRUD
  const handleSaveCallNote = useCallback((note: SavedCallNote) => {
    setCallNotes((prev) => [note, ...prev]);
  }, []);

  const handleDeleteCallNote = useCallback((id: string) => {
    setCallNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Playbooks CRUD
  const handleSavePlaybook = useCallback((item: PlaybookItem) => {
    setPlaybooks((prev) => {
      const idx = prev.findIndex((p) => p.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  }, []);

  const handleDeletePlaybook = useCallback((id: string) => {
    setPlaybooks((prev) => prev.filter((p) => p.id !== id));
  }, []);

  // Time Logs CRUD
  const handleSaveTimeLog = useCallback((entry: TimeLogEntry) => {
    setTimeLogs((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [entry, ...prev];
    });
  }, []);

  const handleDeleteTimeLog = useCallback((id: string) => {
    setTimeLogs((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // Directory CRUD
  const handleSaveDirectoryEntry = useCallback((entry: DirectoryEntry) => {
    setDirectory((prev) => {
      const idx = prev.findIndex((d) => d.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [...prev, entry];
    });
  }, []);

  const handleImportDirectoryEntries = useCallback(
    (entries: DirectoryEntry[], mode: 'append' | 'replace') => {
      setDirectory((prev) => (mode === 'replace' ? entries : [...prev, ...entries]));
    },
    [],
  );

  const handleDeleteDirectoryEntry = useCallback((id: string) => {
    setDirectory((prev) => prev.filter((d) => d.id !== id));
  }, []);

  // Bookmarks CRUD
  const handleSaveBookmark = useCallback((bookmark: ToolBookmark) => {
    setBookmarks((prev) => {
      const idx = prev.findIndex((b) => b.id === bookmark.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = bookmark;
        return next;
      }
      return [...prev, bookmark];
    });
  }, []);

  const handleDeleteBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#0B1120] text-[#F1F5F9]">
      <TopBar
        now={now}
        activeSession={activeSession}
        onSelectMode={handleSelectMode}
        onStopSession={handleStopSession}
        onCopySummary={handleCopyShiftSummary}
      />

      <main className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-[minmax(320px,31fr)_minmax(380px,41fr)_minmax(290px,28fr)] gap-3 lg:overflow-hidden">
        <CallScratchpad
          now={now}
          history={callNotes}
          onSaveHistory={handleSaveCallNote}
          onDeleteHistory={handleDeleteCallNote}
          onNotify={notify}
        />

        <CenterWorkspace
          now={now}
          activeSession={activeSession}
          timeLogs={timeLogs}
          playbooks={playbooks}
          onSavePlaybook={handleSavePlaybook}
          onDeletePlaybook={handleDeletePlaybook}
          onSaveTimeLog={handleSaveTimeLog}
          onDeleteTimeLog={handleDeleteTimeLog}
          onNotify={notify}
        />

        <RightPanel
          directory={directory}
          bookmarks={bookmarks}
          onSaveDirectoryEntry={handleSaveDirectoryEntry}
          onImportDirectoryEntries={handleImportDirectoryEntries}
          onDeleteDirectoryEntry={handleDeleteDirectoryEntry}
          onSaveBookmark={handleSaveBookmark}
          onDeleteBookmark={handleDeleteBookmark}
          onNotify={notify}
        />
      </main>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
