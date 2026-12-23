import {
  AmbulanceVehicle,
  GoogleSheetsConfig,
  InspectionRecord,
  UserProfile,
  VehicleDamageItem,
  FuelLogRecord,
  EquipmentInspectionRecord,
  EquipmentRequisitionRecord,
  ShiftSwapRecord,
  StockItemRecord,
  StockMovementRecord,
  StockMovementType,
  PrintRecordMeta,
} from '../types';
import { createFreshChecklist } from '../data/defaultChecklist';
import { EQUIPMENT_REQUISITION_CATALOG } from '../data/equipmentRequisition';

const VEHICLES_STORAGE_KEY = 'bls_vehicles_fleet_v1';
const INSPECTIONS_STORAGE_KEY = 'bls_inspections_history_v1';
const CURRENT_USER_KEY = 'bls_current_user_v1';
const GSHEETS_CONFIG_KEY = 'bls_gsheets_config_v1';

export const DEFAULT_SPREADSHEET_ID = '10EdMnTOWwjj29DWxo5m0YZ_8MtfnekkMQApTaqosRiQ';
export const DEFAULT_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit`;
export const DEFAULT_DRIVE_FOLDER_ID = '1WjucI6gr3D-bgeZBXI6oqBgpJ01VHwS9';
export const DEFAULT_DRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${DEFAULT_DRIVE_FOLDER_ID}`;
export const DEFAULT_IMAGE_DRIVE_FOLDER_ID = '1SyOz2lK-1XxLoZRV9ZbloLUilgYizIc-';
export const DEFAULT_IMAGE_DRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${DEFAULT_IMAGE_DRIVE_FOLDER_ID}`;
export const DEFAULT_APPS_SCRIPT_URL = (
  import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwwGwchVxpUSAouAzvDwB8aPd0LAQKYQMZeUrV2UrgwoIB03KNkdVn243-x4a4Y5XtWgw/exec'
).trim();

/**
 * Normalize legacy ambulance plate number (กค 8816 ชุมพร -> กบ 327 ชุมพร) across all records.
 */
export function normalizePlateNumber(plate?: string): string {
  if (!plate) return '';
  return plate
    .replace(/กค\s*8816\s*ชุมพร/g, 'กบ 327 ชุมพร')
    .replace(/กค\s*8816/g, 'กบ 327 ชุมพร');
}

// Clean SVG ambulance illustration placeholder
export function generateSvgCarPlaceholder(label: string, angle: string, color = '#2563eb'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
    <rect width="600" height="400" fill="#0f172a" />
    <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
      <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#1e293b" stroke-width="1"/>
    </pattern>
    <rect width="600" height="400" fill="url(#grid)" />
    
    <!-- Vehicle Body -->
    <rect x="90" y="140" width="420" height="150" rx="20" fill="#f8fafc" stroke="#cbd5e1" stroke-width="4"/>
    <rect x="130" y="160" width="100" height="50" rx="8" fill="#38bdf8" opacity="0.3"/>
    <rect x="250" y="160" width="110" height="50" rx="8" fill="#38bdf8" opacity="0.3"/>
    <rect x="380" y="160" width="100" height="50" rx="8" fill="#38bdf8" opacity="0.3"/>
    
    <!-- Emergency Light Bar -->
    <rect x="230" y="120" width="140" height="20" rx="6" fill="#ef4444"/>
    <rect x="290" y="120" width="80" height="20" rx="6" fill="#3b82f6"/>
    <circle cx="260" cy="130" r="4" fill="#ffffff" opacity="0.8"/>
    <circle cx="330" cy="130" r="4" fill="#ffffff" opacity="0.8"/>
    
    <!-- Star of Life / Cross -->
    <circle cx="300" cy="225" r="28" fill="${color}" opacity="0.9"/>
    <rect x="293" y="205" width="14" height="40" fill="#ffffff" rx="2"/>
    <rect x="280" y="218" width="40" height="14" fill="#ffffff" rx="2"/>
    
    <!-- Wheels -->
    <circle cx="170" cy="290" r="34" fill="#1e293b" stroke="#475569" stroke-width="6"/>
    <circle cx="170" cy="290" r="14" fill="#94a3b8"/>
    <circle cx="430" cy="290" r="34" fill="#1e293b" stroke="#475569" stroke-width="6"/>
    <circle cx="430" cy="290" r="14" fill="#94a3b8"/>
    
    <!-- Label Banner -->
    <rect x="150" y="335" width="300" height="36" rx="8" fill="#1e293b" stroke="#334155" stroke-width="1"/>
    <text x="300" y="358" font-family="sans-serif" font-size="15" font-weight="bold" fill="#38bdf8" text-anchor="middle">
      ${label} · ${angle}
    </text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Single Source of Truth: All vehicles and inspections originate strictly from Google Drive & Sheets (No Mock Demo Data)
export const INITIAL_VEHICLES: AmbulanceVehicle[] = [];

export const INITIAL_INSPECTIONS: InspectionRecord[] = [];

const STAFF_STORAGE_KEY = 'bls_staff_members_v1';

export const INITIAL_STAFF: UserProfile[] = [];

export const DEFAULT_USER: UserProfile = {
  id: 'current-operator',
  name: 'เจ้าหน้าที่กู้ชีพ',
  role: 'staff',
  employeeId: 'EMT-001',
  status: 'active',
  email: '',
};

export const DEMO_USERS: Record<string, UserProfile> = {
  staff: DEFAULT_USER,
  executive: {
    ...DEFAULT_USER,
    id: 'current-executive',
    name: 'ผู้บริหาร (Executive)',
    role: 'executive',
    employeeId: 'EXE-001',
    position: 'ผู้บริหาร / ผู้บังคับบัญชา',
    department: 'ฝ่ายบริหาร',
  },
  admin: {
    ...DEFAULT_USER,
    id: 'current-admin',
    name: 'ผู้ดูแลระบบ (Admin)',
    role: 'admin',
    employeeId: 'ADM-001',
  },
};

export function deduplicateStaff(list: UserProfile[]): UserProfile[] {
  const map = new Map<string, UserProfile>();
  for (const item of list) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function getStoredStaff(): UserProfile[] {
  try {
    const data = localStorage.getItem(STAFF_STORAGE_KEY);
    if (!data) {
      return [];
    }
    const parsed: UserProfile[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    const clean = deduplicateStaff(parsed);
    if (clean.length !== parsed.length) {
      safeLocalStorageSetItem(STAFF_STORAGE_KEY, JSON.stringify(clean));
    }
    return clean;
  } catch (e) {
    console.error('Error loading staff from localStorage', e);
    return [];
  }
}

export function saveStaff(staffList: UserProfile[]) {
  try {
    const clean = deduplicateStaff(staffList);
    safeLocalStorageSetItem(STAFF_STORAGE_KEY, JSON.stringify(clean));
  } catch (e) {
    console.error('Error saving staff to localStorage', e);
  }
}

// Storage Access Functions
export function getStoredVehicles(): AmbulanceVehicle[] {
  try {
    const data = localStorage.getItem(VEHICLES_STORAGE_KEY);
    if (!data) {
      return [];
    }
    const parsed: AmbulanceVehicle[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    // Single Source of Truth: Purge mock demo vehicles & normalize legacy plate numbers
    const realVehicles = parsed
      .filter(
        (v) => v.id !== 'veh-01' && v.id !== 'veh-02' && v.id !== 'veh-03' && v.id !== 'veh-04'
      )
      .map((v) => ({
        ...v,
        plateNumber: normalizePlateNumber(v.plateNumber),
      }));
    if (realVehicles.length !== parsed.length || JSON.stringify(realVehicles) !== data) {
      const compactVehicles = realVehicles.map((v) => compactVehicleForLocalStorage(v, false));
      safeLocalStorageSetItem(VEHICLES_STORAGE_KEY, JSON.stringify(compactVehicles));
    }
    return realVehicles;
  } catch (e) {
    console.error('Error loading vehicles from localStorage', e);
    return [];
  }
}

export function saveVehicles(vehicles: AmbulanceVehicle[]) {
  try {
    const normalized = vehicles.map((v) =>
      compactVehicleForLocalStorage(
        {
          ...v,
          plateNumber: normalizePlateNumber(v.plateNumber),
        },
        false
      )
    );
    if (!safeLocalStorageSetItem(VEHICLES_STORAGE_KEY, JSON.stringify(normalized))) {
      const stripped = normalized.map((v) => compactVehicleForLocalStorage(v, true));
      safeLocalStorageSetItem(VEHICLES_STORAGE_KEY, JSON.stringify(stripped));
    }
  } catch (e) {
    console.error('Error saving vehicles to localStorage', e);
  }
}

import {
  idbSaveInspection,
  idbGetAllInspections,
  idbDeleteInspection,
  idbClearAllInspections,
  idbReplaceAllInspections,
} from './indexedDb';

const MAX_LOCALSTORAGE_INLINE_DATA_URL_LEN = 2000;
const MAX_INSPECTIONS_LOCALSTORAGE_CHARS = 1_200_000;

// In-memory lossless cache of full inspection records (including inline base64 photos & PDFs)
// so localStorage never has to store multi-megabyte data URIs while IndexedDB persists full records.
let memoryInspectionsCache: InspectionRecord[] | null = null;

function isLargeInlineDataUrl(value?: string): boolean {
  return Boolean(
    value && value.startsWith('data:') && value.length > MAX_LOCALSTORAGE_INLINE_DATA_URL_LEN
  );
}

function compactVehicleForLocalStorage(
  v: AmbulanceVehicle,
  forceStripInline = false
): AmbulanceVehicle {
  if (isLargeInlineDataUrl(v.imageUrl) && (v.drivePhotoUrl || forceStripInline)) {
    return {
      ...v,
      imageUrl: toDisplayableDriveImageUrl(undefined, v.drivePhotoUrl) || v.drivePhotoUrl || '',
    };
  }
  return v;
}

function compactDamageForLocalStorage(
  d: VehicleDamageItem,
  forceStripInline = false
): VehicleDamageItem {
  let changed = false;
  let nextPhotoUrl = d.photoUrl;
  if (isLargeInlineDataUrl(d.photoUrl)) {
    if (d.drivePhotoUrl) {
      nextPhotoUrl = toDisplayableDriveImageUrl(undefined, d.drivePhotoUrl) || d.drivePhotoUrl;
      changed = true;
    } else if (forceStripInline) {
      nextPhotoUrl = '';
      changed = true;
    }
  }

  let nextAdditional = d.additionalPhotos;
  if (Array.isArray(d.additionalPhotos) && d.additionalPhotos.length > 0) {
    let addChanged = false;
    const mapped = d.additionalPhotos
      .map((photo, idx) => {
        if (!isLargeInlineDataUrl(photo)) return photo;
        const driveUrl = d.driveAdditionalPhotoUrls?.[idx];
        if (driveUrl) {
          addChanged = true;
          return toDisplayableDriveImageUrl(undefined, driveUrl) || driveUrl;
        }
        if (forceStripInline) {
          addChanged = true;
          return '';
        }
        return photo;
      })
      .filter((p) => Boolean(p));
    if (addChanged) {
      nextAdditional = mapped;
      changed = true;
    }
  }

  return changed
    ? { ...d, photoUrl: nextPhotoUrl, additionalPhotos: nextAdditional }
    : d;
}

function compactFuelLogForLocalStorage(
  f: FuelLogRecord,
  forceStripInline = false
): FuelLogRecord {
  if (isLargeInlineDataUrl(f.receiptPhotoUrl) && (f.receiptDriveUrl || forceStripInline)) {
    return {
      ...f,
      receiptPhotoUrl:
        toDisplayableDriveImageUrl(undefined, f.receiptDriveUrl) || f.receiptDriveUrl || '',
    };
  }
  return f;
}

function compactInspectionForLocalStorage(
  r: InspectionRecord,
  stripChecklist = false
): InspectionRecord {
  const resolveSide = (photoVal?: string, driveUrl?: string) => {
    if (!photoVal) return toDisplayableDriveImageUrl(undefined, driveUrl) || driveUrl || '';
    if (isLargeInlineDataUrl(photoVal)) {
      return toDisplayableDriveImageUrl(undefined, driveUrl) || driveUrl || '';
    }
    return photoVal;
  };

  return {
    ...r,
    vehicleChecklist: stripChecklist ? [] : r.vehicleChecklist,
    photos: {
      front: resolveSide(r.photos?.front, r.driveLinks?.frontPhotoUrl),
      rear: resolveSide(r.photos?.rear, r.driveLinks?.rearPhotoUrl),
      left: resolveSide(r.photos?.left, r.driveLinks?.leftPhotoUrl),
      right: resolveSide(r.photos?.right, r.driveLinks?.rightPhotoUrl),
    },
    damageItems: Array.isArray(r.damageItems)
      ? r.damageItems.map((d) => compactDamageForLocalStorage(d, true))
      : undefined,
    documentAttachment: r.documentAttachment
      ? {
          name: r.documentAttachment.name,
          type: r.documentAttachment.type,
          dataUrl: isLargeInlineDataUrl(r.documentAttachment.dataUrl)
            ? r.driveLinks?.documentUrl || ''
            : r.documentAttachment.dataUrl || r.driveLinks?.documentUrl || '',
        }
      : undefined,
  };
}

/**
 * Reclaims browser localStorage space by compacting large inline base64 images
 * stored in media-heavy keys (vehicles, damages, fuel logs, inspections).
 */
function reclaimLocalStorageSpace(forceStripInline = false) {
  try {
    const rawVehicles = localStorage.getItem(VEHICLES_STORAGE_KEY);
    if (rawVehicles && rawVehicles.length > 50_000) {
      const parsed = JSON.parse(rawVehicles);
      if (Array.isArray(parsed)) {
        const compact = parsed.map((v) => compactVehicleForLocalStorage(v, forceStripInline));
        localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify(compact));
      }
    }
  } catch {
    // ignore reclaim failure
  }
  try {
    const rawDamages = localStorage.getItem(DAMAGE_RECORDS_KEY);
    if (rawDamages && rawDamages.length > 50_000) {
      const parsed = JSON.parse(rawDamages);
      if (Array.isArray(parsed)) {
        const compact = parsed.map((d) => compactDamageForLocalStorage(d, forceStripInline));
        localStorage.setItem(DAMAGE_RECORDS_KEY, JSON.stringify(compact));
      }
    }
  } catch {
    // ignore reclaim failure
  }
  try {
    const rawInspections = localStorage.getItem(INSPECTIONS_STORAGE_KEY);
    if (rawInspections && rawInspections.length > 100_000) {
      const parsed = JSON.parse(rawInspections);
      if (Array.isArray(parsed)) {
        const compact = parsed
          .slice(0, forceStripInline ? 10 : 50)
          .map((r) => compactInspectionForLocalStorage(r, forceStripInline));
        localStorage.setItem(INSPECTIONS_STORAGE_KEY, JSON.stringify(compact));
      }
    }
  } catch {
    try {
      localStorage.removeItem(INSPECTIONS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  try {
    const rawFuel = localStorage.getItem(FUEL_LOGS_KEY);
    if (rawFuel && rawFuel.length > 50_000) {
      const parsed = JSON.parse(rawFuel);
      if (Array.isArray(parsed)) {
        const compact = parsed.map((f) => compactFuelLogForLocalStorage(f, forceStripInline));
        localStorage.setItem(FUEL_LOGS_KEY, JSON.stringify(compact));
      }
    }
  } catch {
    // ignore reclaim failure
  }
}

function safeLocalStorageSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // First pass: compact already-uploaded inline images across other keys
    reclaimLocalStorageSpace(false);
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      // Second pass: aggressively strip inline images across other keys if browser quota is tight
      reclaimLocalStorageSpace(true);
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
  }
}

export function safelyPersistInspections(records: InspectionRecord[]) {
  // Always strip large inline base64 images/PDFs before writing to localStorage;
  // full lossless records are preserved in IndexedDB and in-memory cache.
  const fullCompacted = records.map((r) => compactInspectionForLocalStorage(r, false));

  const buildCandidates = (): string[] => {
    const candidates: string[] = [];
    const fullStr = JSON.stringify(fullCompacted);
    if (fullStr.length <= MAX_INSPECTIONS_LOCALSTORAGE_CHARS) {
      candidates.push(fullStr);
    }
    if (fullCompacted.length > 50) {
      const s50 = JSON.stringify(fullCompacted.slice(0, 50));
      if (s50.length <= MAX_INSPECTIONS_LOCALSTORAGE_CHARS) candidates.push(s50);
    }
    if (fullCompacted.length > 20) {
      const s20 = JSON.stringify(fullCompacted.slice(0, 20));
      if (s20.length <= MAX_INSPECTIONS_LOCALSTORAGE_CHARS) candidates.push(s20);
    }
    const ultra15 = JSON.stringify(
      records.slice(0, 15).map((r) => compactInspectionForLocalStorage(r, true))
    );
    candidates.push(ultra15);
    const ultra5 = JSON.stringify(
      records.slice(0, 5).map((r) => compactInspectionForLocalStorage(r, true))
    );
    candidates.push(ultra5);
    return candidates;
  };

  for (const payload of buildCandidates()) {
    if (safeLocalStorageSetItem(INSPECTIONS_STORAGE_KEY, payload)) {
      return;
    }
  }

  // Last resort: remove stale localStorage cache cleanly so IndexedDB remains the sole local store
  try {
    localStorage.removeItem(INSPECTIONS_STORAGE_KEY);
  } catch {
    // ignore storage removal failure
  }
}

export function getStoredInspections(): InspectionRecord[] {
  if (memoryInspectionsCache !== null) {
    return [...memoryInspectionsCache];
  }
  try {
    const data = localStorage.getItem(INSPECTIONS_STORAGE_KEY);
    if (!data) {
      return [];
    }
    const parsed: InspectionRecord[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    // Single Source of Truth: Purge mock demo inspections & normalize legacy plate numbers
    let plateChanged = false;
    const realInspections = parsed
      .filter((i) => i.id !== 'insp-20261107-001' && i.id !== 'insp-20261106-002')
      .map((i) => {
        const nextPlate = normalizePlateNumber(i.plateNumber);
        if (nextPlate !== i.plateNumber) plateChanged = true;
        return nextPlate !== i.plateNumber ? { ...i, plateNumber: nextPlate } : i;
      });
    if (realInspections.length !== parsed.length || plateChanged) {
      safelyPersistInspections(realInspections);
    }
    return realInspections;
  } catch (e) {
    console.error('Error loading inspections from localStorage', e);
    return [];
  }
}

export function saveInspectionRecord(record: InspectionRecord): InspectionRecord[] {
  const current = getStoredInspections();
  const updated = [record, ...current.filter((r) => r.id !== record.id)];
  memoryInspectionsCache = [...updated];

  // Always save full lossless record to IndexedDB (safe from localStorage quota limits)
  idbSaveInspection(record).catch((err) => console.warn('IDB save warning:', err));

  // Safely persist compact cache to localStorage with quota protection
  safelyPersistInspections(updated);

  // Update vehicle's last inspection date and status
  const vehicles = getStoredVehicles();
  const targetVeh = vehicles.find((v) => v.id === record.vehicleId);
  if (targetVeh) {
    targetVeh.lastInspectionDate = record.uploadTimestamp;
    const roleLabel =
      record.inspectorRole === 'admin'
        ? 'Admin'
        : record.inspectorRole === 'executive'
        ? 'Executive'
        : 'Staff';
    targetVeh.lastInspector = `${record.inspectorName} (${roleLabel})`;
    targetVeh.currentOdometer = record.odometerReading;
    if (record.overallStatus === 'needs_repair') {
      targetVeh.status = 'maintenance';
    } else if (record.overallStatus === 'issue_found') {
      targetVeh.status = 'issue_found';
    } else {
      targetVeh.status = 'available';
    }
    saveVehicles(vehicles);
  }

  return updated;
}

export function updateInspectionRecord(updatedRecord: InspectionRecord) {
  const list = getStoredInspections();
  const idx = list.findIndex((r) => r.id === updatedRecord.id);
  if (idx >= 0) {
    list[idx] = updatedRecord;
  } else {
    list.unshift(updatedRecord);
  }
  memoryInspectionsCache = [...list];
  safelyPersistInspections(list);
  idbSaveInspection(updatedRecord).catch((err) => console.warn('IDB update warning:', err));
}

export function deleteInspectionRecord(recordId: string): InspectionRecord[] {
  const list = getStoredInspections().filter((r) => r.id !== recordId);
  memoryInspectionsCache = [...list];
  safelyPersistInspections(list);
  idbDeleteInspection(recordId).catch((err) => console.warn('IDB delete warning:', err));
  return list;
}

export function clearAllInspectionRecords(): InspectionRecord[] {
  memoryInspectionsCache = [];
  safelyPersistInspections([]);
  idbClearAllInspections().catch((err) => console.warn('IDB clear warning:', err));
  return [];
}

export function replaceAllInspections(records: InspectionRecord[]): InspectionRecord[] {
  memoryInspectionsCache = [...records];
  safelyPersistInspections(records);
  idbReplaceAllInspections(records).catch((err) => console.warn('IDB replaceAll warning:', err));
  return records;
}

function pickBestSidePhoto(a?: string, b?: string, driveUrl?: string): string {
  const isInlinePhoto = (val?: string) =>
    Boolean(val && val.startsWith('data:image/') && !val.startsWith('data:image/svg+xml'));
  if (isInlinePhoto(a)) return a as string;
  if (isInlinePhoto(b)) return b as string;
  return (
    (a && a.trim()) ||
    (b && b.trim()) ||
    toDisplayableDriveImageUrl(undefined, driveUrl) ||
    ''
  );
}

export function mergeInspectionRecordMedia(
  primary: InspectionRecord,
  secondary?: InspectionRecord
): InspectionRecord {
  if (!secondary) return primary;
  const mergedDriveLinks = {
    ...(secondary.driveLinks || {}),
    ...(primary.driveLinks || {}),
  };
  return {
    ...primary,
    photos: {
      front: pickBestSidePhoto(
        primary.photos?.front,
        secondary.photos?.front,
        mergedDriveLinks.frontPhotoUrl
      ),
      rear: pickBestSidePhoto(
        primary.photos?.rear,
        secondary.photos?.rear,
        mergedDriveLinks.rearPhotoUrl
      ),
      left: pickBestSidePhoto(
        primary.photos?.left,
        secondary.photos?.left,
        mergedDriveLinks.leftPhotoUrl
      ),
      right: pickBestSidePhoto(
        primary.photos?.right,
        secondary.photos?.right,
        mergedDriveLinks.rightPhotoUrl
      ),
    },
    documentAttachment:
      primary.documentAttachment?.dataUrl
        ? primary.documentAttachment
        : secondary.documentAttachment || primary.documentAttachment,
    driveLinks: Object.keys(mergedDriveLinks).length > 0 ? mergedDriveLinks : undefined,
  };
}

export async function syncInspectionsFromIndexedDb(): Promise<InspectionRecord[]> {
  const localRecords = getStoredInspections();
  try {
    const idbRecords = await idbGetAllInspections();
    if (idbRecords && idbRecords.length > 0) {
      const localMap = new Map(localRecords.map((r) => [r.id, r]));
      const idbMap = new Map(idbRecords.map((r) => [r.id, r]));
      const merged: InspectionRecord[] = idbRecords.map((idbRec) => {
        const mergedRec = mergeInspectionRecordMedia(idbRec, localMap.get(idbRec.id));
        const nextPlate = normalizePlateNumber(mergedRec.plateNumber);
        return nextPlate !== mergedRec.plateNumber ? { ...mergedRec, plateNumber: nextPlate } : mergedRec;
      });
      for (const loc of localRecords) {
        if (!idbMap.has(loc.id)) {
          merged.push(loc);
        }
      }
      merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      memoryInspectionsCache = [...merged];
      return merged;
    }
  } catch (e) {
    console.warn('Sync from IDB error:', e);
  }
  memoryInspectionsCache = [...localRecords];
  return localRecords;
}

export function clearAllSystemData(clearVehiclesAndStaff = false) {
  try {
    memoryInspectionsCache = [];
    localStorage.setItem(INSPECTIONS_STORAGE_KEY, JSON.stringify([]));
    idbClearAllInspections().catch(() => {});
    if (clearVehiclesAndStaff) {
      localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify([]));
    }
  } catch (e) {
    console.error(e);
  }
}

export function resetToInitialDemoData() {
  try {
    memoryInspectionsCache = null;
    localStorage.removeItem(VEHICLES_STORAGE_KEY);
    localStorage.removeItem(INSPECTIONS_STORAGE_KEY);
    localStorage.removeItem(STAFF_STORAGE_KEY);
    localStorage.removeItem(DAMAGE_RECORDS_KEY);
    localStorage.removeItem(FUEL_LOGS_KEY);
    localStorage.removeItem(EQUIPMENT_INSPECTIONS_KEY);
    localStorage.removeItem(EQUIPMENT_REQUISITIONS_KEY);
    localStorage.removeItem(SHIFT_SWAP_RECORDS_KEY);
    localStorage.removeItem(STOCK_ITEMS_KEY);
    localStorage.removeItem(STOCK_MOVEMENTS_KEY);
    localStorage.removeItem(PRINTED_RECORDS_KEY);
    idbClearAllInspections().catch(() => {});
  } catch (e) {
    console.error(e);
  }
}

export function getCurrentUser(): UserProfile {
  try {
    const data = localStorage.getItem(CURRENT_USER_KEY);
    if (!data) {
      return DEMO_USERS.staff;
    }
    return JSON.parse(data);
  } catch (e) {
    return DEMO_USERS.staff;
  }
}

export function setCurrentUser(user: UserProfile) {
  try {
    safeLocalStorageSetItem(CURRENT_USER_KEY, JSON.stringify(user));
  } catch (e) {
    console.error(e);
  }
}

export function getGoogleSheetsConfig(): GoogleSheetsConfig {
  const defaults: GoogleSheetsConfig = {
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: DEFAULT_SPREADSHEET_URL,
    driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
    driveFolderUrl: DEFAULT_DRIVE_FOLDER_URL,
    imageDriveFolderId: DEFAULT_IMAGE_DRIVE_FOLDER_ID,
    imageDriveFolderUrl: DEFAULT_IMAGE_DRIVE_FOLDER_URL,
    appsScriptUrl: DEFAULT_APPS_SCRIPT_URL,
    autoSync: true,
  };
  try {
    const data = localStorage.getItem(GSHEETS_CONFIG_KEY);
    if (!data) {
      return defaults;
    }
    const parsed: GoogleSheetsConfig = JSON.parse(data);
    const resolvedSheetId = parsed.spreadsheetId || DEFAULT_SPREADSHEET_ID;
    const resolvedFolderId = parsed.driveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    const resolvedImageFolderId = parsed.imageDriveFolderId || DEFAULT_IMAGE_DRIVE_FOLDER_ID;
    return {
      ...defaults,
      ...parsed,
      spreadsheetId: resolvedSheetId,
      spreadsheetUrl:
        parsed.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`,
      driveFolderId: resolvedFolderId,
      driveFolderUrl:
        parsed.driveFolderUrl || `https://drive.google.com/drive/folders/${resolvedFolderId}`,
      imageDriveFolderId: resolvedImageFolderId,
      imageDriveFolderUrl:
        parsed.imageDriveFolderUrl ||
        `https://drive.google.com/drive/folders/${resolvedImageFolderId}`,
      appsScriptUrl: (parsed.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL).trim(),
    };
  } catch (e) {
    return defaults;
  }
}

