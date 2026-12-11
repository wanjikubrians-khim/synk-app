'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { RestockItem, RestockCategory } from '@/types';
import { 
  ShoppingBag, 
  Plus, 
  Trash2, 
  Check, 
  RotateCcw,
  CheckCircle2,
  ListChecks,
  Printer,
  Laugh,
  Smile,
  Meh,
  Frown,
  Edit3,
  Camera,
  X
} from 'lucide-react';
import { createWhatsAppShareUrl, formatRestockWhatsAppMessage } from '@/lib/whatsapp';
import { RestockReceiptModal } from './RestockReceiptModal';
import { QuickShoppingList } from './QuickShoppingList';
import { getHiddenPagesForSpace } from '@/lib/space-pages';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { ScanListModal } from './ScanListModal';
import type { ScannedListItem } from '@/lib/list-scanner';

const CATEGORIES: { key: RestockCategory; label: string }[] = [
  { key: 'produce', label: 'Produce' },
  { key: 'fridge', label: 'Fridge' },
  { key: 'pantry', label: 'Pantry' },
  { key: 'household', label: 'Household' },
  { key: 'snacks', label: 'Snacks' },
  { key: 'personal', label: 'Personal' },
];

interface RestockModuleProps {
  onOpenBudget?: (budgetId: string, spaceId?: string) => void;
  /** Quick List to open (e.g. from a plan) */
  initialQuickListName?: string | null;
  onClearInitialQuickList?: () => void;
}

