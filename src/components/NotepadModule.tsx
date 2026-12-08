'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { PersonalNote } from '@/types';
import { Camera, Lock, NotebookPen, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { ScanListModal } from './ScanListModal';
import type { ScannedNoteData } from '@/lib/list-scanner';

function formatNoteDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (sameDay(d, today)) return `Today, ${timeStr}`;
  if (sameDay(d, yesterday)) return `Yesterday, ${timeStr}`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

export function NotepadModule() {
  const { personalNotes, addPersonalNote, updatePersonalNote, deletePersonalNote } = useSynk();

  const [searchQuery, setSearchQuery] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [editingNote, setEditingNote] = useState<PersonalNote | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [scanTarget, setScanTarget] = useState<'new' | 'editor' | null>(null);

  const sortedNotes = [...personalNotes]
    .filter((n) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const openNewNote = () => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setIsPinned(false);
    setFormError(null);
    setShowEditor(true);
  };

  const openEditNote = (note: PersonalNote) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setIsPinned(note.is_pinned);
    setFormError(null);
    setShowEditor(true);
  };

  const closeEditor = () => {
    setShowEditor(false);
    setEditingNote(null);
    setFormError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) {
      setFormError('Write a title or some text before saving.');
      return;
    }

    if (editingNote) {
      updatePersonalNote(editingNote.id, {
        title: title.trim(),
        content: content.trim(),
        is_pinned: isPinned,
      });
      closeEditor();
      return;
    }

    const res = addPersonalNote(title, content, isPinned);
    if (!res.success) {
      setFormError(res.message || 'Could not save your note.');
      return;
    }
    closeEditor();
  };

  const handleDelete = (note: PersonalNote) => {
    const label = note.title || 'this note';
    if (confirm(`Delete "${label}"?`)) {
      deletePersonalNote(note.id);
      if (editingNote?.id === note.id) closeEditor();
    }
  };

  const handleImportScannedNote = (scanned: ScannedNoteData) => {
    if (scanTarget === 'editor') {
      if (!title.trim() && scanned.title) {
        setTitle(scanned.title);
      }
      if (scanned.content) {
        setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${scanned.content}` : scanned.content));
      }
      return;
    }

    addPersonalNote(scanned.title || 'Scanned Note', scanned.content, false);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">My Notepad</h2>
          <p className="text-xs text-[#7E8695] mt-0.5 flex items-center gap-1">
            <Lock className="w-3 h-3 text-[#00BA88]" />
            <span>Private to only you</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setScanTarget('new')}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-[#111315] text-xs font-bold border border-black/[0.06] hover:bg-[#F4F6F8] active:scale-95 transition-transform"
            title="Scan handwritten note"
          >
            <Camera className="w-3.5 h-3.5 stroke-[2.2] text-[#00BA88]" />
            <span>Scan</span>
          </button>

          <button
            onClick={openNewNote}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>New Note</span>
          </button>
        </div>
      </div>

      {/* Private Reassurance Banner */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-black/[0.03] shadow-xs flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4 stroke-[2.2]" />
        </div>
        <p className="text-[11px] text-[#555A64] leading-snug">
          Your notes stay strictly under your personal account. Partners and friends in shared spaces can never view them.
        </p>
      </div>

      {/* Search (shown when 3+ notes exist) */}
      {personalNotes.length >= 3 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#A3AAB8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your private notes..."
            className="w-full bg-white rounded-2xl pl-10 pr-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] border border-black/[0.04] shadow-xs focus:outline-none"
          />
        </div>
      )}

      {/* Notes List */}
      <div className="space-y-3">
        {sortedNotes.length === 0 ? (
          <div className="text-center py-12 px-5 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <NotebookPen className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">
                {searchQuery.trim() ? 'No matching notes' : 'Your private notepad is empty'}
              </p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto leading-relaxed">
                {searchQuery.trim()
                  ? 'Try a different search word.'
                  : 'Save personal reminders, thoughts, gift ideas, or daily notes that only you can read.'}
              </p>
            </div>
            {!searchQuery.trim() && (
              <button
                onClick={openNewNote}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Write First Note</span>
              </button>
            )}
          </div>
        ) : (
          sortedNotes.map((note) => (
            <div
              key={note.id}
              onClick={() => openEditNote(note)}
              className="bg-white rounded-[24px] p-4 shadow-card border border-black/[0.03] space-y-2 cursor-pointer hover:border-black/[0.08] active:scale-[0.99] transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {note.is_pinned && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] shrink-0">
                        <Pin className="w-2.5 h-2.5" />
                        <span>Pinned</span>
                      </span>
                    )}
                    <h3 className="text-sm font-extrabold text-[#111315] tracking-tight truncate">
                      {note.title || 'Untitled Note'}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updatePersonalNote(note.id, { is_pinned: !note.is_pinned });
                  }}
                  className={`p-1.5 rounded-full transition-colors shrink-0 ${
                    note.is_pinned
                      ? 'text-[#00BA88] bg-[#E6F8F3]'
                      : 'text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8]'
                  }`}
                  title={note.is_pinned ? 'Unpin note' : 'Pin note'}
                  aria-label={note.is_pinned ? 'Unpin note' : 'Pin note'}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
              </div>

              {note.content && (
                <p className="text-xs text-[#555A64] leading-relaxed line-clamp-3 whitespace-pre-wrap">
                  {note.content}
                </p>
              )}

              <div className="flex items-center justify-between pt-1 text-[10px] text-[#A3AAB8] font-medium">
                <span>Updated {formatNoteDate(note.updated_at)}</span>
                <span className="flex items-center gap-1 text-[#7E8695]">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Only you</span>
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* CREATE / EDIT NOTE SHEET */}
      {showEditor && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={closeEditor} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-[#111315]">
                  {editingNote ? 'Edit Private Note' : 'New Private Note'}
                </h3>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88]">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Private</span>
                </span>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="p-1 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Title (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Gift Ideas, Daily Reflection"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs font-semibold text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-[#7E8695]">
                    Note
                  </label>
                  <button
                    type="button"
                    onClick={() => setScanTarget('editor')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F8F3] text-[#00BA88] text-[10px] font-extrabold active:scale-95 transition-transform"
                  >
                    <Camera className="w-3 h-3 stroke-[2.4]" />
                    <span>Scan page</span>
                  </button>
                </div>
                <textarea
                  rows={7}
                  placeholder="Write anything you want to keep private..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  maxLength={20000}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none leading-relaxed resize-y"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#555A64] cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded border-[#EAECEF] text-[#00BA88] focus:ring-0"
                />
                <span>Pin this note to the top</span>
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
                >
                  {editingNote ? 'Save Changes' : 'Save Note'}
                </button>
                {editingNote && (
                  <button
                    type="button"
                    onClick={() => handleDelete(editingNote)}
                    className="p-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] active:scale-95 transition-transform"
                    title="Delete note"
                    aria-label="Delete note"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      <ScanListModal
        isOpen={scanTarget !== null}
        mode="notes"
        targetLabel="My Notepad"
        actionButtonLabel={scanTarget === 'editor' ? 'Insert into Note' : 'Save to Notepad'}
        onClose={() => setScanTarget(null)}
        onImportNote={handleImportScannedNote}
      />
    </div>
  );
}