export function saveGoogleSheetsConfig(config: GoogleSheetsConfig) {
  try {
    const resolvedSheetId = config.spreadsheetId || DEFAULT_SPREADSHEET_ID;
    const resolvedFolderId = config.driveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    const resolvedImageFolderId = config.imageDriveFolderId || DEFAULT_IMAGE_DRIVE_FOLDER_ID;
    const normalized: GoogleSheetsConfig = {
      ...config,
      spreadsheetId: resolvedSheetId,
      spreadsheetUrl:
        config.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`,
      driveFolderId: resolvedFolderId,
      driveFolderUrl:
        config.driveFolderUrl || `https://drive.google.com/drive/folders/${resolvedFolderId}`,
      imageDriveFolderId: resolvedImageFolderId,
      imageDriveFolderUrl:
        config.imageDriveFolderUrl ||
        `https://drive.google.com/drive/folders/${resolvedImageFolderId}`,
      appsScriptUrl: (config.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL).trim(),
    };
    safeLocalStorageSetItem(GSHEETS_CONFIG_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.error(e);
  }
}

// ============================================
// รอยรอบตัวรถ (Damage Records) Persistence
// ============================================
const DAMAGE_RECORDS_KEY = 'bls_vehicle_damages_v1';

export function generateSvgDamagePlaceholder(area: string, description: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
    <rect width="600" height="450" fill="#1e293b" />
    <circle cx="300" cy="190" r="100" fill="#334155" stroke="#f59e0b" stroke-width="4" stroke-dasharray="8 6"/>
    <path d="M 240 170 Q 290 220 360 180 M 270 150 L 330 230" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>
    <text x="300" y="330" fill="#f8fafc" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">
      ตำแหน่ง: ${area}
    </text>
    <text x="300" y="365" fill="#94a3b8" font-size="14" font-family="sans-serif" text-anchor="middle">
      ${description}
    </text>
    <rect x="20" y="20" width="130" height="32" rx="6" fill="#ef4444" opacity="0.9"/>
    <text x="85" y="41" fill="#ffffff" font-size="12" font-weight="bold" font-family="sans-serif" text-anchor="middle">
      รอยแผลตัวรถ
    </text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Single Source of Truth: All damage records originate strictly from Google Drive & Sheets
export const INITIAL_DAMAGE_ITEMS: VehicleDamageItem[] = [];

export function getStoredDamageRecords(): VehicleDamageItem[] {
  try {
    const data = localStorage.getItem(DAMAGE_RECORDS_KEY);
    if (!data) {
      return [];
    }
    const parsed: VehicleDamageItem[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];

    // Purge mock demo items ('dmg-01', 'dmg-02', 'dmg-03') & normalize legacy plate numbers
    let plateChanged = false;
    const realItems = parsed
      .filter((d) => d.id !== 'dmg-01' && d.id !== 'dmg-02' && d.id !== 'dmg-03')
      .map((d) => {
        const nextPlate = normalizePlateNumber(d.plateNumber);
        if (nextPlate !== d.plateNumber) plateChanged = true;
        return nextPlate !== d.plateNumber ? { ...d, plateNumber: nextPlate } : d;
      });
    if (realItems.length !== parsed.length || plateChanged) {
      const compactDamages = realItems.map((d) => compactDamageForLocalStorage(d, false));
      safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(compactDamages));
    }
    return realItems;
  } catch (e) {
    console.error('Error loading damage records', e);
    return [];
  }
}

export function saveDamageRecord(item: VehicleDamageItem): VehicleDamageItem[] {
  try {
    const list = getStoredDamageRecords();
    const idx = list.findIndex((d) => d.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.unshift(item);
    }
    const compacted = list.map((d) => compactDamageForLocalStorage(d, false));
    if (!safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(compacted))) {
      const stripped = compacted.map((d) => compactDamageForLocalStorage(d, true));
      safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(stripped));
    }
    return list;
  } catch (e) {
    console.error('Error saving damage record', e);
    return getStoredDamageRecords();
  }
}