export function RestockModule({
  onOpenBudget,
  initialQuickListName,
  onClearInitialQuickList,
}: RestockModuleProps = {}) {
  const { 
    restockItems, 
    quickShoppingItems,
    activeSpaceId, 
    activeSpace,
    spaces, 
    toggleRestockLow, 
    toggleRestockComplete, 
    updateRestockItem,
    deleteRestockItem, 
    addRestockItem 
  } = useSynk();

  const [shoppingModeChoice, setShoppingMode] = useState<'restock' | 'quick'>('quick');
  const [prevInitialQuickList, setPrevInitialQuickList] = useState<string | null>(null);
  if ((initialQuickListName || null) !== prevInitialQuickList) {
    setPrevInitialQuickList(initialQuickListName || null);
    if (initialQuickListName) setShoppingMode('quick');
  }
  const hiddenPages = getHiddenPagesForSpace(spaces, activeSpaceId);
  const quickHidden = hiddenPages.has('quick_lists');
  const restockHidden = hiddenPages.has('restock');
  const shoppingMode: 'restock' | 'quick' =
    quickHidden && !restockHidden ? 'restock' : restockHidden ? 'quick' : shoppingModeChoice;
  const showModeSwitcher = !quickHidden && !restockHidden;
  const [supermarketMode, setSupermarketMode] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RestockCategory>('produce');
  const [quantity, setQuantity] = useState('1');
  const [pickerSpaceId, setPickerSpaceId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [receiptSpaceId, setReceiptSpaceId] = useState<string>('');

  // Edit item state
  const [editingItem, setEditingItem] = useState<RestockItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<RestockCategory>('produce');
  const [editQuantity, setEditQuantity] = useState('1');

  const handleOpenEditItem = (item: RestockItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditQuantity(item.quantity || '1');
  };

  const handleSaveEditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editName.trim()) return;
    updateRestockItem(editingItem.id, {
      name: editName.trim(),
      category: editCategory,
      quantity: editQuantity.trim() || undefined,
    });
    setEditingItem(null);
  };

  // Active category helper
  const activeCategoryObj = CATEGORIES.find((c) => c.key === selectedCategory);
  const activeAddLabel = activeCategoryObj ? activeCategoryObj.label : 'Item';

  // Open add sheet automatically defaulting to active tab category
  const handleOpenAddSheet = () => {
    if (selectedCategory !== 'all') {
      setCategory(selectedCategory as RestockCategory);
    }
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(true);
  };

  // Switch tab and automatically align add form category
  const handleSelectTab = (catKey: string) => {
    setSelectedCategory(catKey);
    if (catKey !== 'all') {
      setCategory(catKey as RestockCategory);
    }
  };

  // Filtered items for current view
  const filteredItems = restockItems.filter((item) => {
    const spaceMatches = activeSpaceId === 'all' || item.space_id === activeSpaceId;
    const categoryMatches = selectedCategory === 'all' || item.category === selectedCategory;
    return spaceMatches && categoryMatches;
  });

  const lowStockItems = filteredItems.filter((i) => i.is_low && !i.is_completed);
  const regularItems = filteredItems.filter((i) => !i.is_low && !i.is_completed);
  const completedItems = filteredItems.filter((i) => i.is_completed);

  // ==========================================
  // Restock Health Status & Fun Animated State
  // ==========================================
  const allSpaceItems = restockItems.filter(
    (item) => activeSpaceId === 'all' || item.space_id === activeSpaceId
  );
  const totalItemsCount = allSpaceItems.length;
  const lowItemsCount = allSpaceItems.filter((i) => i.is_low && !i.is_completed).length;
  const stockedItemsCount = Math.max(0, totalItemsCount - lowItemsCount);
  const healthPercent = totalItemsCount === 0 
    ? 100 
    : Math.round((stockedItemsCount / totalItemsCount) * 100);

  const getHealthDetails = () => {
    if (totalItemsCount === 0) {
      return {
        icon: CheckCircle2,
        iconAnim: 'animate-pulse',
        status: 'All Clear',
        funnySubtext: 'Your list is empty. Add items whenever you run out.',
        barColor: 'bg-[#00BA88]',
        textClass: 'text-[#00BA88]',
        bgClass: 'bg-[#E6F8F3]',
        badgeBg: 'bg-[#E6F8F3]',
      };
    }
    if (healthPercent === 100) {
      return {
        icon: Laugh,
        iconAnim: 'animate-bounce',
        status: 'All Stocked Up',
        funnySubtext: 'Everything is in stock! Nothing needed right now.',
        barColor: 'bg-[#00BA88]',
        textClass: 'text-[#00BA88]',
        bgClass: 'bg-[#E6F8F3]',
        badgeBg: 'bg-[#E6F8F3]',
      };
    }
    if (healthPercent >= 70) {
      return {
        icon: Smile,
        iconAnim: 'animate-pulse',
        status: 'Looking Good',
        funnySubtext: `${lowItemsCount} items needed • Still plenty of food at home.`,
        barColor: 'bg-[#00BA88]',
        textClass: 'text-[#00BA88]',
        bgClass: 'bg-[#E6F8F3]',
        badgeBg: 'bg-[#E6F8F3]',
      };
    }
    if (healthPercent >= 40) {
      return {
        icon: Meh,
        iconAnim: 'animate-pulse',
        status: 'Getting Low',
        funnySubtext: `${lowItemsCount} items running low • Put them on your shopping list!`,
        barColor: 'bg-[#F59E0B]',
        textClass: 'text-[#F59E0B]',
        bgClass: 'bg-[#FEF3C7]',
        badgeBg: 'bg-[#FEF3C7]',
      };
    }
    return {
      icon: Frown,
      iconAnim: 'animate-bounce',
      status: 'Low on Groceries',
      funnySubtext: `${lowItemsCount} items needed • Time for a quick grocery run!`,
      barColor: 'bg-[#FF3B69]',
      textClass: 'text-[#FF3B69]',
      bgClass: 'bg-[#FFF0F4]',
      badgeBg: 'bg-[#FFF0F4]',
    };
  };

  const healthConfig = getHealthDetails();
  const HealthIcon = healthConfig.icon;

  const handleShareWhatsAppGroceries = () => {
    if (activeSpaceId !== 'all') {
      const itemsForSpace = restockItems.filter((i) => i.space_id === activeSpaceId);
      const text = formatRestockWhatsAppMessage(itemsForSpace, activeSpace?.name || 'Our Space');
      window.open(createWhatsAppShareUrl(text), '_blank');
    } else {
      const lines: string[] = ['*GROCERY RESTOCK LIST* (All Spaces)\n'];
      for (const space of spaces) {
        const spaceItems = restockItems.filter((i) => i.space_id === space.id && i.is_low && !i.is_completed);
        if (spaceItems.length > 0) {
          lines.push(`*${space.name.toUpperCase()}* (${space.space_type})`);
          spaceItems.forEach((i) => lines.push(`• [ ] ${i.name}${i.quantity ? ` (${i.quantity})` : ''}`));
          lines.push('');
        }
      }
      lines.push('Sent via Synk');
      window.open(createWhatsAppShareUrl(lines.join('\n')), '_blank');
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!name.trim()) return;

    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : pickerSpaceId;
    if (!effectiveSpaceId) {
      setAddError('Pick a space first');
      return;
    }

    const res = addRestockItem({
      space_id: effectiveSpaceId,
      name: name.trim(),
      category,
      quantity: quantity.trim() || undefined,
      is_low: true,
      is_completed: false,
    });

    if (!res.success) {
      setAddError(res.message || 'Pick a space first');
      return;
    }

    setName('');
    setQuantity('1');
    setPickerSpaceId('');
    setShowAddSheet(false);
  };

  const quickPendingCount = quickShoppingItems.filter(
    (item) => !item.is_checked && (activeSpaceId === 'all' || item.space_id === activeSpaceId)
  ).length;

  return (
    <div className="space-y-4">
      {/* Top Mode Switcher: Quick List first, Home Restock second */}
      {showModeSwitcher && (
      <div className="bg-[#EAECEF]/80 p-1 rounded-full grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setShoppingMode('quick')}
          className={`py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
            shoppingMode === 'quick'
              ? 'bg-white text-[#111315] shadow-xs'
              : 'text-[#7E8695] hover:text-[#111315]'
          }`}
        >
          <span>Quick List</span>
          {quickPendingCount > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                shoppingMode === 'quick' ? 'bg-[#E6F8F3] text-[#00BA88]' : 'bg-white/70 text-[#7E8695]'
              }`}
            >
              {quickPendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShoppingMode('restock')}
          className={`py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
            shoppingMode === 'restock'
              ? 'bg-white text-[#111315] shadow-xs'
              : 'text-[#7E8695] hover:text-[#111315]'
          }`}
        >
          <span>Home Restock</span>
          {lowItemsCount > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                shoppingMode === 'restock' ? 'bg-[#FFF0F4] text-[#FF3B69]' : 'bg-white/70 text-[#7E8695]'
              }`}
            >
              {lowItemsCount}
            </span>
          )}
        </button>
      </div>
      )}

      {shoppingMode === 'quick' ? (
        <QuickShoppingList
          onOpenBudget={onOpenBudget}
          initialListName={initialQuickListName}
          onClearInitialList={onClearInitialQuickList}
        />
      ) : (
        <>
      {/* Top Header & Serene Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            Home Restock
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {lowStockItems.length > 0 ? `${lowStockItems.length} items needed` : 'All stocked up'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Scan Handwritten List Photo */}
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            disabled={spaces.length === 0}
            className="p-2 rounded-full bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f6e1] active:scale-95 transition-all shadow-sm disabled:opacity-40"
            title="Scan handwritten restock list photo"
            aria-label="Scan handwritten restock list"
          >
            <Camera className="w-4 h-4" />
          </button>

          {/* Print Receipt / Download PNG */}
          <button
            onClick={() => setShowReceiptModal(true)}
            className="p-2 rounded-full bg-white text-[#111315] border border-black/[0.04] shadow-sm hover:bg-[#F4F6F8] active:scale-95 transition-all"
            title="Receipt Printer (Print or Save Image)"
          >
            <Printer className="w-4 h-4 text-[#111315]" />
          </button>

          <button
            onClick={() => setSupermarketMode(!supermarketMode)}
            className={`p-2 rounded-full transition-all active:scale-95 ${
              supermarketMode
                ? 'bg-[#00BA88] text-white'
                : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
            }`}
            title="Shopping Checklist View"
          >
            <ListChecks className="w-4 h-4" />
          </button>

          {restockItems.length > 0 && (
            <button
              onClick={handleShareWhatsAppGroceries}
              className="p-2 rounded-full bg-[#E6F8F3] text-[#25D366] hover:bg-[#d6f6e1] active:scale-95 transition-all shadow-sm"
              title="Share list on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          )}

          {/* Automatic Add Button matching current active tab */}
          <button
            onClick={handleOpenAddSheet}
            disabled={spaces.length === 0}
            className="flex items-center gap-1 px-3 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold whitespace-nowrap shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span>Add {activeAddLabel}</span>
          </button>
        </div>
      </div>

      {scanToast && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold">
          {scanToast}
        </div>
      )}

      {/* ======================================================== */}
      {/* RESTOCK HEALTH BAR WITH ANIMATED FUNNY STATUS ICONS      */}
      {/* ======================================================== */}
      <div className="bg-white rounded-[26px] p-4 shadow-card border border-black/[0.02] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${healthConfig.bgClass} ${healthConfig.textClass}`}>
              <HealthIcon className={`w-5 h-5 ${healthConfig.iconAnim}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-[#111315] tracking-tight">
                  {healthConfig.status}
                </span>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${healthConfig.badgeBg} ${healthConfig.textClass}`}>
                  {healthPercent}% Health
                </span>
              </div>
              <p className="text-[11px] text-[#7E8695] font-medium mt-0.5 truncate">
                {healthConfig.funnySubtext}
              </p>
            </div>
          </div>
          
          <div className="text-right shrink-0 pl-2">
            <span className="text-xs font-mono font-bold text-[#111315]">
              {stockedItemsCount}/{totalItemsCount}
            </span>
            <div className="text-[9px] uppercase tracking-wider text-[#A3AAB8] font-bold">
              Stocked
            </div>
          </div>
        </div>

        {/* Fluid Porcelain Health Bar */}
        <div className="w-full h-2 rounded-full bg-[#F4F6F8] overflow-hidden p-0.5">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${healthConfig.barColor}`}
            style={{ width: `${Math.max(healthPercent, 4)}%` }}
          />
        </div>
      </div>

      {/* Horizontal Category Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          onClick={() => handleSelectTab('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
            selectedCategory === 'all'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
          }`}
        >
          All ({allSpaceItems.length})
        </button>
        {CATEGORIES.map((cat) => {
          const count = allSpaceItems.filter((i) => i.category === cat.key).length;
          return (
            <button
              key={cat.key}
              onClick={() => handleSelectTab(cat.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                selectedCategory === cat.key
                  ? 'bg-[#181A1D] text-white shadow-sm'
                  : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
              }`}
            >
              {cat.label} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Needed This Trip */}
      {lowStockItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-extrabold text-[#FF3B69] uppercase tracking-wider">
              Needed This Trip ({lowStockItems.length})
            </span>
          </div>

          <div className="space-y-2">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-[24px] bg-white border border-black/[0.03] shadow-card transition-all flex items-center justify-between gap-3 ${
                  supermarketMode ? 'p-4' : 'p-3.5'
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-7 h-7 rounded-full border-2 border-[#00BA88] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                    title="Mark bought"
                  >
                    <Check className="w-4 h-4 text-transparent hover:text-[#00BA88]" />
                  </button>
                  <div className="min-w-0">
                    <h4 className={`font-extrabold text-[#111315] truncate ${supermarketMode ? 'text-base' : 'text-sm'}`}>
                      {item.name}
                    </h4>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-[#7E8695] font-semibold uppercase">
                        {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                      </span>
                      {activeSpaceId === 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                          {spaces.find((s) => s.id === item.space_id)?.name || 'Space'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315]"
                  >
                    In Stock
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#FF3B69]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* In-Stock / Pantry Items */}
      <div className="space-y-2">
        <div className="text-xs font-extrabold text-[#7E8695] uppercase tracking-wider px-1">
          {selectedCategory === 'all' 
            ? `Pantry & Home Items (${regularItems.length})` 
            : `${activeAddLabel} Items (${regularItems.length})`}
        </div>

        {regularItems.length === 0 && lowStockItems.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <ShoppingBag className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">
                {selectedCategory === 'all' 
                  ? 'Your restock list is empty' 
                  : `No ${activeAddLabel} items yet`}
              </p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                {selectedCategory === 'all'
                  ? 'Add groceries, pantry staples, or household items to keep everything in sync.'
                  : `Add your first ${activeAddLabel.toLowerCase()} item to keep track of stock levels.`}
              </p>
            </div>
            <button
              onClick={handleOpenAddSheet}
              disabled={spaces.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft disabled:opacity-50 disabled:pointer-events-none"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Add {activeAddLabel}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {regularItems.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-[22px] bg-white border border-black/[0.03] shadow-card flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-5 h-5 rounded-full border border-[#D1D5DB] flex items-center justify-center shrink-0"
                  >
                    <Check className="w-3 h-3 text-transparent hover:text-[#00BA88]" />
                  </button>
                  <div 
                    onClick={() => handleOpenEditItem(item)}
                    className="min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
                    title="Click to edit item"
                  >
                    <span className="text-xs font-bold text-[#111315] truncate block flex items-center gap-1">
                      {item.name}
                      <Edit3 className="w-2.5 h-2.5 text-[#A3AAB8] inline" />
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-[#7E8695] uppercase font-semibold">
                        {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                      </span>
                      {activeSpaceId === 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                          {spaces.find((s) => s.id === item.space_id)?.name || 'Space'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#FFF0F4] text-[#FF3B69]"
                  >
                    Need
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 text-[#A3AAB8] hover:text-[#FF3B69]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restocked Items */}
      {completedItems.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="text-xs font-extrabold text-[#7E8695] uppercase tracking-wider px-1">
            Restocked ({completedItems.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {completedItems.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white shadow-soft text-xs text-[#7E8695] border border-black/[0.03]"
              >
                <span className="line-through">{item.name}</span>
                {activeSpaceId === 'all' && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                    {spaces.find((s) => s.id === item.space_id)?.name || 'Space'}
                  </span>
                )}
                <button
                  onClick={() => toggleRestockComplete(item.id)}
                  className="hover:text-[#111315]"
                  title="Move back to needed"
                >
                  <RotateCcw className="w-3 h-3 text-[#00BA88]" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD ITEM SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">
                Add {activeAddLabel} Item
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-bold text-[#7E8695]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 pt-1">
              {addError && (
                <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                  {addError}
                </div>
              )}
              {activeSpaceId === 'all' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Space</label>
                  <select
                    value={pickerSpaceId}
                    onChange={(e) => setPickerSpaceId(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  >
                    <option value="" disabled>Select a space...</option>
                    {spaces.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.space_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Item Name</label>
                <input
                  type="text"
                  placeholder={
                    category === 'pantry' 
                      ? 'e.g. Olive Oil, Pasta, Basmati Rice' 
                      : category === 'fridge'
                      ? 'e.g. Greek Yogurt, Cheddar Cheese'
                      : category === 'produce'
                      ? 'e.g. Avocados, Spinach, Lemons'
                      : category === 'snacks'
                      ? 'e.g. Dark Chocolate, Popcorn'
                      : 'e.g. Paper Towels, Dish Soap'
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RestockCategory)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none font-medium"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 cartons, 500g"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg"
              >
                Add to {CATEGORIES.find((c) => c.key === category)?.label || 'Restock'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ITEM SHEET */}
      {editingItem && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setEditingItem(null)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Edit Item</h3>
                <p className="text-xs text-[#7E8695]">Update item name, category, or amount</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Item Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as RestockCategory)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none capitalize"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Quantity</label>
                  <input
                    type="text"
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-md"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteRestockItem(editingItem.id);
                    setEditingItem(null);
                  }}
                  className="px-4 py-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] text-xs font-bold active:scale-95"
                  title="Delete item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shopping Receipt Modal (Print & PNG Download) */}
      <RestockReceiptModal
        isOpen={showReceiptModal}
        onClose={() => setShowReceiptModal(false)}
        items={restockItems.filter(
          (i) => i.space_id === (activeSpaceId !== 'all' ? activeSpaceId : receiptSpaceId || spaces[0]?.id)
        )}
        spaceName={
          activeSpaceId !== 'all'
            ? activeSpace?.name || 'Our Space'
            : spaces.find((s) => s.id === (receiptSpaceId || spaces[0]?.id))?.name || 'Our Space'
        }
        spaces={activeSpaceId === 'all' ? spaces : undefined}
        selectedSpaceId={activeSpaceId === 'all' ? receiptSpaceId || spaces[0]?.id : undefined}
        onSelectSpace={activeSpaceId === 'all' ? (id) => setReceiptSpaceId(id) : undefined}
      />

      <ScanListModal
        isOpen={showScanner}
        mode="restock"
        targetLabel="Home Restock"
        onClose={() => setShowScanner(false)}
        onImportItems={(scanned: ScannedListItem[]) => {
          const targetSpaceId =
            activeSpaceId !== 'all'
              ? activeSpaceId
              : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id || '';
          if (!targetSpaceId) return;
          let added = 0;
          for (const item of scanned) {
            const res = addRestockItem({
              space_id: targetSpaceId,
              name: item.title,
              category: item.category,
              quantity: item.quantity || '1',
              is_low: true,
              is_completed: false,
            });
            if (res.success) added += 1;
          }
          if (added > 0) {
            setScanToast(`Imported ${added} ${added === 1 ? 'item' : 'items'} into Home Restock`);
            setTimeout(() => setScanToast(null), 2600);
          }
        }}
      />
        </>
      )}
    </div>
  );
}
