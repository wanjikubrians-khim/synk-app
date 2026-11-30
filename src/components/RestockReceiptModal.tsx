'use client';

import React, { useState } from 'react';
import { RestockItem } from '@/types';
import { 
  Printer, 
  Download, 
  X, 
  Check 
} from 'lucide-react';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { createWhatsAppShareUrl, formatRestockWhatsAppMessage } from '@/lib/whatsapp';

interface RestockReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: RestockItem[];
  spaceName: string;
  spaces?: { id: string; name: string; space_type: string }[];
  selectedSpaceId?: string;
  onSelectSpace?: (spaceId: string) => void;
}

export function RestockReceiptModal({
  isOpen,
  onClose,
  items,
  spaceName,
  spaces,
  selectedSpaceId,
  onSelectSpace,
}: RestockReceiptModalProps) {
  const [filterMode, setFilterMode] = useState<'needed' | 'all'>('needed');
  const [downloading, setDownloading] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const receiptNumber = React.useMemo(() => {
    let hash = 5381;
    for (let i = 0; i < spaceName.length; i++) hash = ((hash << 5) + hash) + spaceName.charCodeAt(i);
    for (const item of items) {
      for (let i = 0; i < item.name.length; i++) hash = ((hash << 5) + hash) + item.name.charCodeAt(i);
    }
    return Math.abs((hash % 900000) + 100000).toString();
  }, [items, spaceName]);

  // Filter items based on selected mode
  const displayedItems = filterMode === 'needed'
    ? items.filter((i) => i.is_low && !i.is_completed)
    : items;

  const lowCount = items.filter((i) => i.is_low && !i.is_completed).length;

  const currentDateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const currentTimeStr = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (!isOpen) return null;

  // ==========================================
  // High-Resolution 2x Canvas PNG Generator
  // ==========================================
  const generateReceiptImage = async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const scale = 2; // Retina sharpness
      const width = 480 * scale;
      const rowHeight = 36 * scale;
      const baseHeaderHeight = 220 * scale;
      const footerHeight = 200 * scale;
      const contentHeight = Math.max(1, displayedItems.length) * rowHeight;
      const height = baseHeaderHeight + contentHeight + footerHeight;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      // Background Paper (Warm thermal receipt paper)
      ctx.fillStyle = '#FAF9F6';
      ctx.fillRect(0, 0, width, height);

      // Subtle paper border
      ctx.strokeStyle = '#E8E6DF';
      ctx.lineWidth = 2 * scale;
      ctx.strokeRect(0, 0, width, height - 12 * scale);

      // Draw Zigzag Teeth at the bottom
      const toothWidth = 14 * scale;
      const toothHeight = 10 * scale;
      const bottomY = height - toothHeight;
      ctx.fillStyle = '#FAF9F6';
      ctx.beginPath();
      ctx.moveTo(0, bottomY);
      for (let x = 0; x < width; x += toothWidth) {
        ctx.lineTo(x + toothWidth / 2, height);
        ctx.lineTo(x + toothWidth, bottomY);
      }
      ctx.lineTo(width, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      // Top Header
      ctx.fillStyle = '#111315';
      ctx.textAlign = 'center';

      // Brand Title
      ctx.font = `bold ${20 * scale}px "Courier New", Courier, monospace`;
      ctx.fillText('* SYNK SHOPPING RECEIPT *', width / 2, 45 * scale);

      ctx.font = `600 ${12 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#555A64';
      ctx.fillText(spaceName.toUpperCase(), width / 2, 70 * scale);

      ctx.font = `500 ${11 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#7E8695';
      ctx.fillText(`${currentDateStr} • ${currentTimeStr}`, width / 2, 92 * scale);
      ctx.fillText(`ORDER #${receiptNumber} • CASHIER: YOU`, width / 2, 112 * scale);

      // Dashed divider line
      ctx.font = `500 ${11 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#B0B5BD';
      ctx.fillText('------------------------------------------------', width / 2, 135 * scale);

      // Column Header
      ctx.textAlign = 'left';
      ctx.font = `bold ${11 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#111315';
      ctx.fillText('QTY', 30 * scale, 158 * scale);
      ctx.fillText('ITEM', 85 * scale, 158 * scale);
      ctx.textAlign = 'right';
      ctx.fillText('CAT', width - 30 * scale, 158 * scale);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#B0B5BD';
      ctx.fillText('------------------------------------------------', width / 2, 178 * scale);

      // Item Rows
      let currentY = 205 * scale;
      if (displayedItems.length === 0) {
        ctx.textAlign = 'center';
        ctx.font = `italic ${13 * scale}px "Courier New", Courier, monospace`;
        ctx.fillStyle = '#7E8695';
        ctx.fillText('ALL ITEMS FULLY STOCKED!', width / 2, currentY + 15 * scale);
        currentY += 40 * scale;
      } else {
        displayedItems.forEach((item) => {
          ctx.textAlign = 'left';
          // Checkbox box
          ctx.strokeStyle = '#111315';
          ctx.lineWidth = 1.5 * scale;
          ctx.strokeRect(30 * scale, currentY - 10 * scale, 12 * scale, 12 * scale);

          // Qty
          ctx.font = `bold ${12 * scale}px "Courier New", Courier, monospace`;
          ctx.fillStyle = '#111315';
          ctx.fillText(item.quantity || '1x', 52 * scale, currentY);

          // Item Name (truncated if too long)
          const maxNameLen = 22;
          const cleanName = item.name.length > maxNameLen 
            ? item.name.slice(0, maxNameLen) + '...' 
            : item.name;
          ctx.font = `600 ${12 * scale}px "Courier New", Courier, monospace`;
          ctx.fillText(cleanName.toUpperCase(), 105 * scale, currentY);

          // Category Badge
          ctx.textAlign = 'right';
          ctx.font = `500 ${10 * scale}px "Courier New", Courier, monospace`;
          ctx.fillStyle = '#555A64';
          ctx.fillText(`[${item.category.toUpperCase()}]`, width - 30 * scale, currentY);

          currentY += rowHeight;
        });
      }

      // Summary Divider
      ctx.textAlign = 'center';
      ctx.fillStyle = '#B0B5BD';
      ctx.fillText('------------------------------------------------', width / 2, currentY);
      currentY += 28 * scale;

      // Summary Stats
      ctx.textAlign = 'left';
      ctx.font = `bold ${13 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#111315';
      ctx.fillText('TOTAL ITEMS TO BUY:', 30 * scale, currentY);
      ctx.textAlign = 'right';
      ctx.fillText(`${displayedItems.length}`, width - 30 * scale, currentY);

      currentY += 24 * scale;
      ctx.textAlign = 'left';
      ctx.font = `500 ${11 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#7E8695';
      ctx.fillText('STATUS:', 30 * scale, currentY);
      ctx.textAlign = 'right';
      ctx.fillStyle = lowCount > 0 ? '#00BA88' : '#111315';
      ctx.fillText(lowCount > 0 ? 'RESTOCK NEEDED' : 'WELL STOCKED', width - 30 * scale, currentY);

      currentY += 22 * scale;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#B0B5BD';
      ctx.fillText('------------------------------------------------', width / 2, currentY);

      // Realistic Thermal Barcode Lines
      currentY += 24 * scale;
      const barcodeX = 50 * scale;
      const barcodeHeight = 36 * scale;
      ctx.fillStyle = '#111315';

      // Barcode pattern
      const barPattern = [3, 1, 2, 4, 1, 3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 4, 1, 3, 2, 1, 2, 3, 1, 4, 2];
      let barCurX = barcodeX;
      barPattern.forEach((w, idx) => {
        if (idx % 2 === 0) {
          ctx.fillRect(barCurX, currentY, w * 1.5 * scale, barcodeHeight);
        }
        barCurX += w * 2.2 * scale;
      });

      // Barcode digits
      currentY += barcodeHeight + 14 * scale;
      ctx.font = `500 ${10 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#7E8695';
      ctx.fillText(`* ${receiptNumber} 9 4 2 1 *`, width / 2, currentY);

      // Friendly Footer Message
      currentY += 22 * scale;
      ctx.font = `bold ${11 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#111315';
      ctx.fillText('THANK YOU FOR SHOPPING!', width / 2, currentY);

      currentY += 16 * scale;
      ctx.font = `500 ${10 * scale}px "Courier New", Courier, monospace`;
      ctx.fillStyle = '#7E8695';
      ctx.fillText('synk-app-gold.vercel.app', width / 2, currentY);

      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    });
  };

  // Download Receipt Image
  const handleDownloadImage = async () => {
    setDownloading(true);
    try {
      const blob = await generateReceiptImage();
      if (!blob) throw new Error('Could not generate receipt image');

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `synk-receipt-${spaceName.toLowerCase().replace(/\s+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert('Could not download image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  // Share Receipt on WhatsApp (File or Message)
  const handleShare = async () => {
    try {
      const blob = await generateReceiptImage();
      if (blob && navigator.canShare) {
        const file = new File([blob], `synk-shopping-list.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `${spaceName} Shopping Receipt`,
            text: `Here is our grocery shopping receipt from Synk!`,
          });
          setShareSuccess(true);
          setTimeout(() => setShareSuccess(false), 2500);
          return;
        }
      }
    } catch {
      // Fallback to text WhatsApp
    }

    // Direct WhatsApp fallback
    const text = formatRestockWhatsAppMessage(displayedItems, spaceName);
    window.open(createWhatsAppShareUrl(text), '_blank');
  };

  // Browser Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-md flex flex-col items-center justify-end sm:justify-center p-3 sm:p-5 overflow-y-auto">
      {/* Backdrop tap to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Main Container */}
      <div className="relative w-full max-w-sm sm:max-w-md mx-auto z-10 space-y-3 pb-8 sm:pb-0">
        
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-2 text-white">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#00BA88] animate-pulse" />
            <span className="text-xs font-bold tracking-tight">Receipt Ready to Print</span>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Pill: Items to Buy vs Full Pantry */}
        <div className="flex items-center bg-[#181A1D]/80 backdrop-blur-md p-1 rounded-full border border-white/10 mx-auto max-w-xs">
          <button
            type="button"
            onClick={() => setFilterMode('needed')}
            className={`flex-1 py-1.5 rounded-full text-xs font-bold transition-all ${
              filterMode === 'needed'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#8E95A0] hover:text-white'
            }`}
          >
            Needs Refill ({lowCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`flex-1 py-1.5 rounded-full text-xs font-bold transition-all ${
              filterMode === 'all'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#8E95A0] hover:text-white'
            }`}
          >
            All Items ({items.length})
          </button>
        </div>

        {spaces && spaces.length > 1 && onSelectSpace && (
          <div className="flex items-center justify-center gap-2 pt-1 text-center">
            <span className="text-[11px] font-bold text-white/70">Space:</span>
            <select
              value={selectedSpaceId}
              onChange={(e) => onSelectSpace(e.target.value)}
              className="bg-white/10 text-white border border-white/20 rounded-full px-3 py-1 text-xs font-semibold focus:outline-none"
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id} className="text-[#111315]">
                  {s.name} ({s.space_type})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* ======================================================== */}
        {/* PRINTER HOUSING & ANIMATED PAPER EMERGENCE               */}
        {/* ======================================================== */}
        <div className="relative pt-3">
          {/* Printer Slot Housing (TikTok / Figma sleek thermal device) */}
          <div className="w-56 h-3.5 bg-[#181A1D] rounded-full mx-auto shadow-2xl relative z-20 flex items-center justify-center border-t border-white/25">
            <div className="w-44 h-1 bg-[#050607] rounded-full shadow-inner" />
          </div>

          {/* Thermal Paper Receipt */}
          <div 
            id="printable-receipt"
            className="relative bg-[#FAF9F6] text-[#111315] rounded-t-lg shadow-2xl mx-auto -mt-1.5 p-5 sm:p-6 font-mono text-xs border border-[#E8E6DF] animate-in slide-in-from-top-4 duration-500 ease-out max-h-[55vh] overflow-y-auto selection:bg-[#00BA88]/30"
          >
            {/* Store / Receipt Header */}
            <div className="text-center space-y-1 pb-3">
              <div className="text-sm font-black tracking-widest text-[#111315]">
                *** SYNK SHOPPING ***
              </div>
              <div className="text-xs font-bold text-[#555A64]">
                {spaceName.toUpperCase()}
              </div>
              <div className="text-[11px] text-[#7E8695]">
                {currentDateStr} • {currentTimeStr}
              </div>
              <div className="text-[10px] text-[#A3AAB8]">
                RECEIPT #{receiptNumber}
              </div>
            </div>

            {/* Dashed Separator */}
            <div className="border-b border-dashed border-[#B0B5BD] my-2" />

            {/* Column Titles */}
            <div className="flex items-center justify-between text-[11px] font-bold text-[#111315] py-1">
              <div className="flex items-center gap-2">
                <span>[ ]</span>
                <span>QTY</span>
                <span>ITEM</span>
              </div>
              <span>CAT</span>
            </div>

            <div className="border-b border-dashed border-[#B0B5BD] my-1.5" />

            {/* Items List */}
            <div className="space-y-2 py-1">
              {displayedItems.length === 0 ? (
                <div className="text-center py-6 text-xs text-[#7E8695] italic">
                  All items are stocked up!
                </div>
              ) : (
                displayedItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span className="w-3.5 h-3.5 rounded border border-[#111315] flex items-center justify-center shrink-0">
                        {item.is_completed && <Check className="w-3 h-3 text-[#00BA88] stroke-[3]" />}
                      </span>
                      <span className="font-bold text-[#111315] shrink-0">
                        {item.quantity || '1x'}
                      </span>
                      <span className={`font-semibold truncate ${item.is_completed ? 'line-through text-[#A3AAB8]' : 'text-[#111315]'}`}>
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase text-[#7E8695] shrink-0">
                      [{item.category}]
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Summary Line */}
            <div className="border-b border-dashed border-[#B0B5BD] my-2.5" />

            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between font-bold text-[#111315]">
                <span>TOTAL ITEMS:</span>
                <span>{displayedItems.length}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#7E8695]">
                <span>STATUS:</span>
                <span className={lowCount > 0 ? 'text-[#00BA88] font-bold' : 'text-[#111315]'}>
                  {lowCount > 0 ? 'NEEDS REFILL' : 'WELL STOCKED'}
                </span>
              </div>
            </div>

            <div className="border-b border-dashed border-[#B0B5BD] my-2.5" />

            {/* Barcode graphic */}
            <div className="pt-2 text-center space-y-1">
              <div className="flex justify-center items-center gap-[2px] h-9 overflow-hidden opacity-90">
                {[3, 1, 2, 4, 1, 3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 4, 1, 3, 2].map((w, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${w * 1.5}px` }}
                    className={`h-full ${idx % 2 === 0 ? 'bg-[#111315]' : 'bg-transparent'}`}
                  />
                ))}
              </div>
              <div className="text-[10px] text-[#7E8695] tracking-wider">
                * {receiptNumber} 9 4 2 1 *
              </div>
            </div>

            {/* Footer Message */}
            <div className="text-center pt-3 pb-1 space-y-0.5">
              <div className="text-[11px] font-bold text-[#111315]">
                THANK YOU FOR SHOPPING!
              </div>
              <div className="text-[10px] text-[#7E8695]">
                synk-app-gold.vercel.app
              </div>
            </div>

            {/* Sawtooth / Zigzag Bottom Cut */}
            <div className="absolute -bottom-3 inset-x-0 h-3 overflow-hidden leading-none pointer-events-none">
              <svg 
                viewBox="0 0 120 10" 
                preserveAspectRatio="none" 
                className="w-full h-3 text-[#FAF9F6] fill-current"
              >
                <polygon points="0,0 5,10 10,0 15,10 20,0 25,10 30,0 35,10 40,0 45,10 50,0 55,10 60,0 65,10 70,0 75,10 80,0 85,10 90,0 95,10 100,0 105,10 110,0 115,10 120,0" />
              </svg>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* BOTTOM ACTION BUTTONS: SAVE IMAGE, SHARE, PRINT          */}
        {/* ======================================================== */}
        <div className="bg-white rounded-2xl p-3 shadow-card space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {/* Download PNG Button */}
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={downloading}
              className="w-full py-3 rounded-xl bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-sm disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#00BA88]" />
              <span>{downloading ? 'Saving Image...' : 'Save Image (PNG)'}</span>
            </button>

            {/* Send to WhatsApp / Share */}
            <button
              type="button"
              onClick={handleShare}
              className="w-full py-3 rounded-xl bg-[#E6F8F3] text-[#111315] hover:bg-[#d4f6eb] text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform"
            >
              <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
              <span>{shareSuccess ? 'Shared!' : 'Share to WhatsApp'}</span>
            </button>
          </div>

          {/* Quick Print Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="w-full py-2.5 rounded-xl bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-transform"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
        </div>

      </div>
    </div>
  );
}