export function saveAllDamageRecords(records: VehicleDamageItem[]) {
  try {
    const compacted = records.map((d) => compactDamageForLocalStorage(d, false));
    if (!safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(compacted))) {
      const stripped = compacted.map((d) => compactDamageForLocalStorage(d, true));
      safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(stripped));
    }
  } catch (e) {
    console.error('Error saving all damage records', e);
  }
}

export function deleteDamageRecord(id: string): VehicleDamageItem[] {
  try {
    const list = getStoredDamageRecords().filter((d) => d.id !== id);
    const compacted = list.map((d) => compactDamageForLocalStorage(d, false));
    safeLocalStorageSetItem(DAMAGE_RECORDS_KEY, JSON.stringify(compacted));
    return list;
  } catch (e) {
    console.error('Error deleting damage record', e);
    return getStoredDamageRecords();
  }
}

// ============================================
// ประวัติการเติมน้ำมัน (Fuel Log) Persistence
// ============================================
const FUEL_LOGS_KEY = 'bls_fuel_logs_v1';

// Single Source of Truth: All fuel logs originate strictly from Google Drive & Sheets
export const INITIAL_FUEL_LOGS: FuelLogRecord[] = [];

export function parseFuelDateTimestamp(fuelDate?: string, fallback = 0): number {
  if (!fuelDate) return fallback;
  const trimmed = String(fuelDate).trim();
  if (!trimmed) return fallback;

  // Format: DD/MM/YYYY [HH:mm[:ss]] (supports Buddhist Era years >= 2400)
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year >= 2400) year -= 543;
    const hour = dmyMatch[4] ? Number(dmyMatch[4]) : 0;
    const minute = dmyMatch[5] ? Number(dmyMatch[5]) : 0;
    const second = dmyMatch[6] ? Number(dmyMatch[6]) : 0;
    const ts = new Date(year, month - 1, day, hour, minute, second).getTime();
    if (Number.isFinite(ts)) return ts;
  }

  // Format: YYYY-MM-DD [HH:mm[:ss]] (supports Buddhist Era years >= 2400)
  const ymdMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (ymdMatch) {
    let year = Number(ymdMatch[1]);
    if (year >= 2400) year -= 543;
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const hour = ymdMatch[4] ? Number(ymdMatch[4]) : 0;
    const minute = ymdMatch[5] ? Number(ymdMatch[5]) : 0;
    const second = ymdMatch[6] ? Number(ymdMatch[6]) : 0;
    const ts = new Date(year, month - 1, day, hour, minute, second).getTime();
    if (Number.isFinite(ts)) return ts;
  }

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Recalculates previousOdometer, distanceDriven, kmPerLiter, costPerKm, and pricePerLiter
 * deterministically per vehicle in ascending odometer order, then sorts newest-first.
 */
