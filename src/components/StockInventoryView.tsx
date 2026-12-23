import React, { useMemo, useState } from 'react';
import {
  EquipmentRequisitionRecord,
  StockItemRecord,
  StockMovementRecord,
  StockMovementType,
  UserProfile,
} from '../types';
import { REQUISITION_CATEGORIES } from '../data/equipmentRequisition';
import {
  syncAllRequisitionsToStock,
  SyncRequisitionsToStockResult,
} from '../services/storage';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  Boxes,
  Plus,
  Minus,
  SlidersHorizontal,
  Search,
  Edit2,
  Trash2,
  Download,
  Printer,
  History,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  PackagePlus,
  AlertTriangle,
  ClipboardList,
  CheckCircle2,
} from 'lucide-react';

interface StockInventoryViewProps {
  currentUser: UserProfile;
  stockItems: StockItemRecord[];
  stockMovements: StockMovementRecord[];
  onSaveItem: (item: StockItemRecord, isNew: boolean) => Promise<void> | void;
  onDeleteItem: (id: string) => Promise<void> | void;
  onRecordMovement: (params: {
    itemId: string;
    type: StockMovementType;
    amount: number;
    refNo?: string;
    recipientOrSource?: string;
    note?: string;
    lotNumber?: string;
    expiryDate?: string;
  }) => { ok: boolean; error?: string };
  onRefreshCloud?: () => void;
  isSyncing?: boolean;
  onGoToRequisition?: () => void;
  equipmentRequisitions?: EquipmentRequisitionRecord[];
  onSyncRequisitionsToStock?: () => Promise<SyncRequisitionsToStockResult | null> | void;
}

type StockStatusFilter = 'all' | 'ok' | 'low' | 'out';

function getStockStatus(item: StockItemRecord): {
  key: 'ok' | 'low' | 'out';
  label: string;
  textClass: string;
} {
  const qty = Number(item.currentQty) || 0;
  const min = Number(item.minQty) || 0;
  if (qty < 0) {
    return {
      key: 'out',
      label: 'ติดลบ (ขาดสต๊อก)',
      textClass: 'text-red-700 dark:text-red-400 font-bold',
    };
  }
  if (qty === 0) {
    return {
      key: 'out',
      label: 'หมดสต๊อก',
      textClass: 'text-red-700 dark:text-red-400 font-semibold',
    };
  }
  if (qty <= min) {
    return {
      key: 'low',
      label: 'ใกล้หมด',
      textClass: 'text-amber-700 dark:text-amber-400 font-semibold',
    };
  }
  return {
    key: 'ok',
    label: 'ปกติ',
    textClass: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  };
}


function getMovementLabel(type: StockMovementType): {
  label: string;
  textClass: string;
} {
  switch (type) {
    case 'in':
      return { label: 'รับเข้า', textClass: 'text-emerald-700 dark:text-emerald-400 font-semibold' };
    case 'requisition_dispense':
      return {
        label: 'ตัดจากใบเบิก',
        textClass: 'text-sky-700 dark:text-sky-400 font-semibold',
      };
    case 'adjust':
      return { label: 'ปรับยอด', textClass: 'text-amber-700 dark:text-amber-400 font-semibold' };
    case 'out':
    default:
      return { label: 'เบิกจ่าย', textClass: 'text-red-700 dark:text-red-400 font-semibold' };
  }
}

