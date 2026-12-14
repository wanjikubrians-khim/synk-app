'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { RestockCategory } from '@/types';
import { useSynk } from '@/lib/store';
import {
  applyLearnedCorrection,
  buildScanHints,
  learnFromEdits,
  loadScanMemory,
  saveScanMemory,
} from '@/lib/scan-memory';
import {
  scanHandwrittenList,
  type ScanMode,
  type ScannedListItem,
  type ScannedMealItem,
  type ScannedNoteData,
} from '@/lib/list-scanner';

interface ScanListModalProps {
  isOpen: boolean;
  mode: ScanMode;
  targetLabel: string;
  currency?: string;
  weekStartIso?: string;
  actionButtonLabel?: string;
  onClose: () => void;
  onImportItems?: (items: ScannedListItem[]) => void;
  onImportMeals?: (meals: ScannedMealItem[]) => void;
  onImportNote?: (note: ScannedNoteData) => void;
}

const RESTOCK_CATEGORY_OPTIONS: { value: RestockCategory; label: string }[] = [
  { value: 'produce', label: 'Produce' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'pantry', label: 'Pantry' },
  { value: 'household', label: 'Household' },
  { value: 'snacks', label: 'Snacks' },
  { value: 'personal', label: 'Personal' },
];

const MEAL_SLOT_OPTIONS: { value: string; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'brunch', label: 'Brunch' },
  { value: 'buffer', label: 'Midday Buffer' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'supper', label: 'Supper' },
  { value: 'snack', label: 'Snack' },
  { value: 'pre-shift', label: 'Pre-Shift' },
  { value: 'mid-shift', label: 'Mid-Shift' },
  { value: 'night buffer', label: 'Night Buffer' },
  { value: 'post-shift', label: 'Post-Shift' },
  { value: 'wake-up', label: 'Wake-Up' },
  { value: 'prep', label: 'Prep' },
];

function getTodayIsoLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ScanListModal({
  isOpen,
  mode,
  targetLabel,
  currency = 'KSh',
  weekStartIso,
  actionButtonLabel,
  onClose,
  onImportItems,
  onImportMeals,
  onImportNote,
}: ScanListModalProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const appendModeRef = useRef(false);
  // What the scanner originally read for each row, so fixes can be learned on import
  const scannedTitlesRef = useRef<Map<string, string>>(new Map());
  const { quickShoppingItems, restockItems, budgetItems, mealPlans } = useSynk();

  const [step, setStep] = useState<'pick' | 'scanning' | 'review'>('pick');
  const [progressStage, setProgressStage] = useState('Preparing photo...');
  const [progressPct, setProgressPct] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [showExpandedPhoto, setShowExpandedPhoto] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [engineUsed, setEngineUsed] = useState<'vision-ai' | 'local-ocr' | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [items, setItems] = useState<ScannedListItem[]>([]);
  const [meals, setMeals] = useState<ScannedMealItem[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const modalHeading =
    mode === 'meals'
      ? 'Scan Meal Timetable'
      : mode === 'notes'
        ? 'Scan Handwritten Note'
        : 'Scan Handwritten List';

  const modalSubheading =
    mode === 'meals'
      ? `Import meals straight into ${targetLabel}`
      : mode === 'notes'
        ? `Import handwriting straight into ${targetLabel}`
        : `Import items straight into ${targetLabel}`;

  const resetModal = () => {
    setStep('pick');
    setProgressStage('Preparing photo...');
    setProgressPct(0);
    setPreviewUrl(null);
    setLastFile(null);
    setShowExpandedPhoto(false);
    setRotationDeg(0);
    setEngineUsed(null);
    setFallbackReason(null);
    setItems([]);
    setMeals([]);
    setNoteTitle('');
    setNoteContent('');
    setErrorMsg(null);
    appendModeRef.current = false;
    scannedTitlesRef.current = new Map();
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const runScanOnFile = async (file: File, nextRotation: number, shouldAppend: boolean) => {
    setErrorMsg(null);
    setFallbackReason(null);
    setShowExpandedPhoto(false);
    setStep('scanning');
    setProgressStage('Preparing photo...');
    setProgressPct(10);

    const memory = loadScanMemory();
    const knownTitles =
      mode === 'meals'
        ? mealPlans.map((m) => m.title)
        : mode === 'notes'
          ? []
          : [
              ...quickShoppingItems.map((i) => i.title),
              ...restockItems.map((i) => i.name),
              ...budgetItems.map((i) => i.title),
            ];
    const hints = buildScanHints(knownTitles, memory);

    try {
      const result = await scanHandwrittenList(
        file,
        mode,
        (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(pct);
        },
        { weekStartIso, rotateDegrees: nextRotation, hints }
      );
      if (!shouldAppend) scannedTitlesRef.current = new Map();
      const withLearnedFixes = <T extends { id: string; title: string }>(rows: T[]): T[] =>
        rows.map((row) => {
          scannedTitlesRef.current.set(row.id, row.title);
          const fixed = applyLearnedCorrection(row.title, memory);
          return fixed === row.title ? row : { ...row, title: fixed };
        });
      setPreviewUrl(result.previewUrl);
      setEngineUsed(result.engine);
      setFallbackReason(result.fallbackReason || null);

      if (mode === 'meals') {
        const nextMeals = withLearnedFixes(result.meals || []);
        setMeals((prev) => (shouldAppend ? [...prev, ...nextMeals] : nextMeals));
      } else if (mode === 'notes') {
        if (result.note) {
          if (shouldAppend) {
            if (!noteTitle.trim() && result.note.title) setNoteTitle(result.note.title);
            if (result.note.content) {
              setNoteContent((prev) =>
                prev.trim() ? `${prev.trim()}\n\n${result.note!.content}` : result.note!.content
              );
            }
          } else {
            setNoteTitle(result.note.title);
            setNoteContent(result.note.content);
          }
        }
      } else {
        const nextItems = withLearnedFixes(result.items || []);
        setItems((prev) => (shouldAppend ? [...prev, ...nextItems] : nextItems));
      }

      setStep('review');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not read that photo. Please try a clearer image.'
      );
      setStep(shouldAppend ? 'review' : 'pick');
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const shouldAppend = appendModeRef.current;
    appendModeRef.current = false;
    setLastFile(file);
    setRotationDeg(0);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    await runScanOnFile(file, 0, shouldAppend);
  };

  const handleRotateRescan = async () => {
    if (!lastFile) return;
    const nextRot = (rotationDeg + 90) % 360;
    setRotationDeg(nextRot);
    await runScanOnFile(lastFile, nextRot, false);
  };

  const triggerScanAnotherPage = () => {
    appendModeRef.current = true;
    cameraInputRef.current?.click();
  };

  // List item helpers
  const updateItem = (id: string, patch: Partial<ScannedListItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addBlankRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `manual-${prev.length}-${Math.random().toString(36).slice(2, 7)}`,
        title: '',
        quantity: '',
        unit_cost: 0,
        numeric_qty: 1,
        category: 'pantry',
        selected: true,
      },
    ]);
  };

  // Meal helpers
  const updateMeal = (id: string, patch: Partial<ScannedMealItem>) => {
    setMeals((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const removeMeal = (id: string) => {
    setMeals((prev) => prev.filter((m) => m.id !== id));
  };

  const addBlankMeal = () => {
    setMeals((prev) => [
      ...prev,
      {
        id: `manual-meal-${prev.length}-${Math.random().toString(36).slice(2, 7)}`,
        plan_date: weekStartIso || getTodayIsoLocal(),
        meal_type: 'supper',
        title: '',
        notes: '',
        is_leftover: false,
        is_eating_out: false,
        selected: true,
      },
    ]);
  };

  const selectedItems = items.filter((i) => i.selected && i.title.trim().length > 0);
  const selectedMeals = meals.filter((m) => m.selected && m.title.trim().length > 0);
  const canSaveNote = noteTitle.trim().length > 0 || noteContent.trim().length > 0;

  const scannedBudgetTotal =
    mode === 'budget'
      ? selectedItems.reduce(
          (sum, i) => sum + (Number(i.unit_cost) || 0) * Math.max(0.01, Number(i.numeric_qty) || 1),
          0
        )
      : 0;

  const rememberFixes = (rows: Array<{ id: string; title: string }>) => {
    const edits = rows
      .map((row) => ({ scanned: scannedTitlesRef.current.get(row.id) || '', final: row.title.trim() }))
      .filter((e) => e.scanned && e.scanned.trim() !== e.final);
    if (edits.length === 0) return;
    saveScanMemory(learnFromEdits(loadScanMemory(), edits));
  };

  const handleConfirmImport = () => {
    if (mode === 'meals') {
      if (selectedMeals.length === 0 || !onImportMeals) return;
      rememberFixes(selectedMeals);
      onImportMeals(
        selectedMeals.map((m) => ({
          ...m,
          title: m.title.trim(),
          notes: m.notes.trim(),
          plan_date: m.plan_date || weekStartIso || getTodayIsoLocal(),
        }))
      );
      handleClose();
      return;
    }

    if (mode === 'notes') {
      if (!canSaveNote || !onImportNote) return;
      onImportNote({
        title: noteTitle.trim(),
        content: noteContent.trim(),
      });
      handleClose();
      return;
    }

    if (selectedItems.length === 0 || !onImportItems) return;
    rememberFixes(selectedItems);
    onImportItems(
      selectedItems.map((i) => ({
        ...i,
        title: i.title.trim(),
        quantity: i.quantity.trim(),
        unit_cost: Math.max(0, Number(i.unit_cost) || 0),
        numeric_qty: Math.max(0.01, Number(i.numeric_qty) || 1),
      }))
    );
    handleClose();
  };

  const detectedSummary =
    mode === 'meals'
      ? `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} detected`
      : mode === 'notes'
        ? canSaveNote
          ? 'Note extracted'
          : 'No text detected'
        : `${items.length} ${items.length === 1 ? 'item' : 'items'} detected`;

  return (
    <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
        <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />

        {/* Hidden file inputs for Camera & Gallery */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#111315] truncate">
              {modalHeading}
            </h3>
            <p className="text-xs text-[#7E8695] truncate">
              {modalSubheading}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8] shrink-0"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/25 text-[#D32F2F] text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#FF3B69] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: Pick or Capture Photo */}
        {step === 'pick' && (
          <div className="space-y-3 pt-1">
            <div className="rounded-[24px] bg-[#F9FAFB] border border-dashed border-[#D6DBE3] p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6 stroke-[2]" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#111315]">
                  {mode === 'meals'
                    ? 'Snap a written menu or timetable'
                    : mode === 'notes'
                      ? 'Snap a notebook page or written note'
                      : 'Snap a paper list or pick a photo'}
                </p>
                <p className="text-xs text-[#7E8695] leading-relaxed">
                  {mode === 'budget'
                    ? 'Reads handwritten item names, quantities, and prices into your budget calculator.'
                    : mode === 'restock'
                      ? 'Reads items and auto-sorts them into Produce, Fridge, Pantry, Snacks, Personal, and Household.'
                      : mode === 'meals'
                        ? 'Reads days, meal slots (Breakfast, Lunch, Supper), and dishes right into your weekly timetable.'
                        : mode === 'notes'
                          ? 'Reads handwritten pages and turns them into a private editable note.'
                          : 'Reads handwritten notes and turns every line into a checkable shopping item.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="py-3.5 px-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform shadow-md"
              >
                <Camera className="w-4 h-4 stroke-[2.2]" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="py-3.5 px-4 rounded-full bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#111315] text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform"
              >
                <ImageIcon className="w-4 h-4 stroke-[2.2] text-[#00BA88]" />
                <span>Choose Photo</span>
              </button>
            </div>

            <p className="text-[11px] text-[#A3AAB8] text-center">
              Tip: Place the page flat in bright light for the cleanest reading.
            </p>
          </div>
        )}

        {/* STEP 2: Scanning Progress */}
        {step === 'scanning' && (
          <div className="py-6 px-3 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center mx-auto">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-extrabold text-[#111315]">{progressStage}</p>
              <div className="w-full h-2 rounded-full bg-[#F4F6F8] overflow-hidden max-w-xs mx-auto">
                <div
                  className="h-full bg-[#00BA88] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#7E8695]">
              You can review and edit everything before saving.
            </p>
          </div>
        )}

        {/* STEP 3: Review & Edit Extracted Content */}
        {step === 'review' && (
          <div className="space-y-3">
            {/* Preview bar + Rotate + Retake */}
            <div className="p-2.5 rounded-2xl bg-[#F9FAFB] border border-black/[0.03] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => setShowExpandedPhoto((v) => !v)}
                      className="relative w-11 h-11 rounded-xl overflow-hidden border border-black/[0.08] shrink-0 active:scale-95 transition-transform"
                      title={showExpandedPhoto ? 'Hide photo' : 'Tap to zoom photo'}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Scanned page preview"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-black/65 text-white flex items-center justify-center">
                        <ZoomIn className="w-2.5 h-2.5" />
                      </span>
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold text-[#111315]">
                        {detectedSummary}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                          engineUsed === 'vision-ai'
                            ? 'bg-[#E6F8F3] text-[#00BA88]'
                            : 'bg-[#FFF7E6] text-[#B26A00]'
                        }`}
                      >
                        {engineUsed === 'vision-ai' ? 'Smart Vision' : 'On-device OCR'}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#7E8695] mt-0.5">
                      {previewUrl ? 'Tap photo to zoom · ' : ''}
                      {mode === 'notes' ? 'Edit before saving' : 'Tap any line to edit'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {lastFile && (
                    <button
                      type="button"
                      onClick={() => void handleRotateRescan()}
                      className="p-1.5 rounded-full bg-white border border-black/[0.06] text-[#555A64] hover:text-[#111315] active:scale-95"
                      title="Rotate 90 degrees and re-scan"
                      aria-label="Rotate photo and re-scan"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetModal}
                    className="px-2.5 py-1.5 rounded-full bg-white border border-black/[0.06] text-[11px] font-bold text-[#555A64] hover:text-[#111315] inline-flex items-center gap-1 shrink-0 active:scale-95"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retake</span>
                  </button>
                </div>
              </div>

              {showExpandedPhoto && previewUrl && (
                <div className="rounded-xl overflow-hidden border border-black/[0.08] bg-black/5 max-h-[38dvh] overflow-y-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Full scanned photo"
                    className="w-full h-auto block"
                  />
                </div>
              )}
            </div>

            {/* Transparent diagnostic notice if Smart Vision fell back to basic On-device OCR */}
            {engineUsed === 'local-ocr' && fallbackReason && (
              <div className="p-2.5 rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-[11px] text-[#78350F] leading-snug flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-extrabold">Used basic on-device OCR: </span>
                  <span>{fallbackReason}</span>
                </div>
              </div>
            )}

            {/* REVIEW UI: NOTES MODE */}
            {mode === 'notes' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Note Title
                  </label>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Title (optional)"
                    maxLength={200}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Scanned Text
                  </label>
                  <textarea
                    rows={7}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="No handwriting detected yet. You can type or retake the photo."
                    maxLength={20000}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none leading-relaxed resize-y"
                  />
                </div>

                <button
                  type="button"
                  onClick={triggerScanAnotherPage}
                  className="w-full py-2 rounded-2xl bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#555A64] text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-98"
                >
                  <Camera className="w-3.5 h-3.5 text-[#00BA88] stroke-[2.3]" />
                  <span>Scan another page</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={!canSaveNote}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg disabled:opacity-40 disabled:pointer-events-none"
                >
                  {actionButtonLabel || `Save to ${targetLabel}`}
                </button>
              </div>
            )}

            {/* REVIEW UI: MEALS MODE */}
            {mode === 'meals' && (
              <>
                {meals.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-center space-y-2">
                    <p className="text-xs font-extrabold text-[#92400E]">
                      No meals were detected
                    </p>
                    <p className="text-[11px] text-[#78350F] leading-relaxed">
                      Try retaking in brighter light closer to the handwriting, or add meals manually below.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[42dvh] overflow-y-auto pr-0.5">
                    {meals.map((meal) => (
                      <div
                        key={meal.id}
                        className={`p-2.5 rounded-2xl border transition-colors space-y-2 ${
                          meal.selected
                            ? 'bg-[#FAFAFB] border-black/[0.04]'
                            : 'bg-white border-black/[0.03] opacity-55'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateMeal(meal.id, { selected: !meal.selected })}
                            aria-label={meal.selected ? 'Uncheck meal' : 'Check meal'}
                            className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              meal.selected
                                ? 'bg-[#00BA88] text-white'
                                : 'bg-white border-2 border-[#D6DBE3]'
                            }`}
                          >
                            {meal.selected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>

                          <input
                            type="text"
                            value={meal.title}
                            onChange={(e) => updateMeal(meal.id, { title: e.target.value })}
                            placeholder="Dish / meal name"
                            maxLength={120}
                            className="flex-1 min-w-0 bg-white border border-black/[0.05] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#111315] focus:outline-none focus:border-[#00BA88]"
                          />

                          <button
                            type="button"
                            onClick={() => removeMeal(meal.id)}
                            className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#FF3B69] shrink-0"
                            aria-label="Remove meal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="pl-7 grid grid-cols-2 gap-1.5">
                          <input
                            type="date"
                            value={meal.plan_date}
                            onChange={(e) => updateMeal(meal.id, { plan_date: e.target.value })}
                            className="bg-white border border-black/[0.04] rounded-xl px-2 py-1 text-[11px] font-medium text-[#555A64] focus:outline-none"
                          />
                          <select
                            value={meal.meal_type}
                            onChange={(e) => updateMeal(meal.id, { meal_type: e.target.value })}
                            className="bg-white border border-black/[0.04] rounded-xl px-2 py-1 text-[11px] font-semibold text-[#555A64] focus:outline-none"
                          >
                            {MEAL_SLOT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={addBlankMeal}
                    className="py-2 rounded-2xl bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#555A64] text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-98"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add meal</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerScanAnotherPage}
                    className="py-2 rounded-2xl bg-[#E6F8F3] hover:bg-[#d5f5eb] text-[#00BA88] text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-98"
                  >
                    <Camera className="w-3.5 h-3.5 stroke-[2.3]" />
                    <span>Scan next page</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={selectedMeals.length === 0}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg disabled:opacity-40 disabled:pointer-events-none"
                >
                  Add {selectedMeals.length} {selectedMeals.length === 1 ? 'Meal' : 'Meals'} to {targetLabel}
                </button>
              </>
            )}

            {/* REVIEW UI: SHOPPING / RESTOCK / BUDGET MODES */}
            {mode !== 'meals' && mode !== 'notes' && (
              <>
                {items.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-center space-y-2">
                    <p className="text-xs font-extrabold text-[#92400E]">
                      No clear list lines were detected
                    </p>
                    <p className="text-[11px] text-[#78350F] leading-relaxed">
                      Try retaking in brighter light closer to the handwriting, or add items manually below.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[42dvh] overflow-y-auto pr-0.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-2xl border transition-colors space-y-2 ${
                          item.selected
                            ? 'bg-[#FAFAFB] border-black/[0.04]'
                            : 'bg-white border-black/[0.03] opacity-55'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateItem(item.id, { selected: !item.selected })}
                            aria-label={item.selected ? 'Uncheck item' : 'Check item'}
                            className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              item.selected
                                ? 'bg-[#00BA88] text-white'
                                : 'bg-white border-2 border-[#D6DBE3]'
                            }`}
                          >
                            {item.selected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>

                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => updateItem(item.id, { title: e.target.value })}
                            placeholder="Item name"
                            maxLength={120}
                            className="flex-1 min-w-0 bg-white border border-black/[0.05] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#111315] focus:outline-none focus:border-[#00BA88]"
                          />

                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#FF3B69] shrink-0"
                            aria-label="Remove line"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {mode === 'shopping' && (
                          <div className="pl-7">
                            <input
                              type="text"
                              value={item.quantity}
                              onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                              placeholder="Qty (optional, e.g. 2kg)"
                              maxLength={40}
                              className="w-full bg-white border border-black/[0.04] rounded-xl px-2.5 py-1 text-[11px] text-[#555A64] placeholder-[#A3AAB8] focus:outline-none"
                            />
                          </div>
                        )}

                        {mode === 'restock' && (
                          <div className="pl-7 grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={item.quantity}
                              onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                              placeholder="Qty (e.g. 2kg)"
                              maxLength={40}
                              className="bg-white border border-black/[0.04] rounded-xl px-2.5 py-1 text-[11px] text-[#555A64] placeholder-[#A3AAB8] focus:outline-none"
                            />
                            <select
                              value={item.category}
                              onChange={(e) =>
                                updateItem(item.id, { category: e.target.value as RestockCategory })
                              }
                              className="bg-white border border-black/[0.04] rounded-xl px-2 py-1 text-[11px] font-semibold text-[#555A64] focus:outline-none"
                            >
                              {RESTOCK_CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {mode === 'budget' && (
                          <div className="pl-7 flex items-center gap-1.5">
                            <div className="flex-1 bg-white border border-black/[0.04] rounded-xl px-2.5 py-1 flex items-center gap-1">
                              <span className="text-[10px] font-bold text-[#7E8695]">{currency}</span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="any"
                                value={item.unit_cost > 0 ? item.unit_cost : ''}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    unit_cost: Math.max(0, parseFloat(e.target.value) || 0),
                                  })
                                }
                                placeholder="Cost"
                                className="w-full min-w-0 bg-transparent text-[11px] font-bold text-[#111315] focus:outline-none tabular-nums"
                              />
                            </div>
                            <div className="w-20 bg-white border border-black/[0.04] rounded-xl px-2 py-1 flex items-center gap-1 shrink-0">
                              <span className="text-[10px] font-bold text-[#7E8695]">x</span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="any"
                                value={item.numeric_qty}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    numeric_qty: Math.max(0.01, parseFloat(e.target.value) || 1),
                                  })
                                }
                                aria-label="Quantity"
                                className="w-full min-w-0 bg-transparent text-[11px] font-bold text-[#111315] text-center focus:outline-none tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={addBlankRow}
                    className="py-2 rounded-2xl bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#555A64] text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-98"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add item</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerScanAnotherPage}
                    className="py-2 rounded-2xl bg-[#E6F8F3] hover:bg-[#d5f5eb] text-[#00BA88] text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-98"
                  >
                    <Camera className="w-3.5 h-3.5 stroke-[2.3]" />
                    <span>Scan next page</span>
                  </button>
                </div>

                {mode === 'budget' && scannedBudgetTotal > 0 && (
                  <div className="px-3.5 py-2 rounded-2xl bg-[#F9FAFB] flex items-center justify-between text-xs">
                    <span className="font-bold text-[#7E8695]">Scanned subtotal</span>
                    <span className="font-extrabold text-[#111315] tabular-nums">
                      {currency} {scannedBudgetTotal.toLocaleString()}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={selectedItems.length === 0}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg disabled:opacity-40 disabled:pointer-events-none"
                >
                  Add {selectedItems.length} {selectedItems.length === 1 ? 'Item' : 'Items'} to {targetLabel}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