export function recalculateFuelLogs(logs: FuelLogRecord[]): FuelLogRecord[] {
  if (!Array.isArray(logs) || logs.length === 0) return [];

  const groups = new Map<string, FuelLogRecord[]>();
  for (const raw of logs) {
    if (!raw) continue;
    const normalized: FuelLogRecord = {
      ...raw,
      plateNumber: normalizePlateNumber(raw.plateNumber),
      odometer: Number.isFinite(Number(raw.odometer)) && Number(raw.odometer) > 0 ? Number(raw.odometer) : 0,
      liters: Number.isFinite(Number(raw.liters)) && Number(raw.liters) > 0 ? Number(raw.liters) : 0,
      totalCost: Number.isFinite(Number(raw.totalCost)) && Number(raw.totalCost) > 0 ? Number(raw.totalCost) : 0,
    };
    const key =
      (normalized.vehicleCode || '').trim().toUpperCase() ||
      (normalized.vehicleId || '').trim() ||
      'UNKNOWN';
    const arr = groups.get(key);
    if (arr) {
      arr.push(normalized);
    } else {
      groups.set(key, [normalized]);
    }
  }

  const result: FuelLogRecord[] = [];
  for (const group of groups.values()) {
    // Sort ascending by odometer (for positive odometer readings), breaking ties by fuelDate then createdAt
    const sortedAsc = [...group].sort((a, b) => {
      if (a.odometer > 0 && b.odometer > 0 && a.odometer !== b.odometer) {
        return a.odometer - b.odometer;
      }
      const tsA = parseFuelDateTimestamp(a.fuelDate, a.createdAt || 0);
      const tsB = parseFuelDateTimestamp(b.fuelDate, b.createdAt || 0);
      if (tsA !== tsB) return tsA - tsB;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    let lastValidOdometer: number | undefined = undefined;
    for (const curr of sortedAsc) {
      const pricePerLiter =
        curr.totalCost > 0 && curr.liters > 0
          ? Number((curr.totalCost / curr.liters).toFixed(2))
          : curr.pricePerLiter && Number.isFinite(curr.pricePerLiter) && curr.pricePerLiter > 0
          ? Number(curr.pricePerLiter.toFixed(2))
          : undefined;

      if (lastValidOdometer !== undefined && curr.odometer > lastValidOdometer) {
        const distanceDriven = Number((curr.odometer - lastValidOdometer).toFixed(2));
        const kmPerLiter =
          curr.liters > 0 ? Number((distanceDriven / curr.liters).toFixed(2)) : undefined;
        const costPerKm =
          curr.totalCost > 0 ? Number((curr.totalCost / distanceDriven).toFixed(2)) : undefined;

        result.push({
          ...curr,
          previousOdometer: lastValidOdometer,
          distanceDriven,
          kmPerLiter,
          costPerKm,
          pricePerLiter,
        });
      } else {
        // First/baseline fill-up (or duplicate/missing odometer): cannot compute interval distance or km/L
        result.push({
          ...curr,
          previousOdometer: undefined,
          distanceDriven: undefined,
          kmPerLiter: undefined,
          costPerKm: undefined,
          pricePerLiter,
        });
      }

      if (curr.odometer > 0) {
        lastValidOdometer = curr.odometer;
      }
    }
  }

  // Sort newest-first by fuelDate, then odometer descending, then createdAt descending
  result.sort((a, b) => {
    const tsA = parseFuelDateTimestamp(a.fuelDate, a.createdAt || 0);
    const tsB = parseFuelDateTimestamp(b.fuelDate, b.createdAt || 0);
    if (tsB !== tsA) return tsB - tsA;
    if ((b.odometer || 0) !== (a.odometer || 0)) return (b.odometer || 0) - (a.odometer || 0);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  return result;
}

export interface FuelEfficiencySummary {
  totalLitersAll: number;
  totalCostAll: number;
  totalDistanceAll: number;
  measuredLogsCount: number;
  measuredDistance: number;
  measuredLiters: number;
  measuredCost: number;
  avgKmPerLiter: number;
  avgCostPerKm: number;
}

/**
 * Computes distance-weighted average fuel efficiency strictly from fill-up intervals
 * that have both a valid distanceDriven (> 0) and liters (> 0), excluding baseline fill-up liters.
 */
export function computeFuelEfficiencySummary(logs: FuelLogRecord[]): FuelEfficiencySummary {
  let totalLitersAll = 0;
  let totalCostAll = 0;
  let totalDistanceAll = 0;
  let measuredLogsCount = 0;
  let measuredDistance = 0;
  let measuredLiters = 0;
  let measuredCost = 0;

  for (const log of logs) {
    const liters = Number(log.liters) || 0;
    const cost = Number(log.totalCost) || 0;
    const dist = Number(log.distanceDriven) || 0;

    if (liters > 0) totalLitersAll += liters;
    if (cost > 0) totalCostAll += cost;
    if (dist > 0) totalDistanceAll += dist;

    if (dist > 0 && liters > 0) {
      measuredLogsCount += 1;
      measuredDistance += dist;
      measuredLiters += liters;
      if (cost > 0) measuredCost += cost;
    }
  }

  const avgKmPerLiter =
    measuredLiters > 0 && measuredDistance > 0
      ? Number((measuredDistance / measuredLiters).toFixed(2))
      : 0;
  const avgCostPerKm =
    measuredCost > 0 && measuredDistance > 0
      ? Number((measuredCost / measuredDistance).toFixed(2))
      : 0;

  return {
    totalLitersAll: Number(totalLitersAll.toFixed(2)),
    totalCostAll: Number(totalCostAll.toFixed(2)),
    totalDistanceAll: Number(totalDistanceAll.toFixed(2)),
    measuredLogsCount,
    measuredDistance: Number(measuredDistance.toFixed(2)),
    measuredLiters: Number(measuredLiters.toFixed(2)),
    measuredCost: Number(measuredCost.toFixed(2)),
    avgKmPerLiter,
    avgCostPerKm,
  };
}

export function getStoredFuelLogs(): FuelLogRecord[] {
  try {
    const data = localStorage.getItem(FUEL_LOGS_KEY);
    if (!data) {
      return [];
    }
    const parsed: FuelLogRecord[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    // Single Source of Truth: Purge mock demo fuel logs, normalize plates, and recalculate odometer chain
    const realLogs = parsed.filter(
      (f) =>
        f.id !== 'fuel-01' &&
        f.id !== 'fuel-02' &&
        f.id !== 'fuel-03' &&
        f.id !== 'fuel-04' &&
        f.id !== 'fuel-05'
    );
    const recalculated = recalculateFuelLogs(realLogs);
    const serialized = JSON.stringify(recalculated);
    if (serialized !== data) {
      const compactFuel = recalculated.map((f) => compactFuelLogForLocalStorage(f, false));
      safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(compactFuel));
    }
    return recalculated;
  } catch (e) {
    console.error('Error loading fuel logs', e);
    return [];
  }
}

/**
 * Get the latest recorded fuel odometer for a given vehicle
 */
export function getLatestFuelOdometer(vehicleId: string): number | null {
  const logs = getStoredFuelLogs().filter((l) => l.vehicleId === vehicleId);
  if (logs.length === 0) return null;
  // Sort descending by odometer
  logs.sort((a, b) => b.odometer - a.odometer);
  return logs[0].odometer;
}

export function saveFuelLog(record: FuelLogRecord): FuelLogRecord[] {
  try {
    const list = getStoredFuelLogs();
    const idx = list.findIndex((f) => f.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    const recalculated = recalculateFuelLogs(list);
    const compacted = recalculated.map((f) => compactFuelLogForLocalStorage(f, false));
    if (!safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(compacted))) {
      const stripped = compacted.map((f) => compactFuelLogForLocalStorage(f, true));
      safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(stripped));
    }
    return recalculated;
  } catch (e) {
    console.error('Error saving fuel log', e);
    return getStoredFuelLogs();
  }
}

export function deleteFuelLog(id: string): FuelLogRecord[] {
  try {
    const list = getStoredFuelLogs().filter((f) => f.id !== id);
    const recalculated = recalculateFuelLogs(list);
    const compacted = recalculated.map((f) => compactFuelLogForLocalStorage(f, false));
    safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(compacted));
    return recalculated;
  } catch (e) {
    console.error('Error deleting fuel log', e);
    return getStoredFuelLogs();
  }
}

export function saveAllFuelLogs(logs: FuelLogRecord[]): FuelLogRecord[] {
  const recalculated = recalculateFuelLogs(logs);
  try {
    const compacted = recalculated.map((f) => compactFuelLogForLocalStorage(f, false));
    if (!safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(compacted))) {
      const stripped = compacted.map((f) => compactFuelLogForLocalStorage(f, true));
      safeLocalStorageSetItem(FUEL_LOGS_KEY, JSON.stringify(stripped));
    }
  } catch (e) {
    console.error('Error saving all fuel logs', e);
  }
  return recalculated;
}

export function extractGoogleDriveFileId(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  const fileMatch =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
    trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  return fileMatch?.[1];
}

/**
 * Converts a Google Drive webViewLink or raw image URL into a displayable <img> src
 */
export function toDisplayableDriveImageUrl(rawUrl?: string, driveUrl?: string): string | undefined {
  const isSvg = (u?: string) => Boolean(u && u.startsWith('data:image/svg+xml'));
  if (rawUrl && !isSvg(rawUrl)) {
    if (
      rawUrl.startsWith('data:image/') ||
      rawUrl.startsWith('blob:') ||
      (rawUrl.startsWith('http') &&
        !rawUrl.includes('drive.google.com/file/d/') &&
        !rawUrl.includes('drive.google.com/open') &&
        !rawUrl.includes('drive.google.com/uc'))
    ) {
      return rawUrl;
    }
  }
  const target = (rawUrl && !isSvg(rawUrl) ? rawUrl : undefined) || driveUrl;
  if (target) {
    const fileId = extractGoogleDriveFileId(target);
    if (fileId) {
      return `https://lh3.googleusercontent.com/d/${fileId}=w1200`;
    }
    if (target.startsWith('http') || target.startsWith('data:')) {
      return target;
    }
  }
  return rawUrl || undefined;
}

/**
 * Returns an ordered list of image URLs to attempt when loading historical inspection/damage photos
 */
export function getDriveImageFallbackUrls(rawUrl?: string, driveUrl?: string): string[] {
  const candidates: string[] = [];
  const pushUnique = (u?: string) => {
    if (u && u.trim() && !candidates.includes(u.trim())) {
      candidates.push(u.trim());
    }
  };

  if (rawUrl && (rawUrl.startsWith('data:image/') || rawUrl.startsWith('blob:'))) {
    pushUnique(rawUrl);
  }

  const primary = toDisplayableDriveImageUrl(rawUrl, driveUrl);
  pushUnique(primary);

  const fileId = extractGoogleDriveFileId(rawUrl) || extractGoogleDriveFileId(driveUrl);
  if (fileId) {
    pushUnique(`https://lh3.googleusercontent.com/d/${fileId}=w1200`);
    pushUnique(`https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`);
    pushUnique(`https://drive.google.com/uc?export=view&id=${fileId}`);
  }

  return candidates;
}

// ============================================
// ตรวจความพร้อมอุปกรณ์หน่วยปฏิบัติการแพทย์ระดับพื้นฐาน (กู้ชีพ อบต.หงษ์เจริญ)
// ============================================
const EQUIPMENT_INSPECTIONS_KEY = 'bls_equipment_inspections_v1';

export function getStoredEquipmentInspections(): EquipmentInspectionRecord[] {
  try {
    const data = localStorage.getItem(EQUIPMENT_INSPECTIONS_KEY);
    if (!data) return [];
    const parsed: EquipmentInspectionRecord[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    let plateChanged = false;
    const normalized = parsed.map((r) => {
      if (!r.plateNumber) return r;
      const nextPlate = normalizePlateNumber(r.plateNumber);
      if (nextPlate !== r.plateNumber) plateChanged = true;
      return nextPlate !== r.plateNumber ? { ...r, plateNumber: nextPlate } : r;
    });
    if (plateChanged) {
      safeLocalStorageSetItem(EQUIPMENT_INSPECTIONS_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch (e) {
    console.error('Error loading equipment inspections from localStorage', e);
    return [];
  }
}

export function saveEquipmentInspection(record: EquipmentInspectionRecord): EquipmentInspectionRecord[] {
  try {
    const list = getStoredEquipmentInspections();
    const idx = list.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    safeLocalStorageSetItem(EQUIPMENT_INSPECTIONS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error saving equipment inspection', e);
    return getStoredEquipmentInspections();
  }
}

export function saveAllEquipmentInspections(records: EquipmentInspectionRecord[]) {
  try {
    safeLocalStorageSetItem(EQUIPMENT_INSPECTIONS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Error saving all equipment inspections', e);
  }
}

export function deleteEquipmentInspection(id: string): EquipmentInspectionRecord[] {
  try {
    const list = getStoredEquipmentInspections().filter((r) => r.id !== id);
    safeLocalStorageSetItem(EQUIPMENT_INSPECTIONS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error deleting equipment inspection', e);
    return getStoredEquipmentInspections();
  }
}

// ============================================
// ระบบเบิกอุปกรณ์และเวชภัณฑ์ (กู้ชีพ อบต.หงษ์เจริญ)
// ============================================
const EQUIPMENT_REQUISITIONS_KEY = 'bls_equipment_requisitions_v1';

export function getStoredEquipmentRequisitions(): EquipmentRequisitionRecord[] {
  try {
    const data = localStorage.getItem(EQUIPMENT_REQUISITIONS_KEY);
    if (!data) return [];
    const parsed: EquipmentRequisitionRecord[] = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    let plateChanged = false;
    const normalized = parsed.map((r) => {
      if (!r.plateNumber) return r;
      const nextPlate = normalizePlateNumber(r.plateNumber);
      if (nextPlate !== r.plateNumber) plateChanged = true;
      return nextPlate !== r.plateNumber ? { ...r, plateNumber: nextPlate } : r;
    });
    if (plateChanged) {
      safeLocalStorageSetItem(EQUIPMENT_REQUISITIONS_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch (e) {
    console.error('Error loading equipment requisitions from localStorage', e);
    return [];
  }
}

export function saveEquipmentRequisition(record: EquipmentRequisitionRecord): EquipmentRequisitionRecord[] {
  try {
    const list = getStoredEquipmentRequisitions();
    const idx = list.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    safeLocalStorageSetItem(EQUIPMENT_REQUISITIONS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error saving equipment requisition', e);
    return getStoredEquipmentRequisitions();
  }
}

export function saveAllEquipmentRequisitions(records: EquipmentRequisitionRecord[]) {
  try {
    safeLocalStorageSetItem(EQUIPMENT_REQUISITIONS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Error saving all equipment requisitions', e);
  }
}

export function deleteEquipmentRequisition(id: string): EquipmentRequisitionRecord[] {
  try {
    const list = getStoredEquipmentRequisitions().filter((r) => r.id !== id);
    safeLocalStorageSetItem(EQUIPMENT_REQUISITIONS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error deleting equipment requisition', e);
    return getStoredEquipmentRequisitions();
  }
}

// ============================================
// สถานะการพิมพ์รายงาน (Printed Status Tracking)
// ============================================
const PRINTED_RECORDS_KEY = 'bls_printed_records_v1';

export function getStoredPrintedRecords(): Record<string, PrintRecordMeta> {
  try {
    const data = localStorage.getItem(PRINTED_RECORDS_KEY);
    if (!data) return {};
    const parsed = JSON.parse(data);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, PrintRecordMeta>;
  } catch (e) {
    console.error('Error loading printed records from localStorage', e);
    return {};
  }
}

export function savePrintedRecords(
  records: Record<string, PrintRecordMeta>
): Record<string, PrintRecordMeta> {
  try {
    safeLocalStorageSetItem(PRINTED_RECORDS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Error saving printed records to localStorage', e);
  }
  return records;
}

export function markRecordsAsPrinted(
  recordIds: string[],
  printedBy?: string
): Record<string, PrintRecordMeta> {
  const current = getStoredPrintedRecords();
  const validIds = recordIds.filter((id) => Boolean(id && id.trim()));
  if (validIds.length === 0) return current;

  const nowStr = new Date().toLocaleString('th-TH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const next: Record<string, PrintRecordMeta> = { ...current };
  for (const id of validIds) {
    const prev = next[id];
    next[id] = {
      printed: true,
      printedAt: nowStr,
      printedBy: printedBy?.trim() || prev?.printedBy || 'เจ้าหน้าที่',
      printCount: (prev?.printCount || 0) + 1,
    };
  }
  return savePrintedRecords(next);
}

export function mergePrintedRecords(
  localMap: Record<string, PrintRecordMeta>,
  cloudMap?: Record<string, PrintRecordMeta>
): Record<string, PrintRecordMeta> {
  if (!cloudMap || typeof cloudMap !== 'object') return localMap;
  const merged: Record<string, PrintRecordMeta> = { ...localMap };
  for (const [id, cloudMeta] of Object.entries(cloudMap)) {
    if (!cloudMeta || !cloudMeta.printed) continue;
    const localMeta = merged[id];
    if (!localMeta || (cloudMeta.printCount || 1) >= (localMeta.printCount || 1)) {
      merged[id] = {
        printed: true,
        printedAt: cloudMeta.printedAt || localMeta?.printedAt || '',
        printedBy: cloudMeta.printedBy || localMeta?.printedBy,
        printCount: Math.max(cloudMeta.printCount || 1, localMeta?.printCount || 1),
      };
    }
  }
  return merged;
}

// ============================================
// แบบเปลี่ยนเวรปฏิบัติงาน (การแพทย์ฉุกเฉิน อบต.หงษ์เจริญ)
// ============================================
const SHIFT_SWAP_RECORDS_KEY = 'bls_shift_swaps_v1';

export function getStoredShiftSwaps(): ShiftSwapRecord[] {
  try {
    const data = localStorage.getItem(SHIFT_SWAP_RECORDS_KEY);
    if (!data) return [];
    const parsed: ShiftSwapRecord[] = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Error loading shift swap records from localStorage', e);
    return [];
  }
}

export function saveShiftSwap(record: ShiftSwapRecord): ShiftSwapRecord[] {
  try {
    const list = getStoredShiftSwaps();
    const idx = list.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    safeLocalStorageSetItem(SHIFT_SWAP_RECORDS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error saving shift swap record', e);
    return getStoredShiftSwaps();
  }
}

export function saveAllShiftSwaps(records: ShiftSwapRecord[]) {
  try {
    safeLocalStorageSetItem(SHIFT_SWAP_RECORDS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Error saving all shift swap records', e);
  }
}

export function deleteShiftSwap(id: string): ShiftSwapRecord[] {
  try {
    const list = getStoredShiftSwaps().filter((r) => r.id !== id);
    safeLocalStorageSetItem(SHIFT_SWAP_RECORDS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error deleting shift swap record', e);
    return getStoredShiftSwaps();
  }
}

// ============================================
// สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ (EMS Inventory)
// ============================================
const STOCK_ITEMS_KEY = 'bls_stock_items_v1';
const STOCK_MOVEMENTS_KEY = 'bls_stock_movements_v1';
const DEFAULT_STOCK_LOCATION = 'คลังกู้ชีพ อบต.หงษ์เจริญ';

function inferDefaultMinQty(unit: string, name: string): number {
  if (name.includes('ออกซิเจน') || name.includes('AED') || name.includes('เฝือก') || name.includes('คลอด')) {
    return 1;
  }
  if (unit === 'กล่อง' || unit === 'แพ็ค' || unit === 'ม้วน') return 2;
  if (unit === 'ขวด' || unit === 'หลอด' || unit === 'ชุด') return 2;
  return 2;
}

export function createSeedStockItems(): StockItemRecord[] {
  const nowStr = new Date().toLocaleString('th-TH');
  return EQUIPMENT_REQUISITION_CATALOG.map((item, idx) => ({
    id: item.id,
    code: `EMS-${String(idx + 1).padStart(3, '0')}`,
    category: item.category,
    name: item.name,
    unit: item.unit,
    currentQty: 0,
    minQty: inferDefaultMinQty(item.unit, item.name),
    location: DEFAULT_STOCK_LOCATION,
    isCustom: false,
    updatedAt: nowStr,
    googleSheetsSyncStatus: 'not_connected',
  }));
}

const PIECE_UNIT_OVERRIDE_IDS = new Set([
  'req-top-gauze-3x6',
  'req-top-gauze-6x8',
  'req-top-gauze-6x12',
  'req-top-gauze-8x12',
  'req-eb-3',
  'req-eb-4',
  'req-eb-6',
]);

export function normalizeTopGauzeStockUnits(items: StockItemRecord[]): {
  items: StockItemRecord[];
  changed: boolean;
} {
  let changed = false;
  const normalized = items.map((item) => {
    const shouldBePiece =
      PIECE_UNIT_OVERRIDE_IDS.has(item.id) ||
      /ท๊อป(ก๊|ก็)อซ/.test(item.name || '') ||
      /ผ้าพันเคล็ด\s*EB/i.test(item.name || '');
    if (shouldBePiece && item.unit !== 'ชิ้น') {
      changed = true;
      return {
        ...item,
        unit: 'ชิ้น',
        googleSheetsSyncStatus: 'pending' as const,
      };
    }
    return item;
  });
  return { items: normalized, changed };
}

export function getStoredStockItems(): StockItemRecord[] {
  try {
    const data = localStorage.getItem(STOCK_ITEMS_KEY);
    if (!data) {
      const seeded = createSeedStockItems();
      safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed: StockItemRecord[] = JSON.parse(data);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = createSeedStockItems();
      safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const { items: normalized, changed } = normalizeTopGauzeStockUnits(parsed);
    if (changed) {
      safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch (e) {
    console.error('Error loading stock items from localStorage', e);
    return createSeedStockItems();
  }
}

export function saveAllStockItems(items: StockItemRecord[]) {
  try {
    safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(items));
  } catch (e) {
    console.error('Error saving all stock items', e);
  }
}

export function saveStockItem(item: StockItemRecord): StockItemRecord[] {
  try {
    const list = getStoredStockItems();
    const idx = list.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.push(item);
    }
    safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error saving stock item', e);
    return getStoredStockItems();
  }
}

export function deleteStockItem(id: string): StockItemRecord[] {
  try {
    const list = getStoredStockItems().filter((i) => i.id !== id);
    safeLocalStorageSetItem(STOCK_ITEMS_KEY, JSON.stringify(list));
    return list;
  } catch (e) {
    console.error('Error deleting stock item', e);
    return getStoredStockItems();
  }
}

export function getStoredStockMovements(): StockMovementRecord[] {
  try {
    const data = localStorage.getItem(STOCK_MOVEMENTS_KEY);
    if (!data) return [];
    const parsed: StockMovementRecord[] = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Error loading stock movements from localStorage', e);
    return [];
  }
}

export function saveAllStockMovements(records: StockMovementRecord[]) {
  try {
    safeLocalStorageSetItem(STOCK_MOVEMENTS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Error saving all stock movements', e);
  }
}

export function saveStockMovement(record: StockMovementRecord): StockMovementRecord[] {
  try {
    const list = getStoredStockMovements();
    const idx = list.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    // Keep up to 1000 recent transactions to protect localStorage quota
    const trimmed = list.slice(0, 1000);
    safeLocalStorageSetItem(STOCK_MOVEMENTS_KEY, JSON.stringify(trimmed));
    return trimmed;
  } catch (e) {
    console.error('Error saving stock movement', e);
    return getStoredStockMovements();
  }
}

function normalizeThaiStockText(input?: string): string {
  return String(input || '')
    .replace(/\u0e4d\u0e32/g, '\u0e33')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getRequisitionLineMovementKey(refNo: string | undefined, itemId: string): string {
  return `${normalizeThaiStockText(refNo)}::${itemId}`;
}

export function applyStockMovement(params: {
  itemId: string;
  type: StockMovementType;
  amount: number; // for 'in'/'out'/'requisition_dispense' this is positive qty; for 'adjust' this is the target newQty
  refNo?: string;
  recipientOrSource?: string;
  note?: string;
  operatorName: string;
  operatorRole?: UserProfile['role'];
  lotNumber?: string;
  expiryDate?: string;
}): {
  ok: boolean;
  error?: string;
  items: StockItemRecord[];
  movements: StockMovementRecord[];
  movement?: StockMovementRecord;
  updatedItem?: StockItemRecord;
} {
  const items = getStoredStockItems();
  const idx = items.findIndex((i) => i.id === params.itemId);
  if (idx < 0) {
    return {
      ok: false,
      error: 'ไม่พบรายการอุปกรณ์หรือเวชภัณฑ์นี้ในสต๊อก',
      items,
      movements: getStoredStockMovements(),
    };
  }

  const target = items[idx];
  const qtyBefore = Number(target.currentQty) || 0;
  let qtyAfter = qtyBefore;
  let qtyChange = 0;

  if (params.type === 'in') {
    const addQty = Math.max(0, Number(params.amount) || 0);
    if (addQty <= 0) {
      return {
        ok: false,
        error: 'กรุณาระบุจำนวนรับเข้ามากกว่า 0',
        items,
        movements: getStoredStockMovements(),
      };
    }
    qtyAfter = qtyBefore + addQty;
    qtyChange = addQty;
  } else if (params.type === 'out' || params.type === 'requisition_dispense') {
    const outQty = Math.max(0, Number(params.amount) || 0);
    if (outQty <= 0) {
      return {
        ok: false,
        error: 'กรุณาระบุจำนวนเบิกจ่ายมากกว่า 0',
        items,
        movements: getStoredStockMovements(),
      };
    }
    // Allow negative stock balances as requested so every real usage/requisition is recorded
    qtyAfter = qtyBefore - outQty;
    qtyChange = -outQty;
  } else {
    // adjust sets the exact counted quantity (allow negative if explicitly entered)
    const rawNewQty = Number(params.amount);
    const newQty = Number.isNaN(rawNewQty) ? qtyBefore : rawNewQty;
    qtyAfter = newQty;
    qtyChange = newQty - qtyBefore;
  }

  const now = Date.now();
  const nowStr = new Date(now).toLocaleString('th-TH');

  const updatedItem: StockItemRecord = {
    ...target,
    currentQty: qtyAfter,
    lotNumber: params.lotNumber !== undefined ? params.lotNumber : target.lotNumber,
    expiryDate: params.expiryDate !== undefined ? params.expiryDate : target.expiryDate,
    updatedAt: nowStr,
    updatedBy: params.operatorName,
    googleSheetsSyncStatus: 'pending',
  };

  const nextItems = [...items];
  nextItems[idx] = updatedItem;
  saveAllStockItems(nextItems);

  const negativeNote =
    qtyAfter < 0 && params.type !== 'in' ? ` (ยอดคงเหลือติดลบ ${qtyAfter} ${target.unit})` : '';
  const finalNote = `${params.note || ''}${negativeNote}`.trim() || undefined;

  const movement: StockMovementRecord = {
    id: `stk-mv-${now}-${Math.random().toString(36).slice(2, 6)}`,
    itemId: target.id,
    itemName: target.name,
    category: target.category,
    unit: target.unit,
    type: params.type,
    qtyChange,
    qtyBefore,
    qtyAfter,
    refNo: params.refNo,
    recipientOrSource: params.recipientOrSource,
    note: finalNote,
    operatorName: params.operatorName,
    operatorRole: params.operatorRole,
    createdAt: now,
    timestamp: nowStr,
    googleSheetsSyncStatus: 'pending',
  };

  const nextMovements = saveStockMovement(movement);

  return {
    ok: true,
    items: nextItems,
    movements: nextMovements,
    movement,
    updatedItem,
  };
}

export function deductStockFromRequisition(
  requisition: EquipmentRequisitionRecord,
  operatorName: string,
  operatorRole?: UserProfile['role']
): {
  items: StockItemRecord[];
  movements: StockMovementRecord[];
  deductedCount: number;
  skippedItems: string[];
  newMovements: StockMovementRecord[];
} {
  const res = syncAllRequisitionsToStock([requisition], operatorName, operatorRole, {
    dryRun: false,
  });
  return {
    items: res.items,
    movements: res.movements,
    deductedCount: res.deductedLinesCount,
    skippedItems: res.missingItems,
    newMovements: res.newMovements,
  };
}

export interface RequisitionStockPreviewLine {
  requisitionId: string;
  requisitionNo: string;
  requestDateFormatted: string;
  requesterName: string;
  teamLabel: string;
  itemId: string;
  itemName: string;
  unit: string;
  qtyToDeduct: number;
  qtyBefore: number;
  qtyAfter: number;
}

export interface SyncRequisitionsToStockResult {
  items: StockItemRecord[];
  movements: StockMovementRecord[];
  totalRequisitions: number;
  alreadySyncedRequisitionsCount: number;
  processedRequisitionsCount: number;
  deductedLinesCount: number;
  negativeResultCount: number;
  missingItems: string[];
  previewLines: RequisitionStockPreviewLine[];
  newMovements: StockMovementRecord[];
}

export function syncAllRequisitionsToStock(
  requisitions: EquipmentRequisitionRecord[],
  operatorName: string,
  operatorRole?: UserProfile['role'],
  options?: { dryRun?: boolean }
): SyncRequisitionsToStockResult {
  const dryRun = Boolean(options?.dryRun);
  const items = getStoredStockItems();
  const existingMovements = getStoredStockMovements();

  const recordedKeys = new Set<string>();
  const recordedRefNos = new Set<string>();
  for (const mv of existingMovements) {
    if (mv.type === 'requisition_dispense' && mv.refNo) {
      recordedKeys.add(getRequisitionLineMovementKey(mv.refNo, mv.itemId));
      recordedRefNos.add(normalizeThaiStockText(mv.refNo));
    }
  }

  const nextItems = items.map((item) => ({ ...item }));
  const newMovements: StockMovementRecord[] = [];
  const previewLines: RequisitionStockPreviewLine[] = [];
  const missingItems: string[] = [];
  let alreadySyncedRequisitionsCount = 0;
  let processedRequisitionsCount = 0;
  let deductedLinesCount = 0;
  let negativeResultCount = 0;

  const now = Date.now();
  const nowStr = new Date(now).toLocaleString('th-TH');

  // Sort oldest -> newest so qtyBefore/qtyAfter ledger progression is chronological
  const sortedReqs = [...(requisitions || [])].sort(
    (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
  );

  for (const req of sortedReqs) {
    const reqItems = Array.isArray(req.items) ? req.items : [];
    const reqNo = (req.requisitionNo || req.id || '').trim();
    if (!reqNo || reqItems.length === 0) continue;

    let reqHadAnyNewLine = false;
    let reqHadAnyExistingLine = false;

    for (const reqLine of reqItems) {
      const reqQty = Number(reqLine.requestedQty) || 0;
      if (reqQty <= 0) continue;

      let idx = nextItems.findIndex((s) => s.id === reqLine.id);
      if (idx < 0) {
        const normalizedLineName = normalizeThaiStockText(reqLine.name);
        idx = nextItems.findIndex((s) => normalizeThaiStockText(s.name) === normalizedLineName);
      }

      if (idx < 0) {
        missingItems.push(`${reqNo}: ${reqLine.name} (ไม่พบในคลังสต๊อก)`);
        continue;
      }

      const target = nextItems[idx];
      const dedupeKey = getRequisitionLineMovementKey(reqNo, target.id);
      if (recordedKeys.has(dedupeKey)) {
        reqHadAnyExistingLine = true;
        continue;
      }

      recordedKeys.add(dedupeKey);
      const qtyBefore = Number(target.currentQty) || 0;
      const qtyAfter = qtyBefore - reqQty;
      if (qtyAfter < 0) negativeResultCount += 1;

      nextItems[idx] = {
        ...target,
        currentQty: qtyAfter,
        updatedAt: nowStr,
        updatedBy: operatorName,
        googleSheetsSyncStatus: 'pending',
      };

      previewLines.push({
        requisitionId: req.id,
        requisitionNo: reqNo,
        requestDateFormatted: req.requestDateFormatted || req.uploadTimestamp || '-',
        requesterName: req.requesterName || '-',
        teamLabel: req.teamLabel || '-',
        itemId: target.id,
        itemName: target.name,
        unit: target.unit,
        qtyToDeduct: reqQty,
        qtyBefore,
        qtyAfter,
      });

      const mv: StockMovementRecord = {
        id: `stk-req-${now}-${deductedLinesCount}-${Math.random().toString(36).slice(2, 5)}`,
        itemId: target.id,
        itemName: target.name,
        category: target.category,
        unit: target.unit,
        type: 'requisition_dispense',
        qtyChange: -reqQty,
        qtyBefore,
        qtyAfter,
        refNo: reqNo,
        recipientOrSource: `${req.requesterName || '-'} (${req.teamLabel || '-'})`,
        note:
          qtyAfter < 0
            ? `ตัดสต๊อกตามใบเบิก ${reqNo} (${req.requestDateFormatted || ''}) · คงเหลือติดลบ ${qtyAfter} ${target.unit}`.trim()
            : `ตัดสต๊อกตามใบเบิก ${reqNo} (${req.requestDateFormatted || ''})`.trim(),
        operatorName,
        operatorRole,
        createdAt: now + deductedLinesCount,
        timestamp: nowStr,
        googleSheetsSyncStatus: 'pending',
      };

      newMovements.push(mv);
      deductedLinesCount += 1;
      reqHadAnyNewLine = true;
    }

    if (reqHadAnyNewLine) {
      processedRequisitionsCount += 1;
    } else if (reqHadAnyExistingLine || recordedRefNos.has(normalizeThaiStockText(reqNo))) {
      alreadySyncedRequisitionsCount += 1;
    }
  }

  let finalItems = items;
  let finalMovements = existingMovements;
  if (!dryRun && newMovements.length > 0) {
    finalItems = nextItems;
    saveAllStockItems(finalItems);
    finalMovements = [...newMovements.slice().reverse(), ...existingMovements].slice(0, 1000);
    saveAllStockMovements(finalMovements);
  }

  return {
    items: finalItems,
    movements: finalMovements,
    totalRequisitions: sortedReqs.length,
    alreadySyncedRequisitionsCount,
    processedRequisitionsCount,
    deductedLinesCount,
    negativeResultCount,
    missingItems,
    previewLines,
    newMovements,
  };
}

export function reconcileStockForEditedRequisition(
  previousReq: EquipmentRequisitionRecord | undefined,
  updatedReq: EquipmentRequisitionRecord,
  operatorName: string,
  operatorRole?: UserProfile['role']
): {
  items: StockItemRecord[];
  movements: StockMovementRecord[];
  reversedCount: number;
  deductedCount: number;
  skippedItems: string[];
  changed: boolean;
} {
  const items = getStoredStockItems();
  const existingMovements = getStoredStockMovements();

  const refCandidates = new Set<string>();
  if (previousReq?.requisitionNo) {
    refCandidates.add(normalizeThaiStockText(previousReq.requisitionNo));
  }
  if (updatedReq.requisitionNo) {
    refCandidates.add(normalizeThaiStockText(updatedReq.requisitionNo));
  }

  const nextItems = items.map((item) => ({ ...item }));
  const keptMovements: StockMovementRecord[] = [];
  let reversedCount = 0;

  const now = Date.now();
  const nowStr = new Date(now).toLocaleString('th-TH');

  for (const mv of existingMovements) {
    const normalizedRef = mv.refNo ? normalizeThaiStockText(mv.refNo) : '';
    if (mv.type === 'requisition_dispense' && normalizedRef && refCandidates.has(normalizedRef)) {
      let idx = nextItems.findIndex((s) => s.id === mv.itemId);
      if (idx < 0) {
        const normName = normalizeThaiStockText(mv.itemName);
        idx = nextItems.findIndex((s) => normalizeThaiStockText(s.name) === normName);
      }
      if (idx >= 0) {
        const restoreQty = Math.abs(Number(mv.qtyChange) || 0);
        nextItems[idx] = {
          ...nextItems[idx],
          currentQty: (Number(nextItems[idx].currentQty) || 0) + restoreQty,
          updatedAt: nowStr,
          updatedBy: operatorName,
          googleSheetsSyncStatus: 'pending',
        };
      }
      reversedCount += 1;
    } else {
      keptMovements.push(mv);
    }
  }

  const reqNo = (updatedReq.requisitionNo || updatedReq.id || '').trim();
  const newMovements: StockMovementRecord[] = [];
  const skippedItems: string[] = [];
  let deductedCount = 0;

  if (reqNo && Array.isArray(updatedReq.items)) {
    for (const reqLine of updatedReq.items) {
      const reqQty = Number(reqLine.requestedQty) || 0;
      if (reqQty <= 0) continue;

      let idx = nextItems.findIndex((s) => s.id === reqLine.id);
      if (idx < 0) {
        const normalizedLineName = normalizeThaiStockText(reqLine.name);
        idx = nextItems.findIndex((s) => normalizeThaiStockText(s.name) === normalizedLineName);
      }

      if (idx < 0) {
        skippedItems.push(`${reqNo}: ${reqLine.name} (ไม่พบในคลังสต๊อก)`);
        continue;
      }

      const target = nextItems[idx];
      const qtyBefore = Number(target.currentQty) || 0;
      const qtyAfter = qtyBefore - reqQty;

      nextItems[idx] = {
        ...target,
        currentQty: qtyAfter,
        updatedAt: nowStr,
        updatedBy: operatorName,
        googleSheetsSyncStatus: 'pending',
      };

      newMovements.push({
        id: `stk-req-${now}-${deductedCount}-${Math.random().toString(36).slice(2, 5)}`,
        itemId: target.id,
        itemName: target.name,
        category: target.category,
        unit: target.unit,
        type: 'requisition_dispense',
        qtyChange: -reqQty,
        qtyBefore,
        qtyAfter,
        refNo: reqNo,
        recipientOrSource: `${updatedReq.requesterName || '-'} (${updatedReq.teamLabel || '-'})`,
        note:
          qtyAfter < 0
            ? `ตัดสต๊อกตามใบเบิก ${reqNo} (แก้ไขแล้ว · ${updatedReq.requestDateFormatted || ''}) · คงเหลือติดลบ ${qtyAfter} ${target.unit}`.trim()
            : `ตัดสต๊อกตามใบเบิก ${reqNo} (แก้ไขแล้ว · ${updatedReq.requestDateFormatted || ''})`.trim(),
        operatorName,
        operatorRole,
        createdAt: now + deductedCount,
        timestamp: nowStr,
        googleSheetsSyncStatus: 'pending',
      });

      deductedCount += 1;
    }
  }

  const changed = reversedCount > 0 || deductedCount > 0;
  let finalItems = items;
  let finalMovements = existingMovements;
  if (changed) {
    finalItems = nextItems;
    saveAllStockItems(finalItems);
    finalMovements = [...newMovements.slice().reverse(), ...keptMovements].slice(0, 1000);
    saveAllStockMovements(finalMovements);
  }

  return {
    items: finalItems,
    movements: finalMovements,
    reversedCount,
    deductedCount,
    skippedItems,
    changed,
  };
}