export const StockInventoryView: React.FC<StockInventoryViewProps> = ({
  currentUser,
  stockItems,
  stockMovements,
  onSaveItem,
  onDeleteItem,
  onRecordMovement,
  onRefreshCloud,
  isSyncing = false,
  onGoToRequisition,
  equipmentRequisitions = [],
  onSyncRequisitionsToStock,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isExecutive = currentUser.role === 'executive';
  const canQuickDispense = !isExecutive;

  const [activeTab, setActiveTab] = useState<'inventory' | 'history'>('inventory');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('all');

  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | StockMovementType>('all');

  // Item modal state (Add / Edit)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StockItemRecord | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<string>(REQUISITION_CATEGORIES[0]);
  const [formUnit, setFormUnit] = useState('ชิ้น');
  const [formCurrentQty, setFormCurrentQty] = useState('0');
  const [formMinQty, setFormMinQty] = useState('2');
  const [formLocation, setFormLocation] = useState('คลังกู้ชีพ อบต.หงษ์เจริญ');
  const [formNotes, setFormNotes] = useState('');
  const [itemFormError, setItemFormError] = useState('');

  // Movement modal state (in / out / adjust)
  const [movementModalItem, setMovementModalItem] = useState<StockItemRecord | null>(null);
  const [movementType, setMovementType] = useState<StockMovementType>('in');
  const [movementAmount, setMovementAmount] = useState('1');
  const [movementRefNo, setMovementRefNo] = useState('');
  const [movementParty, setMovementParty] = useState('');
  const [movementNote, setMovementNote] = useState('');
  const [movementError, setMovementError] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StockItemRecord | null>(null);

  // Requisition verification & batch deduction modal
  const [reqSyncModalOpen, setReqSyncModalOpen] = useState(false);
  const [isSyncingReqsToStock, setIsSyncingReqsToStock] = useState(false);

  const reqSyncPreview = useMemo(() => {
    if (!equipmentRequisitions || equipmentRequisitions.length === 0) {
      return {
        totalRequisitions: 0,
        alreadySyncedRequisitionsCount: 0,
        processedRequisitionsCount: 0,
        deductedLinesCount: 0,
        negativeResultCount: 0,
        missingItems: [] as string[],
        previewLines: [] as SyncRequisitionsToStockResult['previewLines'],
      };
    }
    return syncAllRequisitionsToStock(
      equipmentRequisitions,
      currentUser.name,
      currentUser.role,
      { dryRun: true }
    );
  }, [equipmentRequisitions, stockItems, stockMovements, currentUser.name, currentUser.role]);

  const categories = useMemo(() => {
    const set = new Set<string>([...REQUISITION_CATEGORIES]);
    stockItems.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [stockItems]);

  const movementTotalsByItem = useMemo(() => {
    const map = new Map<string, { inQty: number; outQty: number }>();
    for (const mv of stockMovements) {
      const entry = map.get(mv.itemId) || { inQty: 0, outQty: 0 };
      if (mv.type === 'in') {
        entry.inQty += Math.max(0, Number(mv.qtyChange) || 0);
      } else if (mv.type === 'out' || mv.type === 'requisition_dispense') {
        entry.outQty += Math.abs(Number(mv.qtyChange) || 0);
      }
      map.set(mv.itemId, entry);
    }
    return map;
  }, [stockMovements]);

  const summary = useMemo(() => {
    let ok = 0;
    let low = 0;
    let out = 0;
    let negative = 0;
    for (const item of stockItems) {
      const status = getStockStatus(item);
      if (status.key === 'ok') ok += 1;
      else if (status.key === 'low') low += 1;
      else out += 1;
      if ((Number(item.currentQty) || 0) < 0) negative += 1;
    }
    return {
      total: stockItems.length,
      ok,
      low,
      out,
      negative,
    };
  }, [stockItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return stockItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      const status = getStockStatus(item);
      if (statusFilter === 'ok' && status.key !== 'ok') return false;
      if (statusFilter === 'low' && status.key !== 'low') return false;
      if (statusFilter === 'out' && status.key !== 'out') return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.code || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q)
      );
    });
  }, [stockItems, categoryFilter, statusFilter, searchTerm]);

  const filteredMovements = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return stockMovements.filter((mv) => {
      if (historyTypeFilter !== 'all' && mv.type !== historyTypeFilter) return false;
      if (!q) return true;
      return (
        mv.itemName.toLowerCase().includes(q) ||
        (mv.refNo || '').toLowerCase().includes(q) ||
        (mv.recipientOrSource || '').toLowerCase().includes(q) ||
        (mv.operatorName || '').toLowerCase().includes(q) ||
        (mv.note || '').toLowerCase().includes(q)
      );
    });
  }, [stockMovements, historyTypeFilter, historySearch]);

  const openAddItemModal = () => {
    setEditingItem(null);
    setFormCode(`EMS-${String(stockItems.length + 1).padStart(3, '0')}`);
    setFormName('');
    setFormCategory(categories[0] || REQUISITION_CATEGORIES[0]);
    setFormUnit('ชิ้น');
    setFormCurrentQty('0');
    setFormMinQty('2');
    setFormLocation('คลังกู้ชีพ อบต.หงษ์เจริญ');
    setFormNotes('');
    setItemFormError('');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: StockItemRecord) => {
    setEditingItem(item);
    setFormCode(item.code || '');
    setFormName(item.name);
    setFormCategory(item.category || REQUISITION_CATEGORIES[0]);
    setFormUnit(item.unit || 'ชิ้น');
    setFormCurrentQty(String(item.currentQty ?? 0));
    setFormMinQty(String(item.minQty ?? 2));
    setFormLocation(item.location || 'คลังกู้ชีพ อบต.หงษ์เจริญ');
    setFormNotes(item.notes || '');
    setItemFormError('');
    setItemModalOpen(true);
  };

  const handleSubmitItemForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setItemFormError('กรุณาระบุชื่อรายการอุปกรณ์หรือเวชภัณฑ์');
      return;
    }
    if (!formUnit.trim()) {
      setItemFormError('กรุณาระบุหน่วยนับ');
      return;
    }
    const minQtyNum = Math.max(0, Number(formMinQty) || 0);
    const currentQtyNum = Math.max(0, Number(formCurrentQty) || 0);
    const nowStr = new Date().toLocaleString('th-TH');

    const record: StockItemRecord = editingItem
      ? {
          ...editingItem,
          code: formCode.trim() || editingItem.code,
          name: formName.trim(),
          category: formCategory.trim() || REQUISITION_CATEGORIES[0],
          unit: formUnit.trim(),
          minQty: minQtyNum,
          location: formLocation.trim() || undefined,
          notes: formNotes.trim() || undefined,
          updatedAt: nowStr,
          updatedBy: currentUser.name,
          googleSheetsSyncStatus: 'pending',
        }
      : {
          id: `stk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: formCode.trim() || `EMS-${String(stockItems.length + 1).padStart(3, '0')}`,
          name: formName.trim(),
          category: formCategory.trim() || REQUISITION_CATEGORIES[0],
          unit: formUnit.trim(),
          currentQty: currentQtyNum,
          minQty: minQtyNum,
          location: formLocation.trim() || 'คลังกู้ชีพ อบต.หงษ์เจริญ',
          notes: formNotes.trim() || undefined,
          isCustom: true,
          updatedAt: nowStr,
          updatedBy: currentUser.name,
          googleSheetsSyncStatus: 'pending',
        };

    await onSaveItem(record, !editingItem);
    setItemModalOpen(false);
  };

  const openMovementModal = (item: StockItemRecord, type: StockMovementType) => {
    setMovementModalItem(item);
    setMovementType(type);
    setMovementAmount(type === 'adjust' ? String(item.currentQty ?? 0) : '1');
    setMovementRefNo('');
    setMovementParty(type === 'out' ? currentUser.name : '');
    setMovementNote('');
    setMovementError('');
  };

  const handleSubmitMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModalItem) return;
    const numericVal = Number(movementAmount);
    if (Number.isNaN(numericVal) || numericVal < 0) {
      setMovementError('กรุณาระบุจำนวนที่ถูกต้อง');
      return;
    }

    const res = onRecordMovement({
      itemId: movementModalItem.id,
      type: movementType,
      amount: numericVal,
      refNo: movementRefNo.trim() || undefined,
      recipientOrSource: movementParty.trim() || undefined,
      note: movementNote.trim() || undefined,
    });

    if (!res.ok) {
      setMovementError(res.error || 'ไม่สามารถบันทึกรายการได้');
      return;
    }
    setMovementModalItem(null);
  };

  const handleExportCsv = () => {
    const header = [
      'รหัส',
      'หมวดหมู่',
      'รายการอุปกรณ์/เวชภัณฑ์',
      'หน่วยนับ',
      'รับเข้า',
      'เบิก',
      'คงเหลือ',
      'ขั้นต่ำแจ้งเตือน',
      'สถานะ',
      'จุดจัดเก็บ',
      'หมายเหตุ',
      'อัปเดตล่าสุด',
    ];
    const rows = filteredItems.map((item) => {
      const status = getStockStatus(item);
      const totals = movementTotalsByItem.get(item.id) || { inQty: 0, outQty: 0 };
      return [
        item.code || '-',
        item.category,
        item.name,
        item.unit,
        totals.inQty,
        totals.outQty,
        item.currentQty,
        item.minQty,
        status.label,
        item.location || '-',
        item.notes || '-',
        item.updatedAt || '-',
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `stock-ems-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const previewAfterQty = useMemo(() => {
    if (!movementModalItem) return 0;
    const before = Number(movementModalItem.currentQty) || 0;
    const val = Math.max(0, Number(movementAmount) || 0);
    if (movementType === 'in') return before + val;
    if (movementType === 'out' || movementType === 'requisition_dispense') return before - val;
    return val;
  }, [movementModalItem, movementType, movementAmount]);

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-200 dark:border-slate-800 pb-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>คลังกู้ชีพ อบต.หงษ์เจริญ</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{stockItems.length} รายการ</span>
            {stockMovements.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{stockMovements.length} รายการเคลื่อนไหว</span>
              </>
            )}
          </div>
          <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            <Boxes className="h-6 w-6 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            ติดตามยอดรับเข้า เบิก คงเหลือ ขั้นต่ำ และตัดสต๊อกอัตโนมัติเมื่อจ่ายใบเบิก
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefreshCloud && (
            <button
              type="button"
              onClick={onRefreshCloud}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'กำลังซิงค์...' : 'รีเฟรช'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ส่งออก CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>พิมพ์สรุปสต๊อก</span>
          </button>
          {onSyncRequisitionsToStock && !isExecutive && (
            <button
              type="button"
              onClick={() => setReqSyncModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                reqSyncPreview.deductedLinesCount > 0
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>
                ตรวจ &amp; ตัดสต๊อกใบเบิก
                {reqSyncPreview.deductedLinesCount > 0
                  ? ` (${reqSyncPreview.deductedLinesCount})`
                  : ''}
              </span>
            </button>
          )}
          {onGoToRequisition && !isExecutive && (
            <button
              type="button"
              onClick={onGoToRequisition}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>เปิดใบเบิก</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openAddItemModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มรายการใหม่</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip — clickable to quick-filter */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print:hidden">
        <button
          type="button"
          onClick={() => {
            setActiveTab('inventory');
            setStatusFilter('all');
          }}
          className={`text-left rounded-xl border p-4 transition-colors ${
            activeTab === 'inventory' && statusFilter === 'all'
              ? 'border-sky-500 bg-sky-50/60 dark:border-sky-500 dark:bg-sky-950/30'
              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
          }`}
        >
          <span className="block text-xs text-slate-500 dark:text-slate-400">รายการทั้งหมด</span>
          <span className="mt-1 block font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {summary.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inventory');
            setStatusFilter('ok');
          }}
          className={`text-left rounded-xl border p-4 transition-colors ${
            activeTab === 'inventory' && statusFilter === 'ok'
              ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/30'
              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
          }`}
        >
          <span className="block text-xs text-slate-500 dark:text-slate-400">พร้อมใช้งาน (ปกติ)</span>
          <span className="mt-1 block font-mono tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {summary.ok}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inventory');
            setStatusFilter('low');
          }}
          className={`text-left rounded-xl border p-4 transition-colors ${
            activeTab === 'inventory' && statusFilter === 'low'
              ? 'border-amber-500 bg-amber-50/60 dark:border-amber-500 dark:bg-amber-950/30'
              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
          }`}
        >
          <span className="block text-xs text-slate-500 dark:text-slate-400">ใกล้หมด</span>
          <span className="mt-1 block font-mono tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary.low}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inventory');
            setStatusFilter('out');
          }}
          className={`text-left rounded-xl border p-4 transition-colors ${
            activeTab === 'inventory' && statusFilter === 'out'
              ? 'border-red-500 bg-red-50/60 dark:border-red-500 dark:bg-red-950/30'
              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
          }`}
        >
          <span className="block text-xs text-slate-500 dark:text-slate-400">หมด / ติดลบ</span>
          <span className="mt-1 block font-mono tabular-nums text-2xl font-bold text-red-600 dark:text-red-400">
            {summary.out}
          </span>
          {summary.negative > 0 && (
            <span className="mt-0.5 block text-[11px] font-medium text-red-600 dark:text-red-400 tabular-nums">
              ติดลบ {summary.negative} รายการ
            </span>
          )}
        </button>
      </div>

      {/* Main Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'inventory'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Boxes className="h-3.5 w-3.5" />
            <span>รายการสต๊อกคงเหลือ ({stockItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>ประวัติรับ-จ่าย ({stockMovements.length})</span>
          </button>
        </div>

        {!isExecutive && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ระบบบันทึกการเบิกและตัดสต๊อกให้อัตโนมัติ (อนุญาตยอดคงเหลือติดลบได้)
          </p>
        )}
      </div>

      {/* TAB 1: INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden print:hidden">
          {/* Search & Filters */}
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาชื่อรายการ, รหัส หรือจุดจัดเก็บ..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">ทุกหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'ok', label: 'ปกติ' },
                  { id: 'low', label: 'ใกล้หมด' },
                  { id: 'out', label: 'หมด/ติดลบ' },
                ] as { id: StockStatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Empty State */}
          {filteredItems.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Boxes className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                ไม่พบรายการสต๊อกที่ตรงกับเงื่อนไข
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองสถานะ
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                      <th className="py-3 pl-4 pr-3 w-24">รหัส</th>
                      <th className="py-3 px-3">รายการอุปกรณ์และเวชภัณฑ์</th>
                      <th className="py-3 px-3 text-right w-20">รับเข้า</th>
                      <th className="py-3 px-3 text-right w-20">เบิก</th>
                      <th className="py-3 px-3 text-right w-24">คงเหลือ</th>
                      <th className="py-3 px-3 text-right w-24">ขั้นต่ำ</th>
                      <th className="py-3 px-3 w-28">สถานะ</th>
                      {!isExecutive && (
                        <th className="py-3 pl-3 pr-4 text-right w-60">จัดการสต๊อก</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {filteredItems.map((item) => {
                      const status = getStockStatus(item);
                      const totals = movementTotalsByItem.get(item.id) || { inQty: 0, outQty: 0 };
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 pl-4 pr-3 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {item.code || '-'}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {item.name}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span>{item.category}</span>
                              {item.location && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">
                                    ·
                                  </span>
                                  <span>{item.location}</span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                totals.inQty > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {totals.inQty}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                totals.outQty > 0
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {totals.outQty}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                (Number(item.currentQty) || 0) < 0
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {item.currentQty}
                            </span>
                            <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">
                              {item.unit}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {item.minQty} {item.unit}
                          </td>
                          <td className="py-3 px-3 text-xs whitespace-nowrap">
                            <span className={status.textClass}>{status.label}</span>
                          </td>
                          {!isExecutive && (
                            <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openMovementModal(item, 'in')}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    title="รับเข้าสต๊อก"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>รับเข้า</span>
                                  </button>
                                )}
                                {canQuickDispense && (
                                  <button
                                    type="button"
                                    onClick={() => openMovementModal(item, 'out')}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    title="เบิกจ่าย/ตัดสต๊อก (อนุญาตติดลบได้)"
                                  >
                                    <Minus className="h-3 w-3" />
                                    <span>เบิกออก</span>
                                  </button>
                                )}
                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openMovementModal(item, 'adjust')}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                                      title="ปรับยอดตรวจนับ"
                                    >
                                      <SlidersHorizontal className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditItemModal(item)}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                                      title="แก้ไขข้อมูลรายการ"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(item)}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                      title="ลบรายการ"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
                {filteredItems.map((item) => {
                  const status = getStockStatus(item);
                  const totals = movementTotalsByItem.get(item.id) || { inQty: 0, outQty: 0 };
                  return (
                    <div key={item.id} className="p-4 space-y-2.5">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{item.code || '-'}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className={status.textClass}>{status.label}</span>
                        </div>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.category}
                          {item.location ? ` · ${item.location}` : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-4 gap-2 rounded-lg bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">รับเข้า</div>
                          <div
                            className={`font-mono tabular-nums text-sm font-semibold ${
                              totals.inQty > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {totals.inQty}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">เบิก</div>
                          <div
                            className={`font-mono tabular-nums text-sm font-semibold ${
                              totals.outQty > 0
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {totals.outQty}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">คงเหลือ</div>
                          <div
                            className={`font-mono tabular-nums text-sm font-bold ${
                              (Number(item.currentQty) || 0) < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {item.currentQty}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">ขั้นต่ำ</div>
                          <div className="font-mono tabular-nums text-sm font-medium text-slate-700 dark:text-slate-300">
                            {item.minQty}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        หน่วยนับ: {item.unit}
                      </div>

                      {!isExecutive && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openMovementModal(item, 'in')}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              <Plus className="h-3.5 w-3.5" /> รับเข้า
                            </button>
                          )}
                          {canQuickDispense && (
                            <button
                              type="button"
                              onClick={() => openMovementModal(item, 'out')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Minus className="h-3.5 w-3.5" /> เบิกออก
                            </button>
                          )}
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openMovementModal(item, 'adjust')}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" /> ปรับยอด
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400"
                                title="แก้ไข"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400"
                                title="ลบ"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MOVEMENT HISTORY */}
      {activeTab === 'history' && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden print:hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="ค้นหาชื่อรายการ, เลขที่อ้างอิง, ผู้ทำรายการ หรือหมายเหตุ..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'in', label: 'รับเข้า' },
                  { id: 'out', label: 'เบิกจ่าย' },
                  { id: 'requisition_dispense', label: 'ตัดจากใบเบิก' },
                  { id: 'adjust', label: 'ปรับยอด' },
                ] as { id: 'all' | StockMovementType; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryTypeFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    historyTypeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <History className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                ยังไม่มีประวัติการรับ-จ่ายสต๊อก
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                เมื่อมีการรับเข้า เบิกจ่าย ปรับยอด หรือจ่ายใบเบิก ระบบจะบันทึกประวัติไว้ที่นี่อัตโนมัติ
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <th className="py-3 pl-4 pr-3 w-40">วัน-เวลา</th>
                    <th className="py-3 px-3 w-28">ประเภท</th>
                    <th className="py-3 px-3">รายการ</th>
                    <th className="py-3 px-3 text-right w-28">จำนวน</th>
                    <th className="py-3 px-3 text-right w-32">ก่อน → หลัง</th>
                    <th className="py-3 px-3">อ้างอิง / หมายเหตุ</th>
                    <th className="py-3 pl-3 pr-4 w-36">ผู้ทำรายการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredMovements.map((mv) => {
                    const meta = getMovementLabel(mv.type);
                    const isPositive = mv.qtyChange > 0;
                    return (
                      <tr key={mv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-3 pl-4 pr-3 text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {mv.timestamp}
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          <span className={meta.textClass}>{meta.label}</span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {mv.itemName}
                          </div>
                          {mv.recipientOrSource && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {mv.recipientOrSource}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                          <span
                            className={
                              isPositive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : mv.qtyChange < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {isPositive ? `+${mv.qtyChange}` : mv.qtyChange}
                          </span>
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            {mv.unit}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {mv.qtyBefore} → {mv.qtyAfter} {mv.unit}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                          {mv.refNo && (
                            <div className="font-mono text-slate-700 dark:text-slate-300">
                              {mv.refNo}
                            </div>
                          )}
                          <div>{mv.note || '-'}</div>
                        </td>
                        <td className="py-3 pl-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                          {mv.operatorName}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Print-only Summary Table */}
      <div className="hidden print:block text-black bg-white p-2">
        <div className="text-center mb-4">
          <h2 className="text-lg font-bold">
            รายงานสรุปสต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ (องค์การบริหารส่วนตำบลหงษ์เจริญ)
          </h2>
          <p className="text-xs mt-1">
            พิมพ์เมื่อ: {new Date().toLocaleString('th-TH')} · ผู้พิมพ์: {currentUser.name} · รวม{' '}
            {filteredItems.length} รายการ (ปกติ {summary.ok} / ใกล้หมด {summary.low} / หมดสต๊อก{' '}
            {summary.out})
          </p>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="border border-black px-2 py-1 text-center">รหัส</th>
              <th className="border border-black px-2 py-1 text-left">รายการอุปกรณ์/เวชภัณฑ์</th>
              <th className="border border-black px-2 py-1 text-center">รับเข้า</th>
              <th className="border border-black px-2 py-1 text-center">เบิก</th>
              <th className="border border-black px-2 py-1 text-center">คงเหลือ</th>
              <th className="border border-black px-2 py-1 text-center">ขั้นต่ำ</th>
              <th className="border border-black px-2 py-1 text-center">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((item) => {
              const status = getStockStatus(item);
              const totals = movementTotalsByItem.get(item.id) || { inQty: 0, outQty: 0 };
              return (
                <tr key={item.id}>
                  <td className="border border-black px-2 py-1 text-center font-mono">
                    {item.code || '-'}
                  </td>
                  <td className="border border-black px-2 py-1">{item.name}</td>
                  <td className="border border-black px-2 py-1 text-center font-mono">
                    {totals.inQty}
                  </td>
                  <td className="border border-black px-2 py-1 text-center font-mono">
                    {totals.outQty}
                  </td>
                  <td className="border border-black px-2 py-1 text-center font-mono">
                    {item.currentQty} {item.unit}
                  </td>
                  <td className="border border-black px-2 py-1 text-center font-mono">
                    {item.minQty}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">{status.label}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingItem ? 'แก้ไขรายการสต๊อก' : 'เพิ่มรายการอุปกรณ์/เวชภัณฑ์ใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitItemForm} className="p-5 space-y-4 overflow-y-auto">
              {itemFormError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{itemFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    รหัสสินค้า
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="EMS-057"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อรายการอุปกรณ์/เวชภัณฑ์ *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="ระบุชื่ออุปกรณ์หรือเวชภัณฑ์"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  หมวดหมู่
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    หน่วยนับ *
                  </label>
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="ชิ้น / กล่อง / แพ็ค"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {editingItem ? 'คงเหลือปัจจุบัน' : 'ยอดยกมา'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formCurrentQty}
                    disabled={Boolean(editingItem)}
                    onChange={(e) => setFormCurrentQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ขั้นต่ำแจ้งเตือน
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formMinQty}
                    onChange={(e) => setFormMinQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  จุดจัดเก็บ
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="เช่น ตู้เวชภัณฑ์ 1 / คลังกู้ชีพ อบต.หงษ์เจริญ"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="รายละเอียดเพิ่มเติม..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  {editingItem ? 'บันทึกการแก้ไข' : 'เพิ่มรายการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement Modal (In / Out / Adjust) */}
      {movementModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  {movementType === 'in' ? (
                    <ArrowDownLeft className="h-5 w-5 text-emerald-600 shrink-0" />
                  ) : movementType === 'out' ? (
                    <ArrowUpRight className="h-5 w-5 text-red-600 shrink-0" />
                  ) : (
                    <SlidersHorizontal className="h-5 w-5 text-amber-600 shrink-0" />
                  )}
                  <span>
                    {movementType === 'in'
                      ? 'รับเข้าสต๊อก'
                      : movementType === 'out'
                      ? 'เบิกจ่าย / ตัดสต๊อก'
                      : 'ปรับยอดตรวจนับ'}
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {movementModalItem.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMovementModalItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMovement} className="p-5 space-y-4">
              {movementError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{movementError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/60">
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">คงเหลือเดิม</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                    {movementModalItem.currentQty}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      {movementModalItem.unit}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">หลังทำรายการ</span>
                  <span
                    className={`font-mono tabular-nums text-lg font-bold ${
                      previewAfterQty < 0
                        ? 'text-red-600 dark:text-red-400'
                        : previewAfterQty === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {previewAfterQty}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      {movementModalItem.unit}
                    </span>
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {movementType === 'adjust'
                    ? `จำนวนที่ตรวจนับได้จริง (${movementModalItem.unit})`
                    : `จำนวนที่ต้องการ${movementType === 'in' ? 'รับเข้า' : 'เบิกจ่าย'} (${movementModalItem.unit})`}
                </label>
                <input
                  type="number"
                  min={movementType === 'adjust' ? undefined : 1}
                  value={movementAmount}
                  onChange={(e) => setMovementAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono tabular-nums text-base font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  required
                />
                {previewAfterQty < 0 && movementType !== 'in' && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      ยอดคงเหลือจะติดลบ {previewAfterQty} {movementModalItem.unit} (ระบบอนุญาตให้บันทึกได้)
                    </span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    เลขที่อ้างอิง / เอกสาร
                  </label>
                  <input
                    type="text"
                    value={movementRefNo}
                    onChange={(e) => setMovementRefNo(e.target.value)}
                    placeholder={movementType === 'in' ? 'เลขที่ใบส่งของ/PO' : 'เลขที่ใบเบิก (ถ้ามี)'}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {movementType === 'in' ? 'แหล่งที่มา/ผู้ส่งมอบ' : 'ผู้รับ/ชุดปฏิบัติการ'}
                  </label>
                  <input
                    type="text"
                    value={movementParty}
                    onChange={(e) => setMovementParty(e.target.value)}
                    placeholder={movementType === 'in' ? 'เช่น สสจ. / ร้านค้า' : 'เช่น ชุดเวรเช้า'}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <input
                  type="text"
                  value={movementNote}
                  onChange={(e) => setMovementNote(e.target.value)}
                  placeholder="ระบุเหตุผลหรือรายละเอียดเพิ่มเติม..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setMovementModalItem(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                    movementType === 'in'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : movementType === 'out'
                      ? 'bg-red-600 hover:bg-red-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                  }`}
                >
                  {previewAfterQty < 0 && movementType !== 'in'
                    ? 'ยืนยันบันทึก (ยอดติดลบ)'
                    : 'ยืนยันบันทึก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="ยืนยันลบรายการสต๊อก"
        itemName={deleteTarget ? `${deleteTarget.code ? `${deleteTarget.code} - ` : ''}${deleteTarget.name}` : ''}
        message="การลบจะนำรายการนี้ออกจากคลังสต๊อกคงเหลือ (ประวัติรับ-จ่ายเดิมจะยังคงเก็บไว้)"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void onDeleteItem(deleteTarget.id);
          }
        }}
      />

      {/* Requisition Verification & Batch Deduction Modal */}
      {reqSyncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <ClipboardList className="h-5 w-5 text-sky-600 shrink-0" />
                  <span>ตรวจสอบและตัดสต๊อกตามใบเบิกอุปกรณ์และเวชภัณฑ์</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  ตรวจสอบใบเบิกทั้งหมดในระบบและบันทึกตัดสต๊อกรายการที่ยังไม่เคยบันทึก (อนุญาตให้ยอดติดลบได้)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReqSyncModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">ใบเบิกทั้งหมด</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                    {reqSyncPreview.totalRequisitions}
                  </span>
                </div>
                <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
                  <span className="block text-xs text-emerald-700 dark:text-emerald-400">บันทึกแล้ว</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {reqSyncPreview.alreadySyncedRequisitionsCount}
                  </span>
                </div>
                <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
                  <span className="block text-xs text-amber-700 dark:text-amber-400">รอตัดสต๊อก</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400">
                    {reqSyncPreview.processedRequisitionsCount} ใบ ({reqSyncPreview.deductedLinesCount})
                  </span>
                </div>
                <div className="rounded-lg bg-red-50 p-3 dark:bg-red-950/30">
                  <span className="block text-xs text-red-700 dark:text-red-400">จะติดลบหลังตัด</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-red-700 dark:text-red-400">
                    {reqSyncPreview.negativeResultCount} รายการ
                  </span>
                </div>
              </div>

              {reqSyncPreview.deductedLinesCount === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-8 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    ข้อมูลใบเบิกทั้งหมดถูกบันทึกลงสต๊อกกู้ชีพครบถ้วนแล้ว
                  </p>
                  <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-400/80">
                    {reqSyncPreview.totalRequisitions === 0
                      ? 'ยังไม่มีใบเบิกอุปกรณ์และเวชภัณฑ์ในระบบ'
                      : `ตรวจสอบแล้วทั้งหมด ${reqSyncPreview.totalRequisitions} ใบเบิก ไม่พบรายการตกค้าง`}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                        <th className="py-2.5 px-3">เลขที่ใบเบิก / วันที่</th>
                        <th className="py-2.5 px-3">รายการอุปกรณ์/เวชภัณฑ์</th>
                        <th className="py-2.5 px-3 text-right">เบิกออก</th>
                        <th className="py-2.5 px-3 text-right">ก่อน → หลัง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {reqSyncPreview.previewLines.map((line, idx) => (
                        <tr key={`${line.requisitionId}-${line.itemId}-${idx}`}>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {line.requisitionNo}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {line.requestDateFormatted} · {line.requesterName}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-slate-900 dark:text-white">
                            {line.itemName}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                            -{line.qtyToDeduct} {line.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-slate-500 dark:text-slate-400">{line.qtyBefore}</span>
                            <span className="mx-1 text-slate-400">→</span>
                            <span
                              className={
                                line.qtyAfter < 0
                                  ? 'font-bold text-red-600 dark:text-red-400'
                                  : 'font-semibold text-slate-900 dark:text-white'
                              }
                            >
                              {line.qtyAfter} {line.unit}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reqSyncPreview.missingItems.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                  <p className="font-semibold">รายการที่ไม่พบในคลังสต๊อก ({reqSyncPreview.missingItems.length}):</p>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {reqSyncPreview.missingItems.slice(0, 10).map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReqSyncModalOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                ปิด
              </button>
              {reqSyncPreview.deductedLinesCount > 0 && onSyncRequisitionsToStock && (
                <button
                  type="button"
                  disabled={isSyncingReqsToStock}
                  onClick={async () => {
                    setIsSyncingReqsToStock(true);
                    try {
                      await onSyncRequisitionsToStock();
                      setReqSyncModalOpen(false);
                    } finally {
                      setIsSyncingReqsToStock(false);
                    }
                  }}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {isSyncingReqsToStock
                    ? 'กำลังบันทึก...'
                    : `ยืนยันบันทึกตัดสต๊อก ${reqSyncPreview.deductedLinesCount} รายการ`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
