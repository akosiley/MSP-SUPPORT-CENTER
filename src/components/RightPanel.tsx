import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Rocket,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { DirectoryEntry, ToolBookmark } from '../types';
import {
  copyToClipboard,
  generateId,
  isSafeHttpUrl,
  parseDirectoryCsv,
} from '../utils';
import { Modal } from './Modal';

interface RightPanelProps {
  directory: DirectoryEntry[];
  bookmarks: ToolBookmark[];
  onSaveDirectoryEntry: (entry: DirectoryEntry) => void;
  onImportDirectoryEntries: (entries: DirectoryEntry[], mode: 'append' | 'replace') => void;
  onDeleteDirectoryEntry: (id: string) => void;
  onSaveBookmark: (bookmark: ToolBookmark) => void;
  onDeleteBookmark: (id: string) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export function RightPanel({
  directory,
  bookmarks,
  onSaveDirectoryEntry,
  onImportDirectoryEntries,
  onDeleteDirectoryEntry,
  onSaveBookmark,
  onDeleteBookmark,
  onNotify,
}: RightPanelProps) {
  // Directory state
  const [dirQuery, setDirQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dirModalOpen, setDirModalOpen] = useState(false);
  const [editingDir, setEditingDir] = useState<DirectoryEntry | null>(null);
  const [dirName, setDirName] = useState('');
  const [dirNumber, setDirNumber] = useState('');
  const [dirDept, setDirDept] = useState('');
  const [dirNotes, setDirNotes] = useState('');
  const [dirError, setDirError] = useState<string | null>(null);
  const [pendingCsvImport, setPendingCsvImport] = useState<DirectoryEntry[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Bookmark state
  const [bmModalOpen, setBmModalOpen] = useState(false);
  const [editingBm, setEditingBm] = useState<ToolBookmark | null>(null);
  const [bmTitle, setBmTitle] = useState('');
  const [bmUrl, setBmUrl] = useState('');
  const [bmIsCore, setBmIsCore] = useState(true);
  const [bmError, setBmError] = useState<string | null>(null);

  const filteredDirectory = useMemo(() => {
    const q = dirQuery.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        entry.number.toLowerCase().includes(q) ||
        entry.department.toLowerCase().includes(q) ||
        (entry.notes ?? '').toLowerCase().includes(q),
    );
  }, [directory, dirQuery]);

  const coreBookmarks = useMemo(
    () => bookmarks.filter((b) => b.isCore && isSafeHttpUrl(b.url)),
    [bookmarks],
  );

  const handleCopyNumber = async (entry: DirectoryEntry) => {
    const ok = await copyToClipboard(entry.number);
    if (ok) {
      setCopiedId(entry.id);
      onNotify(`Copied! ${entry.name} (${entry.number})`, 'success');
      window.setTimeout(() => {
        setCopiedId((current) => (current === entry.id ? null : current));
      }, 1400);
    } else {
      onNotify('Could not access clipboard', 'error');
    }
  };

  const openNewDir = () => {
    setEditingDir(null);
    setDirName('');
    setDirNumber('');
    setDirDept('');
    setDirNotes('');
    setDirError(null);
    setDirModalOpen(true);
  };

  const openEditDir = (entry: DirectoryEntry) => {
    setEditingDir(entry);
    setDirName(entry.name);
    setDirNumber(entry.number);
    setDirDept(entry.department);
    setDirNotes(entry.notes ?? '');
    setDirError(null);
    setDirModalOpen(true);
  };

  const submitDir = (e: FormEvent) => {
    e.preventDefault();
    if (!dirName.trim()) {
      setDirError('Please enter a contact or queue name.');
      return;
    }
    if (!dirNumber.trim()) {
      setDirError('Please enter a phone number or extension.');
      return;
    }

    onSaveDirectoryEntry({
      id: editingDir ? editingDir.id : generateId('dir'),
      name: dirName.trim(),
      number: dirNumber.trim(),
      department: dirDept.trim() || 'General',
      notes: dirNotes.trim() || undefined,
    });
    setDirModalOpen(false);
    onNotify(editingDir ? 'Directory entry updated' : 'Directory entry added', 'success');
  };

  const handleCsvFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      onNotify('CSV file is too large (max 2 MB).', 'error');
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseDirectoryCsv(text);
      if (parsed.length === 0) {
        onNotify('No valid rows found in CSV. Expected columns: Name, Number, Department, Notes.', 'error');
        return;
      }
      setPendingCsvImport(parsed);
    } catch {
      onNotify('Could not read CSV file.', 'error');
    }
  };

  const openNewBookmark = () => {
    setEditingBm(null);
    setBmTitle('');
    setBmUrl('https://');
    setBmIsCore(false);
    setBmError(null);
    setBmModalOpen(true);
  };

  const openEditBookmark = (bm: ToolBookmark) => {
    setEditingBm(bm);
    setBmTitle(bm.title);
    setBmUrl(bm.url);
    setBmIsCore(bm.isCore);
    setBmError(null);
    setBmModalOpen(true);
  };

  const submitBookmark = (e: FormEvent) => {
    e.preventDefault();
    const title = bmTitle.trim();
    const rawUrl = bmUrl.trim();
    if (!title) {
      setBmError('Please enter a bookmark title.');
      return;
    }
    if (!isSafeHttpUrl(rawUrl)) {
      setBmError('Please enter a valid http:// or https:// URL.');
      return;
    }

    onSaveBookmark({
      id: editingBm ? editingBm.id : generateId('bm'),
      title,
      url: rawUrl,
      isCore: bmIsCore,
    });
    setBmModalOpen(false);
    onNotify(editingBm ? 'Bookmark updated' : 'Bookmark added', 'success');
  };

  const handleLaunchShiftCore = () => {
    if (coreBookmarks.length === 0) {
      onNotify('No tools are marked for Shift Core yet. Edit a bookmark to include it.', 'info');
      return;
    }

    let blocked = 0;
    for (const bm of coreBookmarks) {
      const win = window.open(bm.url, '_blank', 'noopener,noreferrer');
      if (!win) blocked++;
    }

    if (blocked > 0) {
      onNotify(
        `Browser blocked ${blocked} tab${blocked > 1 ? 's' : ''}. Allow pop-ups for this site or click links below.`,
        'info',
      );
    } else {
      onNotify(`Launched ${coreBookmarks.length} Shift Core tool${coreBookmarks.length > 1 ? 's' : ''}`, 'success');
    }
  };

  return (
    <div className="flex flex-col min-h-0 gap-3 h-full">
      {/* Top Section: Telanisys Transfer Directory */}
      <section
        className="flex-1 min-h-[260px] flex flex-col bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden"
        aria-label="Telanisys Transfer Directory"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#1E293B]">
          <h2 className="text-[13px] font-semibold text-[#F1F5F9] truncate">
            Telanisys Transfer Directory
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileSelected}
              className="hidden"
              aria-label="Upload Telanisys directory CSV"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Upload CSV</span>
            </button>
            <button
              type="button"
              onClick={openNewDir}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="shrink-0 px-3 pt-3 pb-2.5 border-b border-[#1E293B]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={dirQuery}
              onChange={(e) => setDirQuery(e.target.value)}
              placeholder="Search name, ext, or department…"
              className="w-full pl-8 pr-8 py-1.5 rounded-lg bg-[#0B1120] border border-[#1E293B] focus:border-[#3B82F6] text-xs text-[#F1F5F9] placeholder:text-[#475569] transition-colors"
              aria-label="Search transfer directory"
            />
            {dirQuery && (
              <button
                type="button"
                onClick={() => setDirQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                aria-label="Clear directory search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#64748B] mt-1.5 px-0.5 tabular-nums">
            Click any entry to copy number · {filteredDirectory.length} listed
          </p>
        </div>

        {/* Directory List */}
        <div className="flex-1 min-h-0 overflow-y-auto cmd-scroll">
          {filteredDirectory.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-xs font-medium text-[#CBD5E1]">No numbers found</p>
              <p className="text-[11px] text-[#64748B] mt-1">
                Try another search or upload a CSV with Name, Number, Department columns.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {filteredDirectory.map((entry) => {
                const isCopied = copiedId === entry.id;
                return (
                  <li
                    key={entry.id}
                    className={`group flex items-center justify-between gap-2 px-4 py-2.5 transition-colors ${
                      isCopied ? 'bg-emerald-500/10' : 'hover:bg-[#1E293B]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleCopyNumber(entry)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                      title={`Click to copy ${entry.number}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F1F5F9] truncate">
                          {entry.name}
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums shrink-0 flex items-center gap-1 ${
                            isCopied ? 'text-emerald-300' : 'text-[#60A5FA]'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            entry.number
                          )}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                        {entry.department}
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditDir(entry)}
                        className="p-1 rounded text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
                        aria-label={`Edit ${entry.name}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteDirectoryEntry(entry.id);
                          onNotify(`Removed ${entry.name}`, 'info');
                        }}
                        className="p-1 rounded text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        aria-label={`Delete ${entry.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Bottom Section: Tool Launchpad */}
      <section
        className="shrink-0 max-h-[38%] flex flex-col bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden"
        aria-label="Tool Launchpad"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#1E293B]">
          <h2 className="text-[13px] font-semibold text-[#F1F5F9] whitespace-nowrap">
            Tool Launchpad
          </h2>
          <button
            type="button"
            onClick={openNewBookmark}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add</span>
          </button>
        </div>

        <div className="shrink-0 px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={handleLaunchShiftCore}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white transition-colors cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Launch Shift Core ({coreBookmarks.length})</span>
          </button>
        </div>

        <div className="flex-1 min-h-[110px] overflow-y-auto cmd-scroll border-t border-[#1E293B]">
          {bookmarks.length === 0 ? (
            <div className="py-6 px-4 text-center">
              <p className="text-xs text-[#64748B]">No quick-launch bookmarks yet.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#1E293B]">
              {bookmarks.map((bm) => {
                const safe = isSafeHttpUrl(bm.url);
                return (
                  <li
                    key={bm.id}
                    className="group flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-[#1E293B]/50 transition-colors"
                  >
                    {safe ? (
                      <a
                        href={bm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-0 flex items-center gap-2 text-xs font-medium text-[#E2E8F0] hover:text-[#60A5FA] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#64748B] group-hover:text-[#60A5FA]" />
                        <span className="truncate">{bm.title}</span>
                        {bm.isCore && (
                          <span className="text-[10px] font-medium text-[#94A3B8] shrink-0">
                            · Core
                          </span>
                        )}
                      </a>
                    ) : (
                      <span className="flex-1 min-w-0 text-xs text-rose-300 truncate">
                        {bm.title} (invalid URL)
                      </span>
                    )}

                    <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditBookmark(bm)}
                        className="p-1 rounded text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
                        aria-label={`Edit ${bm.title}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteBookmark(bm.id);
                          onNotify(`Deleted bookmark "${bm.title}"`, 'info');
                        }}
                        className="p-1 rounded text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        aria-label={`Delete ${bm.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* CSV Import Confirmation Modal */}
      <Modal
        open={pendingCsvImport !== null}
        title="Import Telanisys Directory CSV"
        onClose={() => setPendingCsvImport(null)}
        maxWidthClass="max-w-md"
      >
        {pendingCsvImport && (
          <div className="space-y-4">
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              Found <strong className="text-[#F1F5F9] tabular-nums">{pendingCsvImport.length}</strong> valid transfer{' '}
              {pendingCsvImport.length === 1 ? 'entry' : 'entries'} in the uploaded CSV file.
            </p>
            <div className="max-h-48 overflow-y-auto cmd-scroll bg-[#0B1120] border border-[#1E293B] rounded-lg divide-y divide-[#1E293B]">
              {pendingCsvImport.slice(0, 8).map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-[#F1F5F9] truncate">{entry.name}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{entry.department}</div>
                  </div>
                  <span className="font-mono text-[#60A5FA] shrink-0">{entry.number}</span>
                </div>
              ))}
              {pendingCsvImport.length > 8 && (
                <div className="px-3 py-2 text-[11px] text-[#64748B] text-center">
                  + {pendingCsvImport.length - 8} more entries
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={() => setPendingCsvImport(null)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportDirectoryEntries(pendingCsvImport, 'append');
                  onNotify(`Appended ${pendingCsvImport.length} numbers to directory`, 'success');
                  setPendingCsvImport(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#162033] hover:bg-[#1E293B] border border-[#334155] text-[#F1F5F9] cursor-pointer"
              >
                Append
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportDirectoryEntries(pendingCsvImport, 'replace');
                  onNotify(`Replaced directory with ${pendingCsvImport.length} numbers`, 'success');
                  setPendingCsvImport(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
              >
                Replace All
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Directory Entry Modal */}
      <Modal
        open={dirModalOpen}
        title={editingDir ? 'Edit Transfer Number' : 'Add Transfer Number'}
        onClose={() => setDirModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={submitDir} className="space-y-4">
          <div>
            <label htmlFor="dir-name" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Name / Queue
            </label>
            <input
              id="dir-name"
              type="text"
              value={dirName}
              onChange={(e) => setDirName(e.target.value)}
              placeholder="e.g. Senior Escalations (T2)"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dir-number" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Number / Extension
              </label>
              <input
                id="dir-number"
                type="text"
                value={dirNumber}
                onChange={(e) => setDirNumber(e.target.value)}
                placeholder="e.g. 220 or 1300..."
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm font-mono text-[#F1F5F9] placeholder:text-[#475569]"
              />
            </div>

            <div>
              <label htmlFor="dir-dept" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Department
              </label>
              <input
                id="dir-dept"
                type="text"
                value={dirDept}
                onChange={(e) => setDirDept(e.target.value)}
                placeholder="e.g. Engineering"
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dir-notes" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Notes (Optional)
            </label>
            <input
              id="dir-notes"
              type="text"
              value={dirNotes}
              onChange={(e) => setDirNotes(e.target.value)}
              placeholder="e.g. Warm transfer with ticket ID"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </div>

          {dirError && <p className="text-xs text-rose-300">{dirError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={() => setDirModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              {editingDir ? 'Save Changes' : 'Add Number'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Bookmark Modal */}
      <Modal
        open={bmModalOpen}
        title={editingBm ? 'Edit Bookmark' : 'Add Tool Bookmark'}
        onClose={() => setBmModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={submitBookmark} className="space-y-4">
          <div>
            <label htmlFor="bm-title" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              Tool Title
            </label>
            <input
              id="bm-title"
              type="text"
              value={bmTitle}
              onChange={(e) => setBmTitle(e.target.value)}
              placeholder="e.g. Microsoft 365 Partner Center"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </div>

          <div>
            <label htmlFor="bm-url" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
              URL
            </label>
            <input
              id="bm-url"
              type="url"
              value={bmUrl}
              onChange={(e) => setBmUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-[#334155] focus:border-[#3B82F6] text-sm font-mono text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={bmIsCore}
              onChange={(e) => setBmIsCore(e.target.checked)}
              className="w-4 h-4 rounded border-[#334155] bg-[#0B1120] accent-[#3B82F6]"
            />
            <span>Include in “Launch Shift Core” batch</span>
          </label>

          {bmError && <p className="text-xs text-rose-300">{bmError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={() => setBmModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              {editingBm ? 'Save Changes' : 'Add Bookmark'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
