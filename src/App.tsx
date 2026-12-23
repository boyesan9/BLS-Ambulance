import React, { useState, useEffect, useRef } from 'react';
import {
  AmbulanceVehicle,
  GoogleSheetsConfig,
  InspectionRecord,
  UserProfile,
  UserRole,
  VehicleStatus,
  VehicleDamageItem,
  FuelLogRecord,
  MasterDatabasePayload,
  EquipmentInspectionRecord,
  EquipmentRequisitionRecord,
  EquipmentRequisitionStatus,
  ShiftSwapRecord,
  ShiftSwapStatus,
  StockItemRecord,
  StockMovementRecord,
  StockMovementType,
  PrintRecordMeta,
} from './types';
import {
  getStoredVehicles,
  saveVehicles,
  getStoredInspections,
  saveInspectionRecord,
  updateInspectionRecord,
  getCurrentUser,
  setCurrentUser,
  getGoogleSheetsConfig,
  saveGoogleSheetsConfig,
  getStoredStaff,
  saveStaff,
  deduplicateStaff,
  deleteInspectionRecord,
  clearAllInspectionRecords,
  safelyPersistInspections,
  replaceAllInspections,
  clearAllSystemData,
  resetToInitialDemoData,
  DEMO_USERS,
  getStoredDamageRecords,
  saveDamageRecord,
  saveAllDamageRecords,
  deleteDamageRecord,
  getStoredFuelLogs,
  saveFuelLog,
  saveAllFuelLogs,
  deleteFuelLog,
  recalculateFuelLogs,
  getStoredEquipmentInspections,
  saveEquipmentInspection,
  saveAllEquipmentInspections,
  deleteEquipmentInspection,
  getStoredEquipmentRequisitions,
  saveEquipmentRequisition,
  saveAllEquipmentRequisitions,
  deleteEquipmentRequisition,
  getStoredShiftSwaps,
  saveShiftSwap,
  saveAllShiftSwaps,
  deleteShiftSwap,
  getStoredStockItems,
  saveStockItem,
  saveAllStockItems,
  normalizeTopGauzeStockUnits,
  deleteStockItem,
  getStoredStockMovements,
  saveAllStockMovements,
  applyStockMovement,
  deductStockFromRequisition,
  reconcileStockForEditedRequisition,
  syncAllRequisitionsToStock,
  getStoredPrintedRecords,
  savePrintedRecords,
  markRecordsAsPrinted,
  mergePrintedRecords,
} from './services/storage';
import { Navbar, AppViewMode } from './components/Navbar';
import { LoginView } from './components/LoginView';
import { Footer } from './components/Footer';
import { InspectionForm } from './components/InspectionForm';
import { EquipmentChecklistView } from './components/EquipmentChecklistView';
import { EquipmentRequisitionView } from './components/EquipmentRequisitionView';
import { StockInventoryView } from './components/StockInventoryView';
import {
  ShiftSwapView,
  ShiftSwapPrintStandalonePage,
  decodeShiftSwapFromCurrentUrl,
} from './components/ShiftSwapView';
import { AdminDashboard } from './components/AdminDashboard';
import { VehicleDamageView } from './components/VehicleDamageView';
import { FuelLogView } from './components/FuelLogView';
import { InspectionDetailModal } from './components/InspectionDetailModal';
import { VehicleModal } from './components/VehicleModal';
import { StaffModal } from './components/StaffModal';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { PrintReportView } from './components/PrintReportView';
import { AdminAuthModal, isAuthorizedAdminEmail } from './components/AdminAuthModal';
import {
  auth,
  initAuth,
  googleSignIn,
  getAccessToken,
  logoutGoogle,
  consumeRedirectIntent,
  setLoggedOutFlag,
  getLoggedOutFlag,
  RedirectLoginIntent,
} from './services/firebaseAuth';
import {
  syncInspectionsToSheet,
  formatRecordForSheet,
  syncVehiclesToSheet,
  syncStaffToSheet,
  appendAuditLogToSheet,
  pullAllDataFromGoogleSheets,
  appendDamageToSheet,
  syncDamageToSheet,
  appendFuelLogToSheet,
  syncFuelLogsToSheet,
  appendEquipmentInspectionToSheet,
  syncEquipmentInspectionsToSheet,
  pullEquipmentInspectionsFromSheet,
  appendRequisitionToSheet,
  syncRequisitionsToSheet,
  syncShiftSwapsToSheet,
  syncPrintHistoryToSheet,
  syncStockItemsToSheet,
  syncStockMovementsToSheet,
  appendStockMovementToSheet,
} from './services/googleSheets';
import {
  uploadInspectionMediaToDrive,
  uploadDamagePhotosToDrive,
  uploadFuelReceiptToDrive,
  uploadVehiclePhotoToDrive,
  findExistingInspectionSpreadsheet,
  saveMasterDatabaseToDrive,
  loadMasterDatabaseFromDrive,
  formatGoogleApiError,
} from './services/googleDrive';
import {
  syncInspectionsFromIndexedDb,
  toDisplayableDriveImageUrl,
  mergeInspectionRecordMedia,
} from './services/storage';
import { getActiveSpreadsheetId, hasNoLoginBridge } from './services/googleBridge';
import { User } from 'firebase/auth';
import { CheckCircle2, AlertCircle, ExternalLink, Copy } from 'lucide-react';

function MainApp() {
  const [currentUser, setCurrentUserState] = useState<UserProfile | null>(() => getCurrentUser());
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => !getLoggedOutFlag());
  const [currentView, setCurrentView] = useState<AppViewMode>(() => {
    const initialUser = getCurrentUser();
    return initialUser?.role === 'executive' ? 'dashboard' : 'form';
  });

  const [vehicles, setVehicles] = useState<AmbulanceVehicle[]>(() => getStoredVehicles());
  const [inspections, setInspections] = useState<InspectionRecord[]>(() => getStoredInspections());
  const [damageRecords, setDamageRecords] = useState<VehicleDamageItem[]>(() => {
    const list = getStoredDamageRecords();
    return list.filter((d) => d.id !== 'dmg-01' && d.id !== 'dmg-02' && d.id !== 'dmg-03');
  });
  const [fuelLogs, setFuelLogs] = useState<FuelLogRecord[]>(() => getStoredFuelLogs());
  const [equipmentInspections, setEquipmentInspections] = useState<EquipmentInspectionRecord[]>(() =>
    getStoredEquipmentInspections()
  );
  const [equipmentRequisitions, setEquipmentRequisitions] = useState<EquipmentRequisitionRecord[]>(() =>
    getStoredEquipmentRequisitions()
  );
  const [shiftSwaps, setShiftSwaps] = useState<ShiftSwapRecord[]>(() => getStoredShiftSwaps());
  const [stockItems, setStockItems] = useState<StockItemRecord[]>(() => getStoredStockItems());
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>(() =>
    getStoredStockMovements()
  );
  const [printedRecords, setPrintedRecords] = useState<Record<string, PrintRecordMeta>>(() =>
    getStoredPrintedRecords()
  );

  const [selectedRecordDetail, setSelectedRecordDetail] = useState<InspectionRecord | null>(null);
  const [recordToPrint, setRecordToPrint] = useState<InspectionRecord | null>(null);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [vehicleToEdit, setVehicleToEdit] = useState<AmbulanceVehicle | null>(null);

  const [staffList, setStaffList] = useState<UserProfile[]>(() => getStoredStaff());
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffToEdit, setStaffToEdit] = useState<UserProfile | null>(null);

  const [googleSheetsModalOpen, setGoogleSheetsModalOpen] = useState(false);
  const [googleSheetsConfig, setGoogleSheetsConfig] = useState<GoogleSheetsConfig>(() => getGoogleSheetsConfig());
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  // Admin authentication state
  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);
  const [isAdminVerified, setIsAdminVerified] = useState(false);

  const [isSubmittingInspection, setIsSubmittingInspection] = useState(false);
  const [isSyncingGSheets, setIsSyncingGSheets] = useState(false);
  const isSyncingCloudRef = useRef(false);
  const lastCloudSyncAtRef = useRef(0);
  const [toastNotification, setToastNotification] = useState<{
    type: 'success' | 'info' | 'error';
    title: string;
    message: string;
    linkUrl?: string;
    linkText?: string;
    persistent?: boolean;
    retryPopupIntent?: RedirectLoginIntent | null;
  } | null>(null);

  // Initialize Firebase Auth listener (including getRedirectResult recovery)
  useEffect(() => {
    const unsubscribe = initAuth(
      async (user, token, isFromRedirect) => {
        setGoogleUser(user);
        if (user && isAuthorizedAdminEmail(user.email)) {
          setIsAdminVerified(true);
        }

        if (isFromRedirect) {
          const intent = consumeRedirectIntent();
          if (intent?.type === 'admin_auth') {
            if (!isAuthorizedAdminEmail(user.email)) {
              setToastNotification({
                type: 'error',
                title: 'ไม่มีสิทธิ์ผู้ดูแลระบบ',
                message: 'บัญชี Google นี้ไม่มีสิทธิ์เข้าใช้งานส่วนผู้ดูแลระบบ',
              });
              return;
            }
            setLoggedOutFlag(false);
            const activeUser = getCurrentUser();
            const targetProfile: UserProfile = intent.targetUser
              ? {
                  ...intent.targetUser,
                  email: intent.targetUser.email || user.email || '',
                  role: 'admin',
                }
              : {
                  ...(activeUser || DEMO_USERS.admin),
                  name: activeUser?.name || user.displayName || 'ผู้ดูแลระบบ (Admin)',
                  email: activeUser?.email || user.email || '',
                  role: 'admin',
                };
            await handleLogin(targetProfile);
            setCurrentView('dashboard');
            setToastNotification({
              type: 'success',
              title: 'เข้าสู่ระบบผู้ดูแลสำเร็จ',
              message: `ยืนยันสิทธิ์ผู้ดูแลระบบและซิงค์ข้อมูลล่าสุดเรียบร้อยแล้ว`,
            });
            return;
          }

          if (intent?.type === 'login_view') {
            await loadDataFromDriveBeforeSheets(true);
            return;
          }

          if (intent?.type === 'sheets_modal') {
            setGoogleSheetsModalOpen(true);
            await loadDataFromDriveBeforeSheets(true);
            return;
          }
        }

        if (token) {
          loadDataFromDriveBeforeSheets(Boolean(isFromRedirect));
        }
      },
      (err) => {
        if (err) {
          setToastNotification({
            type: 'error',
            title: 'การเข้าสู่ระบบ Google ไม่สำเร็จ',
            message: err.message || 'ไม่สามารถดำเนินการเข้าสู่ระบบผ่าน Google Redirect ได้',
            persistent: Boolean(err.unauthorizedDomain || err.code === 'auth/redirect-state-lost'),
            retryPopupIntent: err.code === 'auth/redirect-state-lost' ? err.pendingIntent || { type: 'login_view', timestamp: Date.now() } : null,
          });
        } else {
          setGoogleUser(null);
        }
      }
    );
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // Hydrate inspections from IndexedDB on startup to safeguard full photo history
  useEffect(() => {
    syncInspectionsFromIndexedDb()
      .then((idbRecords) => {
        if (idbRecords && idbRecords.length > 0) {
          setInspections((prev) => {
            if (!prev || prev.length === 0) return idbRecords;
            const prevMap = new Map(prev.map((r) => [r.id, r]));
            const merged = idbRecords.map((r) => mergeInspectionRecordMedia(r, prevMap.get(r.id)));
            const idbSet = new Set(idbRecords.map((r) => r.id));
            for (const p of prev) {
              if (!idbSet.has(p.id)) merged.unshift(p);
            }
            return merged;
          });
        }
      })
      .catch((err) => {
        console.warn('IndexedDB initial sync warning:', err);
      });
  }, []);

  // Toast Auto-dismiss
  useEffect(() => {
    if (toastNotification && !toastNotification.persistent) {
      const timer = setTimeout(() => {
        setToastNotification(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [toastNotification]);

  // Centralized audit logger and automated Google Sheets sync
  const logSystemActivityAndSyncSheets = async (
    action: string,
    module: string,
    targetItem: string,
    details: string
  ) => {
    try {
      const spreadsheetId = googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();
      if (!spreadsheetId) return;

      const token = await getAccessToken();
      if (!token && !hasNoLoginBridge()) return;

      const operatorRoleLabel =
        currentUser?.role === 'admin'
          ? 'Admin'
          : currentUser?.role === 'executive'
          ? 'Executive'
          : 'Staff';
      const operatorName = googleUser?.email
        ? `${currentUser?.name || 'Admin'} (${googleUser.email})`
        : `${currentUser?.name || 'Admin'} (${operatorRoleLabel})`;

      await appendAuditLogToSheet(
        spreadsheetId,
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toLocaleString('th-TH'),
          action,
          module,
          targetItem,
          operator: operatorName,
          details,
        },
        token || ''
      );
    } catch (err) {
      console.warn('Audit logging warning:', err);
    }
  };

  // Reconcile current active user's profile (position, department, name, etc.) from synced Google Sheets staff
  const reconcileCurrentUserWithStaff = (syncedStaff: UserProfile[]) => {
    if (!syncedStaff || syncedStaff.length === 0) return;
    const activeFbEmail = (auth.currentUser?.email || googleUser?.email || '').toLowerCase();
    setCurrentUserState((prevUser) => {
      if (!prevUser) return prevUser;
      const userEmail = (prevUser.email || activeFbEmail || '').toLowerCase();
      const isDefaultPlaceholder =
        prevUser.id === 'current-operator' ||
        prevUser.id === 'current-admin' ||
        prevUser.id === 'current-executive';

      const matched =
        syncedStaff.find((s) => s.id === prevUser.id) ||
        (userEmail
          ? syncedStaff.find((s) => s.email && s.email.toLowerCase() === userEmail && s.role === prevUser.role) ||
            syncedStaff.find((s) => s.email && s.email.toLowerCase() === userEmail)
          : undefined) ||
        syncedStaff.find((s) => s.name === prevUser.name && s.role === prevUser.role) ||
        (isDefaultPlaceholder ? syncedStaff.find((s) => s.role === prevUser.role) : undefined);

      if (!matched) return prevUser;

      const updated: UserProfile = {
        ...prevUser,
        ...matched,
        role: isDefaultPlaceholder ? matched.role : prevUser.role,
      };
      setCurrentUser(updated);
      return updated;
    });
  };

  // Reconcile Google Sheets inspections with Google Drive / local media & full checklist details
  const reconcileInspectionsList = (
    sheetInspections: InspectionRecord[],
    existingInspections: InspectionRecord[]
  ): InspectionRecord[] => {
    const cleanSheetInspections = sheetInspections.filter(
      (i) => i.id !== 'insp-20261107-001' && i.id !== 'insp-20261106-002'
    );
    const localMap = new Map(existingInspections.map((i) => [i.id, i]));
    const sheetIds = new Set(cleanSheetInspections.map((i) => i.id));

    const pickSidePhoto = (localVal?: string, sheetVal?: string, driveUrl?: string) => {
      const isInline = (v?: string) =>
        Boolean(v && v.startsWith('data:image/') && !v.startsWith('data:image/svg+xml'));
      if (isInline(localVal)) return localVal as string;
      if (isInline(sheetVal)) return sheetVal as string;
      return (
        toDisplayableDriveImageUrl(localVal, driveUrl) ||
        toDisplayableDriveImageUrl(sheetVal, driveUrl) ||
        localVal ||
        sheetVal ||
        ''
      );
    };

    const reconciled: InspectionRecord[] = cleanSheetInspections.map((pi): InspectionRecord => {
      const local = localMap.get(pi.id);
      const mergedDriveLinks = {
        ...(local?.driveLinks || {}),
        ...(pi.driveLinks || {}),
      };
      return {
        ...pi,
        inspectorRole: local?.inspectorRole || pi.inspectorRole,
        vehicleChecklist:
          local?.vehicleChecklist &&
          local.vehicleChecklist.length > 0 &&
          local.overallStatus === pi.overallStatus
            ? local.vehicleChecklist
            : pi.vehicleChecklist,
        photos: {
          front: pickSidePhoto(
            local?.photos?.front,
            pi.photos?.front,
            mergedDriveLinks.frontPhotoUrl
          ),
          rear: pickSidePhoto(
            local?.photos?.rear,
            pi.photos?.rear,
            mergedDriveLinks.rearPhotoUrl
          ),
          left: pickSidePhoto(
            local?.photos?.left,
            pi.photos?.left,
            mergedDriveLinks.leftPhotoUrl
          ),
          right: pickSidePhoto(
            local?.photos?.right,
            pi.photos?.right,
            mergedDriveLinks.rightPhotoUrl
          ),
        },
        documentAttachment: local?.documentAttachment || pi.documentAttachment,
        driveLinks: Object.keys(mergedDriveLinks).length > 0 ? mergedDriveLinks : undefined,
        createdAt: local?.createdAt || pi.createdAt,
        googleSheetsSyncStatus: 'synced' as const,
      };
    });

    // Preserve unsynced local records (e.g. captured offline before cloud sync)
    for (const loc of existingInspections) {
      if (!sheetIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
        reconciled.unshift(loc);
      }
    }

    return reconciled;
  };

  // Reconcile BLS Equipment Inspections between Google Sheets (Single Source of Truth) and Drive/Local
  const reconcileEquipmentInspectionsList = (
    sheetRecords: EquipmentInspectionRecord[],
    existingRecords: EquipmentInspectionRecord[],
    exactSheetIds?: string[]
  ): EquipmentInspectionRecord[] => {
    const exactSet = new Set(exactSheetIds || []);
    const localMap = new Map(existingRecords.map((e) => [e.id, e]));
    const seenIds = new Set<string>();
    const reconciled: EquipmentInspectionRecord[] = [];

    for (const pe of sheetRecords) {
      if (!pe.id || seenIds.has(pe.id)) continue;
      seenIds.add(pe.id);
      const local = localMap.get(pe.id);

      if (exactSet.has(pe.id)) {
        // Sheet row has lossless Column L JSON payload -> authoritative across all devices
        reconciled.push({
          ...pe,
          inspectorRole: pe.inspectorRole || local?.inspectorRole || 'staff',
          googleSheetsSyncStatus: 'synced' as const,
        });
      } else if (local && local.items && local.items.length > 0) {
        // Legacy Sheet row without Column L JSON -> preserve richer item-level details from Drive/Local
        reconciled.push({
          ...pe,
          items: local.items,
          requiredPassedCount: local.requiredPassedCount,
          requiredTotalCount: local.requiredTotalCount,
          overallStatus: local.overallStatus,
          summaryNotes: local.summaryNotes ?? pe.summaryNotes,
          inspectorRole: local.inspectorRole || pe.inspectorRole,
          createdAt: local.createdAt || pe.createdAt,
          googleSheetsSyncStatus: 'synced' as const,
        });
      } else {
        reconciled.push({
          ...pe,
          googleSheetsSyncStatus: 'synced' as const,
        });
      }
    }

    // Preserve local unsynced records (e.g., created offline before cloud sync)
    for (const loc of existingRecords) {
      if (loc.id && !seenIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
        seenIds.add(loc.id);
        reconciled.push(loc);
      }
    }

    reconciled.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return reconciled;
  };

  // Two-way Sync Back handler from Google Sheets (Single Source of Truth)
  const handleSyncBackData = async (data: {
    vehicles: AmbulanceVehicle[];
    staffList: UserProfile[];
    inspections?: InspectionRecord[];
    inspectionsCount: number;
    damageRecords?: VehicleDamageItem[];
    fuelLogs?: FuelLogRecord[];
    equipmentInspections?: EquipmentInspectionRecord[];
    exactEquipmentItemIds?: string[];
    equipmentRequisitions?: EquipmentRequisitionRecord[];
    shiftSwaps?: ShiftSwapRecord[];
    stockItems?: StockItemRecord[];
    stockMovements?: StockMovementRecord[];
    printedRecords?: Record<string, PrintRecordMeta>;
  }) => {
    if (data.vehicles) {
      const cleanVehicles = data.vehicles.filter(
        (v) => v.id !== 'veh-01' && v.id !== 'veh-02' && v.id !== 'veh-03' && v.id !== 'veh-04'
      );
      const currentVehs = getStoredVehicles();
      const localVehMap = new Map(currentVehs.map((v) => [v.id, v]));
      const reconciledVehicles = cleanVehicles.map((pv) => {
        const local = localVehMap.get(pv.id);
        const driveUrl = pv.drivePhotoUrl || local?.drivePhotoUrl;
        const localImg = local?.imageUrl && !local.imageUrl.startsWith('data:image/svg+xml') ? local.imageUrl : undefined;
        const sheetImg = pv.imageUrl && !pv.imageUrl.startsWith('data:image/svg+xml') ? pv.imageUrl : undefined;
        return {
          ...pv,
          imageUrl: localImg || sheetImg || toDisplayableDriveImageUrl(undefined, driveUrl),
          drivePhotoUrl: driveUrl,
          driveFolderUrl: pv.driveFolderUrl || local?.driveFolderUrl,
        };
      });
      setVehicles(reconciledVehicles);
      saveVehicles(reconciledVehicles);
    }
    if (data.staffList) {
      const cleanStaff = deduplicateStaff(data.staffList);
      setStaffList(cleanStaff);
      saveStaff(cleanStaff);
      reconcileCurrentUserWithStaff(cleanStaff);
    }
    const storedInspections = await syncInspectionsFromIndexedDb();
    if (data.inspections) {
      const reconciledInspections = reconcileInspectionsList(data.inspections, storedInspections);
      setInspections(reconciledInspections);
      replaceAllInspections(reconciledInspections);
    } else {
      setInspections(storedInspections);
    }
    if (data.damageRecords) {
      const cleanDamages = data.damageRecords.filter(
        (d) => d.id !== 'dmg-01' && d.id !== 'dmg-02' && d.id !== 'dmg-03'
      );
      setDamageRecords(cleanDamages);
      saveAllDamageRecords(cleanDamages);
    }
    if (data.fuelLogs) {
      const cleanFuel = recalculateFuelLogs(
        data.fuelLogs.filter(
          (f) =>
            f.id !== 'fuel-01' &&
            f.id !== 'fuel-02' &&
            f.id !== 'fuel-03' &&
            f.id !== 'fuel-04' &&
            f.id !== 'fuel-05'
        )
      );
      setFuelLogs(cleanFuel);
      saveAllFuelLogs(cleanFuel);
    }
    if (data.equipmentInspections) {
      const currentLocalEq = getStoredEquipmentInspections();
      const reconciledEq = reconcileEquipmentInspectionsList(
        data.equipmentInspections,
        currentLocalEq,
        data.exactEquipmentItemIds
      );
      setEquipmentInspections(reconciledEq);
      saveAllEquipmentInspections(reconciledEq);
    }
    if (data.equipmentRequisitions) {
      const currentLocalReq = getStoredEquipmentRequisitions();
      const localReqMap = new Map(currentLocalReq.map((r) => [r.id, r]));
      const reconciledReq = data.equipmentRequisitions.map((pr) => {
        const local = localReqMap.get(pr.id);
        return local && local.items && local.items.length > 0 && (!pr.items || pr.items.length === 0)
          ? { ...pr, items: local.items, googleSheetsSyncStatus: 'synced' as const }
          : pr;
      });
      setEquipmentRequisitions(reconciledReq);
      saveAllEquipmentRequisitions(reconciledReq);
    }
    if (data.shiftSwaps) {
      setShiftSwaps(data.shiftSwaps);
      saveAllShiftSwaps(data.shiftSwaps);
    }
    if (data.stockItems && data.stockItems.length > 0) {
      const { items: normalizedStock } = normalizeTopGauzeStockUnits(data.stockItems);
      setStockItems(normalizedStock);
      saveAllStockItems(normalizedStock);
    }
    if (data.stockMovements) {
      setStockMovements(data.stockMovements);
      saveAllStockMovements(data.stockMovements);
    }
    if (data.printedRecords && Object.keys(data.printedRecords).length > 0) {
      const mergedPrinted = mergePrintedRecords(getStoredPrintedRecords(), data.printedRecords);
      savePrintedRecords(mergedPrinted);
      setPrintedRecords(mergedPrinted);
    }

    setToastNotification({
      type: 'success',
      title: 'ดึงข้อมูลคืน (Sync Back) สำเร็จทุกฟังก์ชัน',
      message: `กู้คืนข้อมูลครบถ้วนจาก Google Sheets (ตรวจสภาพ ${data.inspections?.length ?? data.inspectionsCount ?? 0} รายการ, อุปกรณ์ BLS ${data.equipmentInspections?.length || 0} รายการ, เบิกอุปกรณ์ ${data.equipmentRequisitions?.length || 0} ใบเบิก, เปลี่ยนเวร ${data.shiftSwaps?.length || 0} ใบ, สต๊อก ${data.stockItems?.length || 0} รายการ, รถ ${data.vehicles?.length || 0} คัน, เจ้าหน้าที่ ${data.staffList?.length || 0} คน, รอยรอบตัวรถ ${data.damageRecords?.length || 0} จุด, ประวัติน้ำมัน ${data.fuelLogs?.length || 0} รายการ)`,
    });
  };

  // Single-flight coalescing refs so rapid consecutive saves never stack redundant Drive/Sheets backups
  const snapshotInFlightRef = useRef(false);
  const snapshotPendingTokenRef = useRef<string | null | undefined>(undefined);
  const snapshotNeedsRerunRef = useRef(false);

  // Helper to persist current system snapshot into Google Drive master database & print history tab
  const saveCurrentDatabaseSnapshotToDrive = async (token?: string | null) => {
    if (snapshotInFlightRef.current) {
      snapshotNeedsRerunRef.current = true;
      if (token) snapshotPendingTokenRef.current = token;
      return;
    }

    snapshotInFlightRef.current = true;
    try {
      const activeToken = token || (await getAccessToken()) || '';
      if (!activeToken && !hasNoLoginBridge()) return;

      const fullInspections = await syncInspectionsFromIndexedDb();
      const spreadsheetId = googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();
      const latestDmg = getStoredDamageRecords();
      const latestEq = getStoredEquipmentInspections();
      const latestReq = getStoredEquipmentRequisitions();
      const latestSwaps = getStoredShiftSwaps();
      const latestStockItems = getStoredStockItems();
      const latestStockMovements = getStoredStockMovements();
      const latestPrinted = getStoredPrintedRecords();
      const payload: MasterDatabasePayload = {
        inspections: fullInspections,
        vehicles: getStoredVehicles(),
        staffList: getStoredStaff(),
        damageRecords: latestDmg,
        fuelLogs: getStoredFuelLogs(),
        equipmentInspections: latestEq,
        equipmentRequisitions: latestReq,
        shiftSwaps: latestSwaps,
        stockItems: latestStockItems,
        stockMovements: latestStockMovements,
        printedRecords: latestPrinted,
        spreadsheetId,
        spreadsheetUrl:
          googleSheetsConfig.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        lastSyncedAt: new Date().toLocaleString('th-TH'),
        version: 1,
      };

      const tasks: Promise<unknown>[] = [saveMasterDatabaseToDrive(activeToken, payload)];
      if (spreadsheetId) {
        tasks.push(
          syncPrintHistoryToSheet(
            spreadsheetId,
            {
              inspections: fullInspections,
              equipmentInspections: latestEq,
              equipmentRequisitions: latestReq,
              shiftSwaps: latestSwaps,
              damageRecords: latestDmg,
              printedRecords: latestPrinted,
            },
            activeToken
          ).catch((err) => console.warn('Print history sheet sync warning:', err))
        );
      }

      await Promise.allSettled(tasks);
    } catch (err) {
      console.warn('Google Drive master database backup warning:', err);
    } finally {
      snapshotInFlightRef.current = false;
      if (snapshotNeedsRerunRef.current) {
        snapshotNeedsRerunRef.current = false;
        const nextToken = snapshotPendingTokenRef.current;
        snapshotPendingTokenRef.current = undefined;
        void saveCurrentDatabaseSnapshotToDrive(nextToken);
      }
    }
  };

  // Master Sync: โหลดข้อมูลจาก Google Drive / Google Sheets โดยไม่บังคับล็อกอิน Google
  const loadDataFromDriveBeforeSheets = async (
    showNotification = false
  ): Promise<{ token: string | null; spreadsheetId: string | null; staffList: UserProfile[] } | null> => {
    if (isSyncingCloudRef.current && !showNotification) {
      return null;
    }
    isSyncingCloudRef.current = true;
    setIsSyncingGSheets(true);
    let latestStaffList: UserProfile[] = getStoredStaff();
    try {
      const token = await getAccessToken();
      const activeToken = token || '';
      const bridgeActive = hasNoLoginBridge();

      // ========================================================
      // ขั้นตอนที่ 1: โหลดข้อมูลจาก Google Drive ก่อน (เฉพาะเมื่อมี Token หรือ Apps Script Bridge)
      // ========================================================
      let driveLoaded = false;
      let driveStats = '';
      let resolvedSheetId = googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();

      let driveInspectionsSnapshot: InspectionRecord[] = await syncInspectionsFromIndexedDb();

      if (activeToken || bridgeActive) {
        try {
          const driveData = await loadMasterDatabaseFromDrive(activeToken);
          if (driveData) {
            driveLoaded = true;
            if (driveData.vehicles && driveData.vehicles.length > 0) {
              const cleanDriveVehicles = driveData.vehicles.filter(
                (v) => v.id !== 'veh-01' && v.id !== 'veh-02' && v.id !== 'veh-03' && v.id !== 'veh-04'
              );
              setVehicles(cleanDriveVehicles);
              saveVehicles(cleanDriveVehicles);
            }
            if (driveData.staffList && driveData.staffList.length > 0) {
              const cleanDriveStaff = deduplicateStaff(driveData.staffList);
              latestStaffList = cleanDriveStaff;
              setStaffList(cleanDriveStaff);
              saveStaff(cleanDriveStaff);
              reconcileCurrentUserWithStaff(cleanDriveStaff);
            }
            if (driveData.damageRecords) {
              const cleanDriveDamages = driveData.damageRecords.filter(
                (d) => d.id !== 'dmg-01' && d.id !== 'dmg-02' && d.id !== 'dmg-03'
              );
              setDamageRecords(cleanDriveDamages);
              saveAllDamageRecords(cleanDriveDamages);
            }
            if (driveData.fuelLogs) {
              const cleanDriveFuel = recalculateFuelLogs(
                driveData.fuelLogs.filter(
                  (f) =>
                    f.id !== 'fuel-01' &&
                    f.id !== 'fuel-02' &&
                    f.id !== 'fuel-03' &&
                    f.id !== 'fuel-04' &&
                    f.id !== 'fuel-05'
                )
              );
              setFuelLogs(cleanDriveFuel);
              saveAllFuelLogs(cleanDriveFuel);
            }
            if (driveData.inspections) {
              const cleanDriveInspections = driveData.inspections.filter(
                (i) => i.id !== 'insp-20261107-001' && i.id !== 'insp-20261106-002'
              );
              const localIdbMap = new Map(driveInspectionsSnapshot.map((i) => [i.id, i]));
              const mergedDriveInspections = cleanDriveInspections.map((di) =>
                mergeInspectionRecordMedia(di, localIdbMap.get(di.id))
              );
              const driveIds = new Set(cleanDriveInspections.map((i) => i.id));
              for (const loc of driveInspectionsSnapshot) {
                if (!driveIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
                  mergedDriveInspections.unshift(loc);
                }
              }
              driveInspectionsSnapshot = mergedDriveInspections;
              setInspections(mergedDriveInspections);
              replaceAllInspections(mergedDriveInspections);
            }
            if (driveData.equipmentInspections) {
              const localEq = getStoredEquipmentInspections();
              const driveEqIds = new Set(driveData.equipmentInspections.map((e) => e.id));
              const mergedDriveEq = [...driveData.equipmentInspections];
              for (const loc of localEq) {
                if (!driveEqIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
                  mergedDriveEq.unshift(loc);
                }
              }
              mergedDriveEq.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              setEquipmentInspections(mergedDriveEq);
              saveAllEquipmentInspections(mergedDriveEq);
            }
            if (driveData.equipmentRequisitions) {
              setEquipmentRequisitions(driveData.equipmentRequisitions);
              saveAllEquipmentRequisitions(driveData.equipmentRequisitions);
            }
            if (driveData.shiftSwaps) {
              const localSwaps = getStoredShiftSwaps();
              const driveSwapIds = new Set(driveData.shiftSwaps.map((s) => s.id));
              const mergedDriveSwaps = [...driveData.shiftSwaps];
              for (const loc of localSwaps) {
                if (!driveSwapIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
                  mergedDriveSwaps.unshift(loc);
                }
              }
              mergedDriveSwaps.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              setShiftSwaps(mergedDriveSwaps);
              saveAllShiftSwaps(mergedDriveSwaps);
            }
            if (driveData.stockItems && driveData.stockItems.length > 0) {
              const { items: normalizedStock } = normalizeTopGauzeStockUnits(driveData.stockItems);
              setStockItems(normalizedStock);
              saveAllStockItems(normalizedStock);
            }
            if (driveData.stockMovements && driveData.stockMovements.length > 0) {
              setStockMovements(driveData.stockMovements);
              saveAllStockMovements(driveData.stockMovements);
            }
            if (driveData.printedRecords) {
              const mergedPrinted = mergePrintedRecords(
                getStoredPrintedRecords(),
                driveData.printedRecords
              );
              savePrintedRecords(mergedPrinted);
              setPrintedRecords(mergedPrinted);
            }
            if (driveData.spreadsheetId && !resolvedSheetId) {
              resolvedSheetId = driveData.spreadsheetId;
            }
            driveStats = `(ตรวจสภาพ ${driveData.inspections?.length || 0} รายการ, อุปกรณ์ BLS ${driveData.equipmentInspections?.length || 0} รายการ, เบิกอุปกรณ์ ${driveData.equipmentRequisitions?.length || 0} ใบเบิก, เปลี่ยนเวร ${driveData.shiftSwaps?.length || 0} ใบ, รถ ${driveData.vehicles?.length || 0} คัน, รอยตัวรถ ${driveData.damageRecords?.length || 0} จุด, น้ำมัน ${driveData.fuelLogs?.length || 0} รายการ)`;
          }
        } catch (driveErr) {
          console.warn('Phase 1 (Google Drive Load) warning:', driveErr);
        }
      }

      // ตรวจสอบ Google Spreadsheet ใน Drive หากยังไม่มีในอุปกรณ์นี้และมี Token
      if (!resolvedSheetId && activeToken) {
        try {
          const found = await findExistingInspectionSpreadsheet(activeToken);
          if (found) {
            resolvedSheetId = found.spreadsheetId;
            const updatedConfig = {
              ...googleSheetsConfig,
              spreadsheetId: found.spreadsheetId,
              spreadsheetUrl: found.spreadsheetUrl,
              lastSyncedAt: new Date().toLocaleTimeString('th-TH'),
            };
            setGoogleSheetsConfig(updatedConfig);
            saveGoogleSheetsConfig(updatedConfig);
          }
        } catch (findErr) {
          console.warn('Google Drive spreadsheet discovery warning:', findErr);
        }
      }

      // ========================================================
      // ขั้นตอนที่ 2: โหลดข้อมูลจาก Google Sheets (ทำงานได้ทั้งมี Token, ผ่าน Apps Script หรือชีตสาธารณะโดยไม่ต้องล็อกอิน)
      // ========================================================
      let sheetsLoaded = false;
      if (resolvedSheetId) {
        try {
          const pulled = await pullAllDataFromGoogleSheets(resolvedSheetId, activeToken);
          const totalPulledCount =
            pulled.vehicles.length +
            pulled.staffList.length +
            pulled.inspections.length +
            pulled.damageRecords.length +
            pulled.fuelLogs.length +
            pulled.equipmentInspections.length +
            pulled.equipmentRequisitions.length +
            pulled.shiftSwaps.length +
            pulled.stockItems.length +
            pulled.stockMovements.length +
            Object.keys(pulled.printedRecords || {}).length;

          // ป้องกันการล้างข้อมูลในเครื่องหากชีตยังไม่ถูกแชร์หรือยังไม่มีข้อมูลเริ่มต้น
          if (totalPulledCount > 0 || driveLoaded) {
            sheetsLoaded = true;

            if (pulled.vehicles.length > 0) {
              const cleanSheetVehicles = pulled.vehicles.filter(
                (v) => v.id !== 'veh-01' && v.id !== 'veh-02' && v.id !== 'veh-03' && v.id !== 'veh-04'
              );
              const currentVehs = getStoredVehicles();
              const localVehMap = new Map(currentVehs.map((v) => [v.id, v]));
              const reconciledVehicles = cleanSheetVehicles.map((pv) => {
                const local = localVehMap.get(pv.id);
                const driveUrl = pv.drivePhotoUrl || local?.drivePhotoUrl;
                const localImg = local?.imageUrl && !local.imageUrl.startsWith('data:image/svg+xml') ? local.imageUrl : undefined;
                const sheetImg = pv.imageUrl && !pv.imageUrl.startsWith('data:image/svg+xml') ? pv.imageUrl : undefined;
                return {
                  ...pv,
                  imageUrl: localImg || sheetImg || toDisplayableDriveImageUrl(undefined, driveUrl),
                  drivePhotoUrl: driveUrl,
                  driveFolderUrl: pv.driveFolderUrl || local?.driveFolderUrl,
                };
              });
              setVehicles(reconciledVehicles);
              saveVehicles(reconciledVehicles);
            }

            if (pulled.staffList.length > 0) {
              const cleanSheetStaff = deduplicateStaff(pulled.staffList);
              latestStaffList = cleanSheetStaff;
              setStaffList(cleanSheetStaff);
              saveStaff(cleanSheetStaff);
              reconcileCurrentUserWithStaff(cleanSheetStaff);
            }

            let finalInspections = driveInspectionsSnapshot;
            if (pulled.inspections.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              finalInspections = reconcileInspectionsList(pulled.inspections, driveInspectionsSnapshot);
              setInspections(finalInspections);
              replaceAllInspections(finalInspections);
            }

            if (pulled.damageRecords.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              const cleanSheetDamages = pulled.damageRecords.filter(
                (d) => d.id !== 'dmg-01' && d.id !== 'dmg-02' && d.id !== 'dmg-03'
              );
              const currentDamages = getStoredDamageRecords();
              const localMap = new Map(currentDamages.map((d) => [d.id, d]));
              const reconciledDamages = cleanSheetDamages.map((pd) => {
                const local = localMap.get(pd.id);
                return {
                  ...pd,
                  photoUrl: local?.photoUrl && local.photoUrl.startsWith('data:') ? local.photoUrl : pd.photoUrl,
                  additionalPhotos:
                    local?.additionalPhotos && local.additionalPhotos.length > 0
                      ? local.additionalPhotos
                      : pd.additionalPhotos || [],
                  drivePhotoUrl: pd.drivePhotoUrl || local?.drivePhotoUrl,
                  driveFolderUrl: pd.driveFolderUrl || local?.driveFolderUrl,
                };
              });
              setDamageRecords(reconciledDamages);
              saveAllDamageRecords(reconciledDamages);
            }

            if (pulled.fuelLogs.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              const cleanSheetFuel = pulled.fuelLogs.filter(
                (f) =>
                  f.id !== 'fuel-01' &&
                  f.id !== 'fuel-02' &&
                  f.id !== 'fuel-03' &&
                  f.id !== 'fuel-04' &&
                  f.id !== 'fuel-05'
              );
              const currentFuel = getStoredFuelLogs();
              const localMap = new Map(currentFuel.map((f) => [f.id, f]));
              const reconciledFuel = recalculateFuelLogs(
                cleanSheetFuel.map((pf) => {
                  const local = localMap.get(pf.id);
                  return {
                    ...pf,
                    receiptPhotoUrl: local?.receiptPhotoUrl || pf.receiptPhotoUrl || pf.receiptDriveUrl || '',
                    receiptDriveUrl: pf.receiptDriveUrl || local?.receiptDriveUrl,
                    driveFolderUrl: pf.driveFolderUrl || local?.driveFolderUrl,
                  };
                })
              );
              setFuelLogs(reconciledFuel);
              saveAllFuelLogs(reconciledFuel);
            }

            if (pulled.equipmentInspections.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              const currentEq = getStoredEquipmentInspections();
              const localEqMap = new Map(currentEq.map((e) => [e.id, e]));
              const exactSet = new Set(pulled.exactEquipmentItemIds || []);
              const reconciledEq = reconcileEquipmentInspectionsList(
                pulled.equipmentInspections,
                currentEq,
                pulled.exactEquipmentItemIds
              );
              setEquipmentInspections(reconciledEq);
              saveAllEquipmentInspections(reconciledEq);

              // Auto-heal legacy Google Sheets rows that lack Column L JSON / Tab 10 itemized history
              // whenever Drive or local storage holds real counted quantities
              const needsItemizedBackfill =
                (activeToken || bridgeActive) &&
                reconciledEq.length > 0 &&
                reconciledEq.some((rec) => {
                  if (exactSet.has(rec.id)) return false;
                  const localRec = localEqMap.get(rec.id);
                  return Boolean(localRec?.items?.some((item) => item.availableQty > 0));
                });

              if (needsItemizedBackfill) {
                syncEquipmentInspectionsToSheet(resolvedSheetId, reconciledEq, activeToken).catch(
                  (err) => console.warn('Equipment itemized history backfill warning:', err)
                );
              }
            }

            if (pulled.equipmentRequisitions.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              const currentReq = getStoredEquipmentRequisitions();
              const localReqMap = new Map(currentReq.map((r) => [r.id, r]));
              const reconciledReq = pulled.equipmentRequisitions.map((pr) => {
                const local = localReqMap.get(pr.id);
                return local && local.items && local.items.length > 0 && (!pr.items || pr.items.length === 0)
                  ? { ...pr, items: local.items, googleSheetsSyncStatus: 'synced' as const }
                  : pr;
              });
              setEquipmentRequisitions(reconciledReq);
              saveAllEquipmentRequisitions(reconciledReq);
            }

            if (pulled.shiftSwaps.length > 0 || (driveLoaded && (activeToken || bridgeActive))) {
              const currentSwaps = getStoredShiftSwaps();
              const sheetSwapIds = new Set(pulled.shiftSwaps.map((s) => s.id));
              const reconciledSwaps = [...pulled.shiftSwaps];
              for (const loc of currentSwaps) {
                if (!sheetSwapIds.has(loc.id) && loc.googleSheetsSyncStatus !== 'synced') {
                  reconciledSwaps.unshift(loc);
                }
              }
              reconciledSwaps.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              setShiftSwaps(reconciledSwaps);
              saveAllShiftSwaps(reconciledSwaps);
            }

            if (pulled.stockItems.length > 0) {
              const { items: normalizedStock } = normalizeTopGauzeStockUnits(pulled.stockItems);
              setStockItems(normalizedStock);
              saveAllStockItems(normalizedStock);
            }
            if (pulled.stockMovements.length > 0) {
              setStockMovements(pulled.stockMovements);
              saveAllStockMovements(pulled.stockMovements);
            }

            // Automatically ensure every requisition loaded from cloud is recorded in stock (allows negative balances)
            const currentReqsForStock = getStoredEquipmentRequisitions();
            let autoStockDeducted = false;
            if (currentReqsForStock.length > 0) {
              const autoSyncRes = syncAllRequisitionsToStock(
                currentReqsForStock,
                currentUser?.name || 'ระบบอัตโนมัติ',
                currentUser?.role
              );
              if (autoSyncRes.deductedLinesCount > 0) {
                autoStockDeducted = true;
                setStockItems(autoSyncRes.items);
                setStockMovements(autoSyncRes.movements);
              }
            }

            const mergedPrinted = mergePrintedRecords(
              getStoredPrintedRecords(),
              pulled.printedRecords || {}
            );
            if (Object.keys(pulled.printedRecords || {}).length > 0) {
              savePrintedRecords(mergedPrinted);
              setPrintedRecords(mergedPrinted);
            }

            const updatedConf = {
              ...googleSheetsConfig,
              spreadsheetId: resolvedSheetId,
              spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`,
              lastSyncedAt: new Date().toLocaleTimeString('th-TH'),
            };
            setGoogleSheetsConfig(updatedConf);
            saveGoogleSheetsConfig(updatedConf);

            const latestVehs = getStoredVehicles();
            const latestDmg = getStoredDamageRecords();
            const latestFuel = getStoredFuelLogs();
            const latestEq = getStoredEquipmentInspections();
            const latestReq = getStoredEquipmentRequisitions();
            const latestSwaps = getStoredShiftSwaps();
            const latestStockItems = getStoredStockItems();
            const latestStockMovements = getStoredStockMovements();
            driveStats = `(ตรวจสภาพ ${finalInspections.length} รายการ, อุปกรณ์ BLS ${latestEq.length} รายการ, เบิกอุปกรณ์ ${latestReq.length} ใบเบิก, เปลี่ยนเวร ${latestSwaps.length} ใบ, สต๊อก ${latestStockItems.length} รายการ, รถ ${latestVehs.length} คัน, รอยตัวรถ ${latestDmg.length} จุด, น้ำมัน ${latestFuel.length} รายการ)`;

            if (activeToken || bridgeActive) {
              if (autoStockDeducted) {
                Promise.allSettled([
                  syncStockItemsToSheet(resolvedSheetId, latestStockItems, activeToken),
                  syncStockMovementsToSheet(resolvedSheetId, latestStockMovements, activeToken),
                ]).catch((err) => console.warn('Auto requisition stock sync warning:', err));
              }
              const snapshotPayload: MasterDatabasePayload = {
                inspections: finalInspections,
                vehicles: latestVehs,
                staffList: getStoredStaff(),
                damageRecords: latestDmg,
                fuelLogs: latestFuel,
                equipmentInspections: latestEq,
                equipmentRequisitions: latestReq,
                shiftSwaps: latestSwaps,
                stockItems: latestStockItems,
                stockMovements: latestStockMovements,
                printedRecords: mergedPrinted,
                spreadsheetId: resolvedSheetId,
                spreadsheetUrl: updatedConf.spreadsheetUrl,
                lastSyncedAt: new Date().toLocaleString('th-TH'),
                version: 1,
              };
              saveMasterDatabaseToDrive(activeToken, snapshotPayload).catch(console.warn);

              // Auto-backfill Tab 11 (ประวัติการพิมพ์รายงาน_BLS) if the sheet doesn't have print status rows yet
              const printableTotal =
                finalInspections.length +
                latestEq.length +
                latestReq.length +
                latestSwaps.length +
                latestDmg.length;
              if (pulled.printHistoryRowCount === 0 && printableTotal > 0) {
                syncPrintHistoryToSheet(
                  resolvedSheetId,
                  {
                    inspections: finalInspections,
                    equipmentInspections: latestEq,
                    equipmentRequisitions: latestReq,
                    shiftSwaps: latestSwaps,
                    damageRecords: latestDmg,
                    printedRecords: mergedPrinted,
                  },
                  activeToken
                ).catch((err) => console.warn('Print history backfill warning:', err));
              }
            }
          }
        } catch (sheetErr) {
          console.warn('Phase 2 (Google Sheets Load) warning:', sheetErr);
        }
      }

      if (showNotification) {
        if (sheetsLoaded || driveLoaded) {
          setToastNotification({
            type: 'success',
            title: 'ดึงข้อมูลคืน (Sync Back) สำเร็จ',
            message: `ดึงข้อมูลล่าสุดจาก Google Drive & Google Sheets เรียบร้อย ${driveStats}`,
          });
        } else if (bridgeActive || activeToken) {
          setToastNotification({
            type: 'info',
            title: 'เชื่อมต่อ Google Sheets พร้อมใช้งานแล้ว',
            message: 'สเปรดชีตปลายทางยังไม่มีข้อมูล สามารถกด "ซิงค์ข้อมูลขึ้นชีต" ในเมนู Sheets เพื่อส่งข้อมูลเริ่มต้นได้ทันที',
          });
        } else {
          setToastNotification({
            type: 'info',
            title: 'ใช้งานโหมดออฟไลน์ในเครื่อง',
            message: 'เชื่อมสเปรดชีตและโฟลเดอร์ Drive ไว้แล้ว หากต้องการซิงค์ 2 ทางโดยไม่ต้องล็อกอิน Google กรุณาตั้งค่า Apps Script URL หรือแชร์ชีตแบบทุกคนที่มีลิงก์ดูได้',
          });
        }
      }
      return { token, spreadsheetId: resolvedSheetId || null, staffList: latestStaffList };
    } catch (err: any) {
      console.warn('loadDataFromDriveBeforeSheets warning:', err?.code || err?.message || err);
      if (showNotification) {
        setToastNotification({
          type: 'error',
          title: 'การโหลดข้อมูล Cloud ขัดข้อง',
          message: err.message || 'ไม่สามารถโหลดข้อมูลจาก Google Drive หรือ Google Sheets ได้',
        });
      }
      return null;
    } finally {
      lastCloudSyncAtRef.current = Date.now();
      isSyncingCloudRef.current = false;
      setIsSyncingGSheets(false);
    }
  };

  // ดึงข้อมูลคืน (Sync Back) ทันทีเมื่อเปิดเว็บครั้งแรก
  useEffect(() => {
    loadDataFromDriveBeforeSheets(false);
  }, []);

  // ดึงข้อมูลคืน (Sync Back) ทันทีเมื่อสถานะ Google พร้อม
  useEffect(() => {
    if (googleUser) {
      loadDataFromDriveBeforeSheets(false);
    }
  }, [googleUser]);

  // ซิงค์ข้อมูลล่าสุดอัตโนมัติเมื่อเปิดหน้า "ตรวจอุปกรณ์ BLS" (ป้องกันข้อมูลบนมือถือ/อุปกรณ์อื่นค้างจากแคชเดิม)
  useEffect(() => {
    if (isLoggedIn && currentView === 'equipment') {
      if (Date.now() - lastCloudSyncAtRef.current > 10000) {
        loadDataFromDriveBeforeSheets(false);
      }
    }
  }, [isLoggedIn, currentView]);

  // ซิงค์ข้อมูลล่าสุดอัตโนมัติเมื่อสลับกลับมาเปิดหน้าเว็บ (เช่น กลับมาเปิดแท็บเดิมบนมือถือ)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        isLoggedIn &&
        Date.now() - lastCloudSyncAtRef.current > 15000
      ) {
        loadDataFromDriveBeforeSheets(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isLoggedIn]);

  // Manual trigger function for Sync-Back from Navbar / Drawer
  const handleTriggerSyncBack = async () => {
    await loadDataFromDriveBeforeSheets(true);
  };

  // Login handler: ดึงข้อมูลคืน (Sync Back) ทันทีเมื่อเข้าระบบครั้งแรก และบันทึกผู้ใช้งานลง Cloud หากยังไม่มี
  const handleLogin = async (user: UserProfile) => {
    const activeFbUser = auth.currentUser || googleUser;
    const enrichedUser: UserProfile = {
      ...user,
      name:
        user.role === 'admin' &&
        (!user.name || user.name === 'ผู้ดูแลระบบ (Admin)') &&
        activeFbUser?.displayName
          ? activeFbUser.displayName
          : user.name,
      email: user.email || activeFbUser?.email || '',
    };

    setLoggedOutFlag(false);
    setCurrentUserState(enrichedUser);
    setCurrentUser(enrichedUser);
    setIsLoggedIn(true);
    if (enrichedUser.role === 'admin') {
      setIsAdminVerified(true);
      setCurrentView('dashboard');
    } else if (enrichedUser.role === 'executive') {
      setIsAdminVerified(false);
      setCurrentView('dashboard');
    } else {
      setIsAdminVerified(false);
      setCurrentView('form');
    }

    // ดึงข้อมูลคืน Sync Back ทันทีเมื่อเข้าระบบ (แจ้งเตือนเฉพาะ Admin)
    const syncRes = await loadDataFromDriveBeforeSheets(enrichedUser.role === 'admin');
    const syncedStaff = syncRes?.staffList || getStoredStaff();

    // หากเพิ่งตั้งรหัสผ่านใหม่ในเครื่องแต่ Cloud ยังไม่ได้อัปเดตคอลัมน์ PIN ให้คงค่า pin_code ไว้
    if (enrichedUser.pin_code && enrichedUser.pin_code.trim() !== '') {
      const matched = syncedStaff.find((s) => s.id === enrichedUser.id);
      if (matched && (!matched.pin_code || matched.pin_code.trim() === '')) {
        const preserved = syncedStaff.map((s) =>
          s.id === enrichedUser.id ? { ...s, pin_code: enrichedUser.pin_code } : s
        );
        setStaffList(preserved);
        saveStaff(preserved);
      }
    }

    // ตรวจสอบว่าผู้ที่เข้าสู่ระบบมีรายชื่อในฐานข้อมูลแล้วหรือไม่ หากยังไม่มีให้บันทึกและซิงค์ลง Google Sheets & Drive
    const alreadyExists = syncedStaff.some(
      (s) =>
        s.id === enrichedUser.id ||
        (enrichedUser.email &&
          s.email &&
          s.email.toLowerCase() === enrichedUser.email.toLowerCase() &&
          s.role === enrichedUser.role) ||
        (s.name === enrichedUser.name && s.role === enrichedUser.role)
    );

    if (!alreadyExists) {
      const updatedStaff = deduplicateStaff([...syncedStaff, enrichedUser]);
      setStaffList(updatedStaff);
      saveStaff(updatedStaff);

      const token = syncRes?.token || (await getAccessToken()) || '';
      const spreadsheetId = syncRes?.spreadsheetId || googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();
      if ((token || hasNoLoginBridge()) && spreadsheetId) {
        try {
          await syncStaffToSheet(spreadsheetId, updatedStaff, token);
          await saveCurrentDatabaseSnapshotToDrive(token);
        } catch (err) {
          console.warn('Auto-register user to Cloud warning:', err);
        }
      }
    }
  };

  // Switch role handler (Admin <-> Executive <-> Staff): switching to Admin always requires passcode verification
  const handleSwitchRole = (role: UserRole) => {
    if (role === 'admin') {
      if (currentUser?.role !== 'admin') {
        setAdminAuthModalOpen(true);
        return;
      }
      setCurrentView('dashboard');
    } else if (role === 'executive') {
      setIsAdminVerified(false);
      const updated: UserProfile = {
        ...(currentUser || DEMO_USERS.executive),
        role: 'executive',
        position:
          currentUser?.role === 'executive' && currentUser?.position
            ? currentUser.position
            : 'ผู้บริหาร / ผู้บังคับบัญชา',
      };
      setCurrentUserState(updated);
      setCurrentUser(updated);
      setCurrentView('dashboard');
    } else {
      setIsAdminVerified(false);
      const updated: UserProfile = {
        ...(currentUser || DEMO_USERS.staff),
        role: 'staff',
      };
      setCurrentUserState(updated);
      setCurrentUser(updated);
      setCurrentView('form');
    }
  };

  // Logout handler
  const handleLogout = () => {
    setLoggedOutFlag(true);
    setIsLoggedIn(false);
    setIsAdminVerified(false);
  };

  // Google Login Trigger
  const handleGoogleLogin = async (
    intent?: Omit<RedirectLoginIntent, 'timestamp'>,
    forcePopup = false
  ): Promise<'success' | 'redirected' | false> => {
    setIsGoogleLoading(true);
    let wasRedirected = false;
    try {
      const res = await googleSignIn({ intent, forcePopup });
      if (res?.redirected) {
        wasRedirected = true;
        return 'redirected';
      }
      if (res?.user) {
        setGoogleUser(res.user);
        // โหลดข้อมูลจาก Google Drive ก่อน Google Sheets ทันทีที่เชื่อมต่อ Google
        await loadDataFromDriveBeforeSheets(true);
        return 'success';
      }
      return false;
    } catch (err: any) {
      setToastNotification({
        type: 'error',
        title: 'การเชื่อมต่อ Google ไม่สำเร็จ',
        message: err.message || 'โปรดตรวจสอบการอนุญาตสิทธิ์',
        persistent: Boolean(err?.unauthorizedDomain || err?.code === 'auth/redirect-state-lost'),
      });
      throw err;
    } finally {
      if (!wasRedirected) {
        setIsGoogleLoading(false);
      }
    }
  };

  const handleRetryPopupLogin = async (intent?: RedirectLoginIntent | null) => {
    setToastNotification(null);
    try {
      const res = await handleGoogleLogin(
        intent ? { type: intent.type, role: intent.role, targetUser: intent.targetUser } : { type: 'login_view' },
        true
      );
      if (res === 'success') {
        const signedInUser = auth.currentUser;
        if (intent?.type === 'admin_auth' && signedInUser) {
          if (!isAuthorizedAdminEmail(signedInUser.email)) {
            setToastNotification({
              type: 'error',
              title: 'ไม่มีสิทธิ์ผู้ดูแลระบบ',
              message: 'บัญชี Google นี้ไม่มีสิทธิ์เข้าใช้งานส่วนผู้ดูแลระบบ',
            });
            return;
          }
          setLoggedOutFlag(false);
          const activeUser = getCurrentUser();
          const targetProfile: UserProfile = intent.targetUser
            ? {
                ...intent.targetUser,
                email: intent.targetUser.email || signedInUser.email || '',
                role: 'admin',
              }
            : {
                ...(activeUser || DEMO_USERS.admin),
                name: activeUser?.name || signedInUser.displayName || 'ผู้ดูแลระบบ (Admin)',
                email: activeUser?.email || signedInUser.email || '',
                role: 'admin',
              };
          await handleLogin(targetProfile);
          setCurrentView('dashboard');
          setToastNotification({
            type: 'success',
            title: 'เข้าสู่ระบบผู้ดูแลสำเร็จ',
            message: 'ยืนยันสิทธิ์ผู้ดูแลระบบผ่านหน้าต่าง Popup และซิงค์ข้อมูลเรียบร้อยแล้ว',
          });
        } else if (intent?.type === 'sheets_modal') {
          setGoogleSheetsModalOpen(true);
        }
      }
    } catch (_) {
      // handleGoogleLogin already sets error toast
    }
  };

  // Helper to resolve spreadsheet and optional auth token without forcing Google Sign-In
  const ensureTokenAndSheet = async (
    _autoPrompt = false
  ): Promise<{ token: string | null; spreadsheetId: string | null; bridgeActive: boolean; redirected?: boolean }> => {
    const token = await getAccessToken();
    const bridgeActive = hasNoLoginBridge();
    let spreadsheetId = googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();

    if (!spreadsheetId && token) {
      try {
        const found = await findExistingInspectionSpreadsheet(token);
        if (found) {
          spreadsheetId = found.spreadsheetId;
          const newConf = {
            ...googleSheetsConfig,
            spreadsheetId: found.spreadsheetId,
            spreadsheetUrl: found.spreadsheetUrl,
            lastSyncedAt: new Date().toLocaleTimeString('th-TH'),
          };
          setGoogleSheetsConfig(newConf);
          saveGoogleSheetsConfig(newConf);
        }
      } catch (e) {
        console.warn('Auto search spreadsheet error:', e);
      }
    }

    return { token, spreadsheetId: spreadsheetId || null, bridgeActive };
  };

  // Submit Inspection Record
  const handleSubmitInspection = async (record: InspectionRecord) => {
    setIsSubmittingInspection(true);
    try {
      // 1. Save locally first so data is never lost
      let recordToSave = { ...record };
      const initialSaved = saveInspectionRecord(recordToSave);
      setInspections(initialSaved);
      setVehicles(getStoredVehicles());
      const syncErrors: string[] = [];

      const isAdmin = currentUser?.role === 'admin';

      // 2. Check optional Google token or login-free Apps Script Bridge
      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      const activeToken = token || '';
      const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

      let apiActivationUrl: string | undefined;
      if (canWriteCloud && spreadsheetId) {
        // Upload 4-side photos and attached document to Google Drive
        try {
          const driveLinks = await uploadInspectionMediaToDrive(activeToken, record);
          recordToSave.driveLinks = driveLinks;
        } catch (driveErr: any) {
          const formatted = formatGoogleApiError(driveErr?.message || 'อัปโหลดภาพไม่สำเร็จ', 'Google Drive API');
          apiActivationUrl = apiActivationUrl || formatted.activationUrl;
          syncErrors.push(`Google Drive: ${formatted.message}`);
        }

        // Sync full inspection table 1:1 with Google Drive & App
        try {
          const allLocal = await syncInspectionsFromIndexedDb();
          const mirroredList = [
            { ...recordToSave, googleSheetsSyncStatus: 'synced' as const },
            ...allLocal.filter((r) => r.id !== recordToSave.id),
          ];
          await syncInspectionsToSheet(spreadsheetId, mirroredList, activeToken);
          recordToSave.googleSheetsSyncStatus = 'synced';
        } catch (sheetErr: any) {
          const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกแถวไม่สำเร็จ', 'Google Sheets API');
          apiActivationUrl = apiActivationUrl || formatted.activationUrl;
          syncErrors.push(`Google Sheets: ${formatted.message}`);
        }
      }

      saveInspectionRecord(recordToSave);
      const updatedFullList = await syncInspectionsFromIndexedDb();
      setInspections(updatedFullList);
      const latestVehicles = getStoredVehicles();
      setVehicles(latestVehicles);

      // Automated background mirror of updated vehicle fleet & audit trail to Google Sheets & Drive
      if (canWriteCloud && spreadsheetId) {
        syncVehiclesToSheet(spreadsheetId, latestVehicles, activeToken).catch((err) => {
          console.warn('Vehicle fleet sync warning:', err);
        });
        saveCurrentDatabaseSnapshotToDrive(activeToken);
      }

      logSystemActivityAndSyncSheets(
        'ตรวจสภาพรถ',
        'ตรวจสภาพรถ',
        `${record.vehicleCode} (${record.plateNumber})`,
        `ผลตรวจ: ${record.overallStatus === 'normal' ? 'ปกติ/พร้อมใช้' : record.overallStatus === 'issue_found' ? 'พบปัญหาเล็กน้อย' : 'ส่งซ่อม/ไม่พร้อมใช้'} · ไมล์: ${record.odometerReading} กม.`
      );

      if (!isAdmin) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกการตรวจสภาพรถสำเร็จ!',
          message: `บันทึกข้อมูลการตรวจสภาพรถ ${record.vehicleCode} (${record.plateNumber}) เรียบร้อยแล้ว`,
        });
      } else if (syncErrors.length > 0) {
        setToastNotification({
          type: 'error',
          title: 'บันทึกในเครื่องแล้ว แต่พบข้อผิดพลาดในการซิงค์ Cloud',
          message: `บันทึกข้อมูลรถ ${record.vehicleCode} (${record.plateNumber}) แล้ว แต่ ${syncErrors.join(' | ')}`,
          linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
          linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ',
        });
      } else if (canWriteCloud) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกการตรวจสภาพรถสำเร็จและซิงค์ครบถ้วน!',
          message: `บันทึกข้อมูลรถ ${record.vehicleCode} (${record.plateNumber}) พร้อมอัปโหลดภาพลง Google Drive และบันทึกข้อมูลลง Google Sheets เรียบร้อยแล้ว`,
          linkUrl: recordToSave.driveLinks?.folderUrl || googleSheetsConfig.spreadsheetUrl,
          linkText: recordToSave.driveLinks?.folderUrl ? 'เปิดดูรูปใน Google Drive' : 'เปิดดูใน Google Sheets',
        });
      } else {
        setToastNotification({
          type: 'success',
          title: 'บันทึกการตรวจสภาพรถสำเร็จ!',
          message: `บันทึกข้อมูลรถ ${record.vehicleCode} (${record.plateNumber}) ในเครื่องแล้ว (สามารถตั้งค่า Apps Script URL ในเมนู Sheets เพื่อซิงค์อัตโนมัติโดยไม่ต้องล็อกอิน Google)`,
          linkUrl: googleSheetsConfig.spreadsheetUrl,
          linkText: 'เปิดดู Google Sheets',
        });
      }

      // Switch to dashboard to review history
      setCurrentView('dashboard');
    } catch (err: any) {
      console.warn('handleSubmitInspection warning:', err?.message || err);
      setToastNotification({
        type: 'error',
        title: 'เกิดข้อผิดพลาดในการบันทึก',
        message: err.message || 'ไม่สามารถบันทึกข้อมูลได้',
      });
    } finally {
      setIsSubmittingInspection(false);
    }
  };

  // Force single record sync to Google Drive & Sheets
  const handleSyncSingleRecord = async (record: InspectionRecord) => {
    setIsSyncingGSheets(true);
    try {
      const token = await getAccessToken();
      const bridgeActive = hasNoLoginBridge();
      const activeToken = token || '';

      if (!activeToken && !bridgeActive) {
        throw new Error('กรุณาตั้งค่า Apps Script Web App URL ในเมนู Google Sheets เพื่อซิงค์โดยไม่ต้องล็อกอิน Google (หรือกดลงชื่อเข้าใช้ Google)');
      }

      let updatedRecord = { ...record };

      // Upload media to Google Drive if not uploaded yet
      if (!updatedRecord.driveLinks?.folderUrl) {
        try {
          const driveLinks = await uploadInspectionMediaToDrive(activeToken, updatedRecord);
          updatedRecord.driveLinks = driveLinks;
        } catch (dErr) {
          console.warn('Drive upload error:', dErr);
        }
      }

      const sheetId = googleSheetsConfig.spreadsheetId || getActiveSpreadsheetId();
      updatedRecord.googleSheetsSyncStatus = sheetId ? 'synced' : updatedRecord.googleSheetsSyncStatus;
      updateInspectionRecord(updatedRecord);
      const latestInspections = getStoredInspections();
      setInspections(latestInspections);
      setSelectedRecordDetail(updatedRecord);

      if (sheetId) {
        await syncInspectionsToSheet(sheetId, latestInspections, activeToken);
      }
      void saveCurrentDatabaseSnapshotToDrive(activeToken);

      setToastNotification({
        type: 'success',
        title: 'ซิงค์ข้อมูลสำเร็จ',
        message: `อัปโหลดรูปภาพลง Google Drive และบันทึกผลลง Google Sheets เรียบร้อยแล้ว`,
        linkUrl: updatedRecord.driveLinks?.folderUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: 'เปิดดูใน Google Drive',
      });
    } catch (err: any) {
      setToastNotification({
        type: 'error',
        title: 'ไม่สามารถซิงค์ข้อมูลได้',
        message: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ',
      });
    } finally {
      setIsSyncingGSheets(false);
    }
  };

  // Delete single inspection (Admin only)
  const handleDeleteInspection = async (recordId: string) => {
    if (currentUser?.role !== 'admin') {
      setToastNotification({
        type: 'error',
        title: 'ไม่มีสิทธิ์ดำเนินการ',
        message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ลบประวัติการตรวจ',
      });
      return;
    }
    const targetRec = inspections.find((r) => r.id === recordId);
    const updated = deleteInspectionRecord(recordId);
    setInspections(updated);
    if (selectedRecordDetail?.id === recordId) {
      setSelectedRecordDetail(null);
    }

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      try {
        if (spreadsheetId) {
          await syncInspectionsToSheet(spreadsheetId, updated, token || '');
        }
        await saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete inspection cloud sync warning:', err?.message || err);
        const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถอัปเดต Google Sheets ได้', 'Google Sheets API');
        setToastNotification({
          type: 'error',
          title: 'ลบในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
          message: formatted.message,
          linkUrl: formatted.activationUrl,
          linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
        });
        return;
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบข้อมูลการตรวจ',
      'ตรวจสภาพรถ',
      targetRec ? `${targetRec.vehicleCode} (${targetRec.plateNumber})` : recordId,
      `ลบรายการตรวจสภาพประจำวันที่ ${targetRec?.uploadTimestamp || '-'} ออกจากระบบ`
    );

    setToastNotification({
      type: 'info',
      title: 'ลบประวัติการตรวจแล้ว',
      message: 'ลบรายการบันทึกการตรวจสภาพรถออกจากระบบ พร้อมอัปเดต Google Sheets & Google Drive เรียบร้อยแล้ว',
    });
  };

  // Clear all inspections (Admin only)
  const handleClearAllInspections = async () => {
    if (currentUser?.role !== 'admin') {
      setToastNotification({
        type: 'error',
        title: 'ไม่มีสิทธิ์ดำเนินการ',
        message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ล้างประวัติการตรวจ',
      });
      return;
    }
    const countBefore = inspections.length;
    const emptyList = clearAllInspectionRecords();
    setInspections(emptyList);
    setSelectedRecordDetail(null);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      if (spreadsheetId) {
        await syncInspectionsToSheet(spreadsheetId, [], token || '').catch(console.warn);
      }
      await saveCurrentDatabaseSnapshotToDrive(token || '');
    }

    logSystemActivityAndSyncSheets(
      'เคลียร์ตารางประวัติทั้งหมด',
      'ตรวจสภาพรถ',
      'ประวัติการตรวจสภาพทั้งหมด',
      `เคลียร์ประวัติการตรวจสภาพรถทั้งหมดจำนวน ${countBefore} รายการ เพื่อเตรียมทดสอบระบบ`
    );

    setToastNotification({
      type: 'info',
      title: 'ล้างประวัติการตรวจทั้งหมดแล้ว',
      message: 'เคลียร์ตารางประวัติการตรวจสภาพรถในแอป, Google Sheets และ Google Drive เรียบร้อยแล้ว',
    });
  };

  // Safe local cache reset & re-sync from Cloud (Single Source of Truth)
  const handleResetDemoData = async () => {
    resetToInitialDemoData();
    setVehicles([]);
    setInspections([]);
    setStaffList([]);
    setDamageRecords([]);
    setFuelLogs([]);
    setEquipmentInspections([]);
    setEquipmentRequisitions([]);
    setShiftSwaps([]);
    setSelectedRecordDetail(null);

    await loadDataFromDriveBeforeSheets(true);
  };

  // Clear all data completely for fresh system testing
  const handleClearAllSystemData = async (clearFleetAndStaff = false) => {
    if (currentUser?.role !== 'admin') {
      setToastNotification({
        type: 'error',
        title: 'ไม่มีสิทธิ์ดำเนินการ',
        message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ล้างข้อมูลทั้งหมด',
      });
      return;
    }
    clearAllSystemData(clearFleetAndStaff);
    setInspections([]);
    if (clearFleetAndStaff) {
      setVehicles([]);
    }
    setSelectedRecordDetail(null);
    setRecordToPrint(null);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      if (spreadsheetId) {
        await syncInspectionsToSheet(spreadsheetId, [], token || '').catch(console.warn);
        if (clearFleetAndStaff) {
          await syncVehiclesToSheet(spreadsheetId, [], token || '').catch(console.warn);
        }
      }
      await saveCurrentDatabaseSnapshotToDrive(token || '');
    }

    logSystemActivityAndSyncSheets(
      'ล้างข้อมูลระบบ',
      'ระบบภาพรวม',
      clearFleetAndStaff ? 'ข้อมูลตรวจ + รถยนต์ส่วนกลาง (รถกู้ชีพ)' : 'ข้อมูลประวัติการตรวจ',
      clearFleetAndStaff
        ? 'ล้างข้อมูลประวัติการตรวจและรายชื่อรถทั้งหมด เพื่อเริ่มต้นทดสอบระบบจากศูนย์'
        : 'เคลียร์ประวัติการตรวจทั้งหมด พร้อมสำหรับการเริ่มบันทึกตรวจรถรอบใหม่'
    );

    setToastNotification({
      type: 'info',
      title: 'ล้างข้อมูลเพื่อทดสอบระบบแล้ว',
      message: clearFleetAndStaff
        ? 'ล้างประวัติการตรวจและรายชื่อรถทั้งหมดแล้ว พร้อมให้เริ่มทดสอบระบบตั้งแต่ศูนย์'
        : 'เคลียร์ประวัติการตรวจทั้งหมดแล้ว พร้อมสำหรับการเริ่มบันทึกตรวจรถรอบใหม่',
    });
  };

  // Vehicle CRUD with automated Google Drive & Google Sheets Auto-Sync & audit log
  const handleSaveVehicle = async (vehicle: AmbulanceVehicle) => {
    let vehicleToSave = { ...vehicle };
    const syncErrors: string[] = [];
    let driveSucceeded = false;
    const isNew = !vehicles.some((v) => v.id === vehicle.id);

    // Save locally first so data is never lost if Google signInWithRedirect happens
    const initialVehList = [...vehicles];
    const initialVehIdx = initialVehList.findIndex((v) => v.id === vehicleToSave.id);
    if (initialVehIdx >= 0) {
      initialVehList[initialVehIdx] = vehicleToSave;
    } else {
      initialVehList.push(vehicleToSave);
    }
    setVehicles(initialVehList);
    saveVehicles(initialVehList);

    // 1. Check optional Google token or login-free Apps Script Bridge
    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

    let apiActivationUrl: string | undefined;
    if (canWriteCloud) {
      // 2. Upload real vehicle photo to Google Drive if it's a newly picked/captured data URL
      if (
        vehicleToSave.imageUrl &&
        vehicleToSave.imageUrl.startsWith('data:image/') &&
        !vehicleToSave.imageUrl.startsWith('data:image/svg+xml')
      ) {
        try {
          const driveRes = await uploadVehiclePhotoToDrive(activeToken, vehicleToSave);
          vehicleToSave.drivePhotoUrl = driveRes.drivePhotoUrl || vehicleToSave.drivePhotoUrl;
          vehicleToSave.driveFolderUrl = driveRes.driveFolderUrl || vehicleToSave.driveFolderUrl;
          driveSucceeded = Boolean(driveRes.drivePhotoUrl);
        } catch (driveErr: any) {
          console.warn('Google Drive vehicle photo upload warning:', driveErr?.message || driveErr);
          const formatted = formatGoogleApiError(driveErr?.message || 'อัปโหลดรูปรถไม่สำเร็จ', 'Google Drive API');
          apiActivationUrl = apiActivationUrl || formatted.activationUrl;
          syncErrors.push(`Google Drive: ${formatted.message}`);
        }
      }
    }

    const list = [...initialVehList];
    const idx = list.findIndex((v) => v.id === vehicleToSave.id);
    if (idx >= 0) {
      list[idx] = vehicleToSave;
    } else {
      list.push(vehicleToSave);
    }
    setVehicles(list);
    saveVehicles(list);

    // 3. Auto-sync fleet mirror to Google Sheets & background Google Drive Master DB
    if (canWriteCloud && spreadsheetId) {
      try {
        await syncVehiclesToSheet(spreadsheetId, list, activeToken);
      } catch (sheetErr: any) {
        console.warn('Google Sheets vehicle sync warning:', sheetErr?.message || sheetErr);
        const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกรายการรถลงตารางไม่สำเร็จ', 'Google Sheets API');
        apiActivationUrl = apiActivationUrl || formatted.activationUrl;
        syncErrors.push(`Google Sheets: ${formatted.message}`);
      }
      void saveCurrentDatabaseSnapshotToDrive(activeToken);
    }

    logSystemActivityAndSyncSheets(
      isNew ? 'เพิ่มรถกู้ชีพ' : 'แก้ไขข้อมูลรถกู้ชีพ',
      'รถกู้ชีพ BLS',
      `${vehicleToSave.code} (${vehicleToSave.plateNumber})`,
      `${isNew ? 'เพิ่มรถใหม่เข้าสู่ระบบ' : 'อัปเดตข้อมูลรถ'} · ยี่ห้อ/รุ่น: ${vehicleToSave.brandModel} · สถานะ: ${vehicleToSave.status} · ไมล์: ${vehicleToSave.currentOdometer} กม.${driveSucceeded ? ' · อัปโหลดรูปรถลง Drive แล้ว' : ''}`
    );

    if (syncErrors.length > 0) {
      setToastNotification({
        type: 'error',
        title: 'บันทึกข้อมูลรถในเครื่องแล้ว แต่พบข้อผิดพลาดในการซิงค์ Cloud',
        message: `บันทึกข้อมูลรถ ${vehicleToSave.code} แล้ว แต่ ${syncErrors.join(' | ')}`,
        linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
      });
    } else if (canWriteCloud) {
      setToastNotification({
        type: 'success',
        title: 'บันทึกข้อมูลรถและอัปโหลด Cloud สำเร็จ!',
        message: `บันทึกข้อมูลรถกู้ชีพ ${vehicleToSave.code} (${vehicleToSave.plateNumber})${driveSucceeded ? ' พร้อมอัปโหลดรูปรถลง Google Drive' : ''} และซิงค์ลง Google Sheets เรียบร้อยแล้ว`,
        linkUrl: vehicleToSave.driveFolderUrl || vehicleToSave.drivePhotoUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: vehicleToSave.driveFolderUrl || vehicleToSave.drivePhotoUrl
          ? 'เปิดดูรูปใน Google Drive'
          : 'เปิดดูใน Google Sheets',
      });
    } else {
      setToastNotification({
        type: 'success',
        title: 'บันทึกข้อมูลรถในเครื่องสำเร็จ!',
        message: `บันทึกข้อมูลรถกู้ชีพ ${vehicleToSave.code} (${vehicleToSave.plateNumber}) เรียบร้อยแล้ว`,
      });
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    const targetVeh = vehicles.find((v) => v.id === vehicleId);
    const filtered = vehicles.filter((v) => v.id !== vehicleId);
    setVehicles(filtered);
    saveVehicles(filtered);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      try {
        if (spreadsheetId) {
          await syncVehiclesToSheet(spreadsheetId, filtered, token || '');
        }
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete vehicle cloud sync warning:', err?.message || err);
        const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถลบข้อมูลรถจาก Google Sheets ได้', 'Google Sheets API');
        setToastNotification({
          type: 'error',
          title: 'ลบในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
          message: formatted.message,
          linkUrl: formatted.activationUrl,
          linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
        });
        return;
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบรถกู้ชีพ',
      'รถกู้ชีพ BLS',
      targetVeh ? `${targetVeh.code} (${targetVeh.plateNumber})` : vehicleId,
      `ลบรถกู้ชีพออกจากระบบเรียบร้อยแล้ว`
    );

    setToastNotification({
      type: 'info',
      title: 'ลบข้อมูลรถแล้ว',
      message: 'ลบรายการรถกู้ชีพออกจากระบบเรียบร้อยแล้ว',
    });
  };

  const handleUpdateVehicleStatus = async (vehicleId: string, status: VehicleStatus) => {
    const list = vehicles.map((v) => (v.id === vehicleId ? { ...v, status } : v));
    const targetVeh = vehicles.find((v) => v.id === vehicleId);
    setVehicles(list);
    saveVehicles(list);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      try {
        if (spreadsheetId) {
          await syncVehiclesToSheet(spreadsheetId, list, token || '');
        }
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Update vehicle status cloud sync warning:', err?.message || err);
        const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถอัปเดต Google Sheets ได้', 'Google Sheets API');
        setToastNotification({
          type: 'error',
          title: 'อัปเดตสถานะในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
          message: formatted.message,
          linkUrl: formatted.activationUrl,
          linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
        });
      }
    }

    logSystemActivityAndSyncSheets(
      'เปลี่ยนสถานะรถ',
      'รถกู้ชีพ BLS',
      targetVeh ? `${targetVeh.code} (${targetVeh.plateNumber})` : vehicleId,
      `เปลี่ยนสถานะความพร้อมของรถเป็น: ${status}`
    );
  };

  // Staff CRUD with automated Google Sheets & Drive sync & audit log
  const handleSaveStaff = async (staff: UserProfile) => {
    const list = [...staffList];
    const idx = list.findIndex((s) => s.id === staff.id);
    const isNew = idx < 0;
    if (!isNew) {
      list[idx] = staff;
    } else {
      list.push(staff);
    }
    const cleanList = deduplicateStaff(list);
    setStaffList(cleanList);
    saveStaff(cleanList);

    if (currentUser && currentUser.id === staff.id) {
      setCurrentUserState(staff);
      setCurrentUser(staff);
    }

    const syncErrors: string[] = [];
    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

    if (canWriteCloud && spreadsheetId) {
      try {
        await syncStaffToSheet(spreadsheetId, cleanList, activeToken);
      } catch (err: any) {
        syncErrors.push(`Google Sheets: ${err.message || 'ซิงค์ไม่สำเร็จ'}`);
      }
      void saveCurrentDatabaseSnapshotToDrive(activeToken);
    }

    logSystemActivityAndSyncSheets(
      isNew ? 'เพิ่มเจ้าหน้าที่' : 'แก้ไขข้อมูลเจ้าหน้าที่',
      'เจ้าหน้าที่',
      `${staff.name} (${staff.employeeId})`,
      `${isNew ? 'ลงทะเบียนเจ้าหน้าที่ใหม่' : 'แก้ไขข้อมูลเจ้าหน้าที่'} · ตำแหน่ง: ${staff.position || '-'} · แผนก: ${staff.department || '-'} · บทบาท: ${staff.role}`
    );

    if (syncErrors.length > 0) {
      setToastNotification({
        type: 'error',
        title: 'บันทึกในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง',
        message: `บันทึกข้อมูล ${staff.name} แล้ว แต่ ${syncErrors.join(' | ')}`,
      });
    } else {
      setToastNotification({
        type: 'success',
        title: 'บันทึกข้อมูลพนักงานสำเร็จ',
        message: canWriteCloud
          ? `บันทึกข้อมูล ${staff.name} (${staff.employeeId}) และซิงค์ลง Google Sheets & Google Drive เรียบร้อยแล้ว`
          : `บันทึกข้อมูล ${staff.name} (${staff.employeeId}) เรียบร้อยแล้ว`,
      });
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    const targetStaff = staffList.find((s) => s.id === staffId);
    const filtered = staffList.filter((s) => s.id !== staffId);
    setStaffList(filtered);
    saveStaff(filtered);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      try {
        if (spreadsheetId) {
          await syncStaffToSheet(spreadsheetId, filtered, token || '');
        }
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete staff cloud sync warning:', err?.message || err);
        const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถอัปเดต Google Sheets ได้', 'Google Sheets API');
        setToastNotification({
          type: 'error',
          title: 'ลบในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
          message: formatted.message,
          linkUrl: formatted.activationUrl,
          linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
        });
        return;
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบเจ้าหน้าที่',
      'เจ้าหน้าที่',
      targetStaff ? `${targetStaff.name} (${targetStaff.employeeId})` : staffId,
      `ลบเจ้าหน้าที่ออกจากฐานข้อมูลระบบ`
    );

    setToastNotification({
      type: 'info',
      title: 'ลบข้อมูลพนักงานแล้ว',
      message: 'ลบรายชื่อพนักงานออกจากระบบเรียบร้อยแล้ว',
    });
  };

  const handleUpdateStaffStatus = async (staffId: string, status: any) => {
    const list = staffList.map((s) => (s.id === staffId ? { ...s, status } : s));
    const targetStaff = staffList.find((s) => s.id === staffId);
    setStaffList(list);
    saveStaff(list);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if (token || bridgeActive) {
      try {
        if (spreadsheetId) {
          await syncStaffToSheet(spreadsheetId, list, token || '');
        }
        await saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Update staff status cloud sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      'เปลี่ยนสถานะเจ้าหน้าที่',
      'เจ้าหน้าที่',
      targetStaff ? `${targetStaff.name} (${targetStaff.employeeId})` : staffId,
      `เปลี่ยนสถานะการปฏิบัติงานเป็น: ${status}`
    );
  };

  // First-Time Staff PIN/Password Setup handler
  const handleSetStaffPin = async (
    staffId: string,
    newPin: string
  ): Promise<UserProfile | undefined> => {
    const cleanPin = newPin.trim();
    const list = staffList.map((s) => (s.id === staffId ? { ...s, pin_code: cleanPin } : s));
    const cleanList = deduplicateStaff(list);
    const updatedTarget = cleanList.find((s) => s.id === staffId);

    setStaffList(cleanList);
    saveStaff(cleanList);

    if (currentUser && currentUser.id === staffId && updatedTarget) {
      setCurrentUserState(updatedTarget);
      setCurrentUser(updatedTarget);
    }

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    if ((activeToken || bridgeActive) && spreadsheetId) {
      try {
        await syncStaffToSheet(spreadsheetId, cleanList, activeToken);
        await saveCurrentDatabaseSnapshotToDrive(activeToken);
      } catch (err: any) {
        console.warn('Set staff PIN cloud sync warning:', err?.message || err);
      }
    }

    if (updatedTarget) {
      logSystemActivityAndSyncSheets(
        'ตั้งรหัสผ่านครั้งแรก',
        'เจ้าหน้าที่',
        `${updatedTarget.name} (${updatedTarget.employeeId})`,
        'เจ้าหน้าที่ตั้งรหัสผ่าน (PIN/Password) สำหรับยืนยันตัวตนครั้งแรกเรียบร้อยแล้ว'
      );
      setToastNotification({
        type: 'success',
        title: 'ตั้งรหัสผ่านเรียบร้อยแล้ว',
        message: `บันทึกรหัสผ่านสำหรับบัญชี ${updatedTarget.name} และเข้าสู่ระบบเรียบร้อยแล้ว`,
      });
    }

    return updatedTarget;
  };

  // Admin Reset Staff PIN handler (clears pin_code to "")
  const handleResetStaffPin = async (staffId: string) => {
    if (currentUser?.role !== 'admin') return;
    const targetStaff = staffList.find((s) => s.id === staffId);
    const list = staffList.map((s) => (s.id === staffId ? { ...s, pin_code: '' } : s));
    const cleanList = deduplicateStaff(list);

    setStaffList(cleanList);
    saveStaff(cleanList);

    if (currentUser && currentUser.id === staffId) {
      const updatedSelf = { ...currentUser, pin_code: '' };
      setCurrentUserState(updatedSelf);
      setCurrentUser(updatedSelf);
    }

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

    if (canWriteCloud && spreadsheetId) {
      try {
        await syncStaffToSheet(spreadsheetId, cleanList, activeToken);
        await saveCurrentDatabaseSnapshotToDrive(activeToken);
      } catch (err: any) {
        console.warn('Reset staff PIN cloud sync warning:', err?.message || err);
        setToastNotification({
          type: 'error',
          title: 'รีเซ็ตในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง',
          message: `ล้างค่า pin_code ของ ${targetStaff?.name || staffId} แล้ว แต่ไม่สามารถซิงค์ Google Sheets ได้`,
        });
        return;
      }
    }

    logSystemActivityAndSyncSheets(
      'รีเซ็ตรหัสผ่านเจ้าหน้าที่',
      'เจ้าหน้าที่',
      targetStaff ? `${targetStaff.name} (${targetStaff.employeeId})` : staffId,
      'ผู้ดูแลระบบรีเซ็ตรหัสผ่าน (ล้างค่า pin_code กลับเป็นค่าว่าง) เพื่อให้เจ้าหน้าที่ตั้งรหัสใหม่ในการเข้าสู่ระบบครั้งถัดไป'
    );

    setToastNotification({
      type: 'success',
      title: 'รีเซ็ตรหัสผ่านสำเร็จ',
      message: targetStaff
        ? `ล้างค่ารหัสผ่านของ ${targetStaff.name} (${targetStaff.employeeId}) กลับเป็นค่าว่างแล้ว เจ้าหน้าที่จะต้องตั้งรหัสผ่านใหม่ในครั้งถัดไป`
        : 'ล้างค่ารหัสผ่านเจ้าหน้าที่กลับเป็นค่าว่างเรียบร้อยแล้ว',
    });
  };

  // Damage Records handlers with Google Drive & Sheets Auto-Sync
  const handleSaveDamage = async (item: VehicleDamageItem) => {
    let itemToSave = { ...item };
    const syncErrors: string[] = [];
    let driveSucceeded = false;
    let syncSucceeded = false;

    const isEditing = damageRecords.some((d) => d.id === item.id);

    // Save locally first so data is preserved if signInWithRedirect triggers
    const preSavedDamage = saveDamageRecord(itemToSave);
    setDamageRecords(preSavedDamage);

    const isAdmin = currentUser?.role === 'admin';

    // 1. Check optional Google token or login-free Apps Script Bridge
    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

    let apiActivationUrl: string | undefined;
    if (canWriteCloud) {
      // Upload damage photos to Google Drive
      try {
        if (
          itemToSave.photoUrl.startsWith('data:image/') ||
          (itemToSave.additionalPhotos && itemToSave.additionalPhotos.some((p) => p.startsWith('data:image/')))
        ) {
          const driveRes = await uploadDamagePhotosToDrive(activeToken, itemToSave);
          itemToSave.drivePhotoUrl = driveRes.drivePhotoUrl || itemToSave.drivePhotoUrl;
          itemToSave.driveAdditionalPhotoUrls = driveRes.driveAdditionalPhotoUrls || itemToSave.driveAdditionalPhotoUrls;
          itemToSave.driveFolderUrl = driveRes.driveFolderUrl || itemToSave.driveFolderUrl;
          driveSucceeded = Boolean(driveRes.drivePhotoUrl || (driveRes.driveAdditionalPhotoUrls && driveRes.driveAdditionalPhotoUrls.length > 0));
        } else {
          driveSucceeded = true;
        }
      } catch (driveErr: any) {
        console.warn('Google Drive damage photo upload warning:', driveErr?.message || driveErr);
        const formatted = formatGoogleApiError(driveErr?.message || 'อัปโหลดภาพไม่สำเร็จ', 'Google Drive API');
        apiActivationUrl = apiActivationUrl || formatted.activationUrl;
        syncErrors.push(`Google Drive: ${formatted.message}`);
      }
    }

    const updated = saveDamageRecord(itemToSave);
    setDamageRecords(updated);

    // Auto-sync entire damage records table to Google Sheets & background Google Drive Master DB
    if (canWriteCloud && spreadsheetId) {
      try {
        await syncDamageToSheet(spreadsheetId, updated, activeToken);
        syncSucceeded = true;
        itemToSave.googleSheetsSyncStatus = 'synced';
        void saveCurrentDatabaseSnapshotToDrive(activeToken);
      } catch (sheetErr: any) {
        console.warn('Google Sheets damage sync warning:', sheetErr?.message || sheetErr);
        const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกลงตารางไม่สำเร็จ', 'Google Sheets API');
        apiActivationUrl = apiActivationUrl || formatted.activationUrl;
        syncErrors.push(`Google Sheets: ${formatted.message}`);
      }
    }

    const totalPhotos = 1 + (item.additionalPhotos?.length || 0);
    logSystemActivityAndSyncSheets(
      isEditing ? 'แก้ไขข้อมูลรอยตัวรถ' : 'บันทึกรอยรอบตัวรถ',
      'รอยรอบตัวรถ',
      `${item.vehicleCode} (${item.plateNumber})`,
      `ตำแหน่ง: ${item.positionArea} · ระดับ: ${item.severity} · รูปภาพ: ${totalPhotos} รูป · รายละเอียด: ${item.description || '-'} ${driveSucceeded ? '· อัปโหลดลง Drive แล้ว' : ''}`
    );

    if (!isAdmin) {
      setToastNotification({
        type: 'success',
        title: isEditing ? 'แก้ไขข้อมูลรอยตัวรถสำเร็จ!' : 'บันทึกรอยตัวรถสำเร็จ!',
        message: `${isEditing ? 'แก้ไขข้อมูลรอย' : 'บันทึกรอย'} "${item.positionArea}" ของรถ ${item.vehicleCode} เรียบร้อยแล้ว`,
      });
    } else if (syncErrors.length > 0) {
      setToastNotification({
        type: 'error',
        title: isEditing ? 'แก้ไขในเครื่องแล้ว แต่พบข้อผิดพลาดในการซิงค์ Cloud' : 'บันทึกในเครื่องแล้ว แต่พบข้อผิดพลาดในการซิงค์ Cloud',
        message: `${isEditing ? 'แก้ไขข้อมูลรอยตัวรถแล้ว' : 'บันทึกข้อมูลรอยตัวรถแล้ว'} แต่ ${syncErrors.join(' | ')}`,
        linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
      });
    } else if (canWriteCloud) {
      setToastNotification({
        type: 'success',
        title: isEditing ? 'แก้ไขข้อมูลรอยตัวรถสำเร็จและซิงค์ครบถ้วน!' : 'บันทึกรอยตัวรถสำเร็จและซิงค์ครบถ้วน!',
        message: `${isEditing ? 'แก้ไขข้อมูลรอย' : 'บันทึกรอย'} "${item.positionArea}" ของรถ ${item.vehicleCode} (${totalPhotos} รูป) พร้อมอัปโหลดลง Google Drive และบันทึกลง Google Sheets เรียบร้อยแล้ว`,
        linkUrl: itemToSave.driveFolderUrl || itemToSave.drivePhotoUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: itemToSave.driveFolderUrl || itemToSave.drivePhotoUrl
          ? 'เปิดดูรูปใน Google Drive'
          : 'เปิดดูใน Google Sheets',
      });
    } else {
      setToastNotification({
        type: 'success',
        title: isEditing ? 'แก้ไขข้อมูลรอยตัวรถสำเร็จ!' : 'บันทึกรอยตัวรถสำเร็จ!',
        message: `${isEditing ? 'แก้ไขข้อมูลรอย' : 'บันทึกรอย'} "${item.positionArea}" ของรถ ${item.vehicleCode} (${totalPhotos} รูป) เรียบร้อยแล้ว`,
      });
    }
  };

  const handleDeleteDamage = async (id: string) => {
    const isAdmin = currentUser?.role === 'admin';
    const target = damageRecords.find((d) => d.id === id);
    const updated = deleteDamageRecord(id);
    setDamageRecords(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncDamageToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete damage sheet sync warning:', err?.message || err);
        if (isAdmin) {
          const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถลบข้อมูลจาก Google Sheets ได้', 'Google Sheets API');
          setToastNotification({
            type: 'error',
            title: 'ลบในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
            message: formatted.message,
            linkUrl: formatted.activationUrl,
            linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
          });
          return;
        }
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบข้อมูลรอยตัวรถ',
      'รอยรอบตัวรถ',
      target ? `${target.vehicleCode} - ${target.positionArea}` : id,
      `ลบประวัติรอยตัวรถออกจากระบบและอัปเดตลง Google Sheets และ Google Drive`
    );
    setToastNotification({
      type: 'info',
      title: 'ลบข้อมูลรอยตัวรถแล้ว',
      message: isAdmin && (token || bridgeActive)
        ? 'ลบประวัติรอยตัวรถออกจากระบบและอัปเดตลง Google Sheets และ Google Drive เรียบร้อยแล้ว'
        : 'ลบประวัติรอยตัวรถออกจากระบบเรียบร้อยแล้ว',
    });
  };

  const handleUpdateDamageStatus = async (id: string, resolved: boolean) => {
    const isAdmin = currentUser?.role === 'admin';
    const target = damageRecords.find((d) => d.id === id);
    if (!target) return;

    const updatedItem = { ...target, resolved };
    const updated = saveDamageRecord(updatedItem);
    setDamageRecords(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncDamageToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Update damage status sheet sync warning:', err?.message || err);
        if (isAdmin) {
          const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถอัปเดต Google Sheets ได้', 'Google Sheets API');
          setToastNotification({
            type: 'error',
            title: 'อัปเดตสถานะในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
            message: formatted.message,
            linkUrl: formatted.activationUrl,
            linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
          });
          return;
        }
      }
    }

    logSystemActivityAndSyncSheets(
      'อัปเดตสถานะรอยตัวรถ',
      'รอยรอบตัวรถ',
      `${target.vehicleCode} - ${target.positionArea}`,
      `เปลี่ยนสถานะเป็น: ${resolved ? 'ซ่อมสี/แก้ไขเรียบร้อยแล้ว' : 'รอการซ่อมสี/แก้ไข'}`
    );

    setToastNotification({
      type: 'success',
      title: 'อัปเดตสถานะรอยตัวรถแล้ว',
      message: isAdmin && (token || bridgeActive)
        ? `เปลี่ยนสถานะเป็น "${resolved ? 'ซ่อมแล้ว' : 'รอซ่อม'}" และอัปเดตลง Google Sheets และ Google Drive เรียบร้อยแล้ว`
        : `เปลี่ยนสถานะเป็น "${resolved ? 'ซ่อมแล้ว' : 'รอซ่อม'}" เรียบร้อยแล้ว`,
    });
  };

  // Fuel Log handlers with Google Drive & Sheets Auto-Sync
  const handleSaveFuelLog = async (log: FuelLogRecord) => {
    let logToSave = { ...log };
    const syncErrors: string[] = [];
    let driveSucceeded = false;
    let syncSucceeded = false;
    let apiActivationUrl: string | undefined;

    // Save locally first and use the recalculated record for cloud sync & audit logging
    const preSavedFuel = saveFuelLog(logToSave);
    logToSave = preSavedFuel.find((f) => f.id === logToSave.id) || logToSave;
    setFuelLogs(preSavedFuel);

    const isAdmin = currentUser?.role === 'admin';

    // 1. Check optional Google token or login-free Apps Script Bridge
    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

    if (canWriteCloud && spreadsheetId) {
      // 1. Upload receipt / slip photo to Google Drive
      if (logToSave.receiptPhotoUrl && logToSave.receiptPhotoUrl.startsWith('data:')) {
        try {
          const driveRes = await uploadFuelReceiptToDrive(activeToken, logToSave);
          logToSave.receiptDriveUrl = driveRes.receiptDriveUrl;
          logToSave.driveFolderUrl = driveRes.driveFolderUrl;
          driveSucceeded = Boolean(driveRes.receiptDriveUrl);
        } catch (driveErr: any) {
          console.warn('Google Drive fuel receipt upload warning:', driveErr?.message || driveErr);
          const formatted = formatGoogleApiError(driveErr?.message || 'อัปโหลดสลิปไม่สำเร็จ', 'Google Drive API');
          apiActivationUrl = apiActivationUrl || formatted.activationUrl;
          syncErrors.push(`Google Drive: ${formatted.message}`);
        }
      }
    }

    const updated = saveFuelLog(logToSave);
    setFuelLogs(updated);

    // Update vehicle's currentOdometer if fuel log odometer is higher
    const vehIdx = vehicles.findIndex((v) => v.id === log.vehicleId);
    if (vehIdx >= 0 && log.odometer > (vehicles[vehIdx].currentOdometer || 0)) {
      const updatedVehicles = [...vehicles];
      updatedVehicles[vehIdx] = {
        ...updatedVehicles[vehIdx],
        currentOdometer: log.odometer,
      };
      setVehicles(updatedVehicles);
      saveVehicles(updatedVehicles);

      if (canWriteCloud && spreadsheetId) {
        syncVehiclesToSheet(spreadsheetId, updatedVehicles, activeToken).catch((err) => {
          console.warn('Vehicle fleet sync warning:', err);
        });
      }
    }

    // Single authoritative sync of recalculated fuel logs to Google Sheets (eliminates double write) + background Drive backup
    if (canWriteCloud && spreadsheetId) {
      try {
        await syncFuelLogsToSheet(spreadsheetId, updated, activeToken);
        syncSucceeded = true;
        logToSave.googleSheetsSyncStatus = 'synced';
        const syncedList = saveFuelLog(logToSave);
        setFuelLogs(syncedList);
      } catch (sheetErr: any) {
        console.warn('Google Sheets fuel sync warning:', sheetErr?.message || sheetErr);
        const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกแถวไม่สำเร็จ', 'Google Sheets API');
        apiActivationUrl = apiActivationUrl || formatted.activationUrl;
        syncErrors.push(`Google Sheets: ${formatted.message}`);
      }
      void saveCurrentDatabaseSnapshotToDrive(activeToken);
    }

    const savedRec = updated.find((f) => f.id === logToSave.id) || logToSave;
    logSystemActivityAndSyncSheets(
      'บันทึกเติมน้ำมัน',
      'ประวัติเติมน้ำมัน',
      `${savedRec.vehicleCode} (${savedRec.plateNumber})`,
      `ไมล์: ${savedRec.odometer.toLocaleString()} กม. · ${savedRec.liters} ลิตร · วิ่งได้: ${savedRec.distanceDriven ? `${savedRec.distanceDriven.toLocaleString()} กม.` : '-'}${savedRec.kmPerLiter ? ` · ${savedRec.kmPerLiter.toFixed(2)} กม./ลิตร` : ''} ${driveSucceeded ? '· แนบสลิปใน Drive แล้ว' : ''}`
    );

    if (!isAdmin) {
      setToastNotification({
        type: 'success',
        title: 'บันทึกประวัติเติมน้ำมันสำเร็จ!',
        message: `บันทึกการเติมน้ำมันรถ ${log.vehicleCode} (${log.liters} ลิตร) เรียบร้อยแล้ว`,
      });
    } else if (syncErrors.length > 0) {
      setToastNotification({
        type: 'error',
        title: 'บันทึกในเครื่องแล้ว แต่พบข้อผิดพลาดในการซิงค์ Cloud',
        message: `บันทึกประวัติเติมน้ำมันแล้ว แต่ ${syncErrors.join(' | ')}`,
        linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
      });
    } else if (canWriteCloud) {
      setToastNotification({
        type: 'success',
        title: 'บันทึกประวัติเติมน้ำมันสำเร็จและซิงค์ครบถ้วน!',
        message: `บันทึกการเติมน้ำมันรถ ${log.vehicleCode} (${log.liters} ลิตร) พร้อมอัปเดต Google Sheets & Google Drive เรียบร้อยแล้ว`,
        linkUrl: logToSave.receiptDriveUrl || logToSave.driveFolderUrl || googleSheetsConfig.spreadsheetUrl,
        linkText: logToSave.receiptDriveUrl
          ? 'เปิดดูสลิปใน Google Drive'
          : 'เปิดดูใน Google Sheets',
      });
    } else {
      setToastNotification({
        type: 'success',
        title: 'บันทึกประวัติเติมน้ำมันสำเร็จ!',
        message: `บันทึกการเติมน้ำมันรถ ${log.vehicleCode} (${log.liters} ลิตร) เรียบร้อยแล้ว`,
      });
    }
  };

    const handleMarkPrinted = (
      recordIds: string[],
      moduleLabel: string,
      targetLabel?: string
    ) => {
      const validIds = recordIds.filter(Boolean);
      if (validIds.length === 0) return;
      const updatedMap = markRecordsAsPrinted(validIds, currentUser?.name);
      setPrintedRecords(updatedMap);
      saveCurrentDatabaseSnapshotToDrive();
      logSystemActivityAndSyncSheets(
        'พิมพ์รายงาน',
        moduleLabel,
        targetLabel || validIds.join(', '),
        `สั่งพิมพ์ / บันทึก PDF แล้ว (${validIds.length} รายการ)`
      );
    };

    const handleDeleteFuelLog = async (id: string) => {
    const target = fuelLogs.find((f) => f.id === id);
    const updated = deleteFuelLog(id);
    setFuelLogs(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncFuelLogsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete fuel log sheet sync warning:', err?.message || err);
        const formatted = formatGoogleApiError(err?.message || 'ไม่สามารถลบข้อมูลจาก Google Sheets ได้', 'Google Sheets API');
        setToastNotification({
          type: 'error',
          title: 'ลบในเครื่องแล้ว แต่ซิงค์ Google Sheets/Drive ขัดข้อง',
          message: formatted.message,
          linkUrl: formatted.activationUrl,
          linkText: formatted.activationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : undefined,
        });
        return;
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบประวัติเติมน้ำมัน',
      'ประวัติเติมน้ำมัน',
      target ? `${target.vehicleCode} (${target.fuelDate})` : id,
      `ลบข้อมูลการเติมน้ำมันออกจากระบบและอัปเดตลง Google Sheets`
    );
    setToastNotification({
      type: 'info',
      title: 'ลบข้อมูลเติมน้ำมันแล้ว',
      message: 'ลบรายการบันทึกการเติมน้ำมันและอัปเดต Google Sheets เรียบร้อยแล้ว',
    });
  };

  // BLS Equipment Readiness handlers with Admin-only Cloud Sync notifications
  const [isSubmittingEquipment, setIsSubmittingEquipment] = useState(false);

  const handleSaveEquipmentInspection = async (record: EquipmentInspectionRecord) => {
    setIsSubmittingEquipment(true);
    try {
      let recordToSave = { ...record };
      const preSaved = saveEquipmentInspection(recordToSave);
      setEquipmentInspections(preSaved);

      const isAdmin = currentUser?.role === 'admin';
      const syncErrors: string[] = [];
      let apiActivationUrl: string | undefined;

      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      const activeToken = token || '';
      const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

      if (canWriteCloud && spreadsheetId) {
        try {
          // Pull latest cloud equipment rows first so saving from one device never overwrites records saved on other devices
          let mergedWithCloud: EquipmentInspectionRecord[] | null = null;
          try {
            const remoteEq = await pullEquipmentInspectionsFromSheet(
              spreadsheetId,
              activeToken,
              vehicles
            );
            const currentLocal = getStoredEquipmentInspections();
            const reconciledRemote = reconcileEquipmentInspectionsList(
              remoteEq.records,
              currentLocal,
              remoteEq.exactIds
            );
            recordToSave.googleSheetsSyncStatus = 'synced';
            mergedWithCloud = [
              recordToSave,
              ...reconciledRemote.filter((r) => r.id !== recordToSave.id),
            ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          } catch (prePullErr) {
            console.warn('Pre-save equipment pull warning (falling back to append):', prePullErr);
          }

          if (mergedWithCloud) {
            await syncEquipmentInspectionsToSheet(spreadsheetId, mergedWithCloud, activeToken);
            saveAllEquipmentInspections(mergedWithCloud);
            setEquipmentInspections(mergedWithCloud);
          } else {
            await appendEquipmentInspectionToSheet(spreadsheetId, recordToSave, activeToken);
            recordToSave.googleSheetsSyncStatus = 'synced';
            const updated = saveEquipmentInspection(recordToSave);
            setEquipmentInspections(updated);
          }

          void saveCurrentDatabaseSnapshotToDrive(activeToken);
        } catch (sheetErr: any) {
          const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกลงตารางไม่สำเร็จ', 'Google Sheets API');
          apiActivationUrl = formatted.activationUrl;
          syncErrors.push(`Google Sheets: ${formatted.message}`);
        }
      }

      logSystemActivityAndSyncSheets(
        'ตรวจความพร้อมอุปกรณ์ BLS',
        'อุปกรณ์กู้ชีพ BLS',
        `${record.teamLabel} (${record.inspectDateFormatted})`,
        `${record.organizationName} · เกณฑ์บังคับผ่าน ${record.requiredPassedCount}/${record.requiredTotalCount} รายการ`
      );

      if (!isAdmin) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกผลตรวจความพร้อมอุปกรณ์สำเร็จ!',
          message: `บันทึกข้อมูล ${record.teamLabel} ประจำวันที่ ${record.inspectDateFormatted} เรียบร้อยแล้ว`,
        });
      } else if (syncErrors.length > 0) {
        setToastNotification({
          type: 'error',
          title: 'บันทึกในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง',
          message: `บันทึกข้อมูลอุปกรณ์แล้ว แต่ ${syncErrors.join(' | ')}`,
          linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
          linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
        });
      } else if (canWriteCloud) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกตรวจอุปกรณ์ BLS และซิงค์ครบถ้วน!',
          message: `บันทึก ${record.teamLabel} ประจำวันที่ ${record.inspectDateFormatted} ลง Google Sheets & Google Drive เรียบร้อยแล้ว`,
          linkUrl: googleSheetsConfig.spreadsheetUrl,
          linkText: 'เปิดดูใน Google Sheets',
        });
      } else {
        setToastNotification({
          type: 'success',
          title: 'บันทึกผลตรวจความพร้อมอุปกรณ์สำเร็จ!',
          message: `บันทึกข้อมูล ${record.teamLabel} ประจำวันที่ ${record.inspectDateFormatted} เรียบร้อยแล้ว`,
        });
      }
    } catch (err: any) {
      setToastNotification({
        type: 'error',
        title: 'เกิดข้อผิดพลาดในการบันทึก',
        message: err?.message || 'ไม่สามารถบันทึกข้อมูลได้',
      });
    } finally {
      setIsSubmittingEquipment(false);
    }
  };

  const handleDeleteEquipmentInspection = async (id: string) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) return;
    const target = equipmentInspections.find((r) => r.id === id);
    const updated = deleteEquipmentInspection(id);
    setEquipmentInspections(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    const activeToken = token || '';
    if ((activeToken || bridgeActive) && spreadsheetId) {
      try {
        let finalList = updated;
        try {
          const remoteEq = await pullEquipmentInspectionsFromSheet(
            spreadsheetId,
            activeToken,
            vehicles
          );
          const reconciledRemote = reconcileEquipmentInspectionsList(
            remoteEq.records,
            updated,
            remoteEq.exactIds
          );
          finalList = reconciledRemote.filter((r) => r.id !== id);
          saveAllEquipmentInspections(finalList);
          setEquipmentInspections(finalList);
        } catch (prePullErr) {
          console.warn('Pre-delete equipment pull warning:', prePullErr);
        }
        await syncEquipmentInspectionsToSheet(spreadsheetId, finalList, activeToken);
        void saveCurrentDatabaseSnapshotToDrive(activeToken);
      } catch (err: any) {
        console.warn('Delete equipment inspection sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบประวัติตรวจอุปกรณ์ BLS',
      'อุปกรณ์กู้ชีพ BLS',
      target ? `${target.teamLabel} (${target.inspectDateFormatted})` : id,
      'ลบประวัติการตรวจความพร้อมอุปกรณ์ออกจากระบบ'
    );

    setToastNotification({
      type: 'info',
      title: 'ลบประวัติตรวจอุปกรณ์แล้ว',
      message: 'ลบรายการตรวจความพร้อมอุปกรณ์ออกจากระบบเรียบร้อยแล้ว',
    });
  };

  // BLS Equipment Requisition handlers
  const [isSubmittingRequisition, setIsSubmittingRequisition] = useState(false);

  const handleSaveEquipmentRequisition = async (
    record: EquipmentRequisitionRecord,
    isEdit = false
  ) => {
    const isAdmin = currentUser?.role === 'admin';
    if (isEdit && !isAdmin) {
      setToastNotification({
        type: 'error',
        title: 'ไม่มีสิทธิ์แก้ไขใบเบิก',
        message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถแก้ไขใบเบิกอุปกรณ์และเวชภัณฑ์ได้',
      });
      return;
    }

    setIsSubmittingRequisition(true);
    try {
      const previousRecord = isEdit
        ? equipmentRequisitions.find((r) => r.id === record.id)
        : undefined;
      let recordToSave = { ...record };
      const preSaved = saveEquipmentRequisition(recordToSave);
      setEquipmentRequisitions(preSaved);

      let latestStockItems: StockItemRecord[] | null = null;
      let latestStockMovements: StockMovementRecord[] | null = null;
      let stockChanged = false;
      let stockDeductedCount = 0;

      if (isEdit) {
        const reconcileRes = reconcileStockForEditedRequisition(
          previousRecord,
          recordToSave,
          currentUser?.name || recordToSave.requesterName,
          currentUser?.role || recordToSave.requesterRole
        );
        stockChanged = reconcileRes.changed;
        stockDeductedCount = reconcileRes.deductedCount;
        if (reconcileRes.changed) {
          setStockItems(reconcileRes.items);
          setStockMovements(reconcileRes.movements);
          latestStockItems = reconcileRes.items;
          latestStockMovements = reconcileRes.movements;
        }
      } else {
        // Immediately deduct requisitioned items from EMS stock (allowing negative balances)
        const stockDeductRes = deductStockFromRequisition(
          recordToSave,
          currentUser?.name || recordToSave.requesterName,
          currentUser?.role || recordToSave.requesterRole
        );
        stockChanged = stockDeductRes.deductedCount > 0;
        stockDeductedCount = stockDeductRes.deductedCount;
        if (stockDeductRes.deductedCount > 0) {
          setStockItems(stockDeductRes.items);
          setStockMovements(stockDeductRes.movements);
          latestStockItems = stockDeductRes.items;
          latestStockMovements = stockDeductRes.movements;
        }
      }

      const syncErrors: string[] = [];
      let apiActivationUrl: string | undefined;

      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      const activeToken = token || '';
      const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

      if (canWriteCloud && spreadsheetId) {
        try {
          recordToSave.googleSheetsSyncStatus = 'synced';
          const updated = saveEquipmentRequisition(recordToSave);
          setEquipmentRequisitions(updated);
          const syncTasks: Promise<unknown>[] = [
            syncRequisitionsToSheet(spreadsheetId, updated, activeToken),
          ];
          if (stockChanged && latestStockItems && latestStockMovements) {
            syncTasks.push(
              syncStockItemsToSheet(spreadsheetId, latestStockItems, activeToken),
              syncStockMovementsToSheet(spreadsheetId, latestStockMovements, activeToken)
            );
          }
          await Promise.allSettled(syncTasks);
          void saveCurrentDatabaseSnapshotToDrive(activeToken);
        } catch (sheetErr: any) {
          recordToSave.googleSheetsSyncStatus = 'pending';
          const fallbackList = saveEquipmentRequisition(recordToSave);
          setEquipmentRequisitions(fallbackList);
          const formatted = formatGoogleApiError(sheetErr?.message || 'บันทึกลงตารางไม่สำเร็จ', 'Google Sheets API');
          apiActivationUrl = formatted.activationUrl;
          syncErrors.push(`Google Sheets: ${formatted.message}`);
        }
      }

      const stockNote = isEdit
        ? stockChanged
          ? ` · ปรับปรุงยอดสต๊อก (${stockDeductedCount} รายการ) แล้ว`
          : ''
        : stockDeductedCount > 0
        ? ` · ตัดสต๊อก ${stockDeductedCount} รายการแล้ว`
        : '';

      logSystemActivityAndSyncSheets(
        isEdit ? 'แก้ไขใบเบิกอุปกรณ์' : 'บันทึกใบเบิกอุปกรณ์',
        'เบิกอุปกรณ์และเวชภัณฑ์',
        `${record.requisitionNo} · ${record.teamLabel}`,
        `${isEdit ? 'แก้ไขโดย' : 'ผู้ขอเบิก'}: ${isEdit ? currentUser?.name || record.requesterName : record.requesterName} · ${record.totalItemTypes} รายการ (${record.totalQuantity} ชิ้น/หน่วย)${stockNote}`
      );

      if (!isAdmin) {
        setToastNotification({
          type: 'success',
          title: 'ส่งใบเบิกอุปกรณ์และตัดสต๊อกสำเร็จ!',
          message: `บันทึกใบเบิกเลขที่ ${record.requisitionNo} (${record.totalItemTypes} รายการ, ${record.totalQuantity} หน่วย)${stockNote} เรียบร้อยแล้ว`,
        });
      } else if (syncErrors.length > 0) {
        setToastNotification({
          type: 'error',
          title: isEdit
            ? 'แก้ไขใบเบิกในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง'
            : 'บันทึกใบเบิกในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง',
          message: `บันทึกใบเบิก ${record.requisitionNo} แล้ว${stockNote} แต่ ${syncErrors.join(' | ')}`,
          linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
          linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
        });
      } else if (canWriteCloud) {
        setToastNotification({
          type: 'success',
          title: isEdit
            ? 'แก้ไขใบเบิกอุปกรณ์และปรับปรุงสต๊อกแล้ว!'
            : 'บันทึกใบเบิกอุปกรณ์และตัดสต๊อกครบถ้วน!',
          message: `${isEdit ? 'แก้ไข' : 'บันทึก'}ใบเบิก ${record.requisitionNo} (${record.totalItemTypes} รายการ)${stockNote} ลง Google Sheets & Google Drive เรียบร้อยแล้ว`,
          linkUrl: googleSheetsConfig.spreadsheetUrl,
          linkText: 'เปิดดูใน Google Sheets',
        });
      } else {
        setToastNotification({
          type: 'success',
          title: isEdit
            ? 'แก้ไขใบเบิกอุปกรณ์และปรับปรุงสต๊อกแล้ว!'
            : 'ส่งใบเบิกอุปกรณ์และตัดสต๊อกสำเร็จ!',
          message: `${isEdit ? 'แก้ไข' : 'บันทึก'}ใบเบิกเลขที่ ${record.requisitionNo} (${record.totalItemTypes} รายการ, ${record.totalQuantity} หน่วย)${stockNote} เรียบร้อยแล้ว`,
        });
      }
    } catch (err: any) {
      setToastNotification({
        type: 'error',
        title: isEdit ? 'เกิดข้อผิดพลาดในการแก้ไขใบเบิก' : 'เกิดข้อผิดพลาดในการบันทึกใบเบิก',
        message: err?.message || 'ไม่สามารถบันทึกใบเบิกอุปกรณ์ได้',
      });
    } finally {
      setIsSubmittingRequisition(false);
    }
  };

  const handleUpdateRequisitionStatus = async (id: string, status: EquipmentRequisitionStatus) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) return;
    const target = equipmentRequisitions.find((r) => r.id === id);
    if (!target) return;

    const nowText = new Date().toLocaleString('th-TH');
    const updatedItem: EquipmentRequisitionRecord = {
      ...target,
      status,
      ...(status === 'approved'
        ? { approvedBy: currentUser.name, approvedAt: nowText }
        : {}),
      ...(status === 'dispensed'
        ? {
            approvedBy: target.approvedBy || currentUser.name,
            approvedAt: target.approvedAt || nowText,
          }
        : {}),
    };

    const wasAlreadyDispensed = target.status === 'dispensed';
    const updated = saveEquipmentRequisition(updatedItem);
    setEquipmentRequisitions(updated);

    let stockSummaryText = '';
    let latestStockItemsAfterDeduct: StockItemRecord[] | null = null;
    let latestStockMovementsAfterDeduct: StockMovementRecord[] | null = null;
    if (status === 'dispensed' && !wasAlreadyDispensed && currentUser) {
      const deductRes = deductStockFromRequisition(
        updatedItem,
        currentUser.name,
        currentUser.role
      );
      if (deductRes.deductedCount > 0) {
        setStockItems(deductRes.items);
        setStockMovements(deductRes.movements);
        latestStockItemsAfterDeduct = deductRes.items;
        latestStockMovementsAfterDeduct = deductRes.movements;
        stockSummaryText = ` · ตัดสต๊อกอัตโนมัติ ${deductRes.deductedCount} รายการ`;
      }
      if (deductRes.skippedItems.length > 0) {
        stockSummaryText += ` (ข้าม ${deductRes.skippedItems.length} รายการที่สต๊อกไม่พอ)`;
      }
    }

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncRequisitionsToSheet(spreadsheetId, updated, token || '');
        if (latestStockItemsAfterDeduct && latestStockMovementsAfterDeduct) {
          await Promise.allSettled([
            syncStockItemsToSheet(spreadsheetId, latestStockItemsAfterDeduct, token || ''),
            syncStockMovementsToSheet(spreadsheetId, latestStockMovementsAfterDeduct, token || ''),
          ]);
        }
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Update requisition status sync warning:', err?.message || err);
      }
    }

    const statusText =
      status === 'approved' ? 'อนุมัติแล้ว' : status === 'dispensed' ? 'จ่ายอุปกรณ์แล้ว' : 'รออนุมัติ';
    logSystemActivityAndSyncSheets(
      'อัปเดตสถานะใบเบิกอุปกรณ์',
      'เบิกอุปกรณ์และเวชภัณฑ์',
      `${target.requisitionNo} (${target.teamLabel})`,
      `เปลี่ยนสถานะเป็น: ${statusText}${stockSummaryText}`
    );

    setToastNotification({
      type: 'success',
      title: 'อัปเดตสถานะใบเบิกแล้ว',
      message: `ใบเบิก ${target.requisitionNo} เปลี่ยนสถานะเป็น "${statusText}"${stockSummaryText}`,
    });
  };

  // ============================================
  // EMS Stock Inventory Handlers
  // ============================================
  const handleSaveStockItem = async (item: StockItemRecord, isNew: boolean) => {
    if (currentUser?.role !== 'admin') return;
    const updated = saveStockItem(item);
    setStockItems(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncStockItemsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Stock item sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      isNew ? 'เพิ่มรายการสต๊อกใหม่' : 'แก้ไขรายการสต๊อก',
      'สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ',
      `${item.code || ''} ${item.name}`.trim(),
      `คงเหลือ ${item.currentQty} ${item.unit} (ขั้นต่ำ ${item.minQty})`
    );

    setToastNotification({
      type: 'success',
      title: isNew ? 'เพิ่มรายการสต๊อกแล้ว' : 'บันทึกการแก้ไขแล้ว',
      message: `${item.name} (${item.currentQty} ${item.unit})`,
    });
  };

  const handleDeleteStockItem = async (id: string) => {
    if (currentUser?.role !== 'admin') return;
    const target = stockItems.find((i) => i.id === id);
    const updated = deleteStockItem(id);
    setStockItems(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncStockItemsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete stock item sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบรายการสต๊อก',
      'สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ',
      target ? `${target.code || ''} ${target.name}`.trim() : id,
      'ลบรายการออกจากคลังสต๊อก'
    );

    setToastNotification({
      type: 'info',
      title: 'ลบรายการสต๊อกแล้ว',
      message: target ? `ลบ "${target.name}" เรียบร้อยแล้ว` : 'ลบรายการสต๊อกเรียบร้อยแล้ว',
    });
  };

  const handleRecordStockMovement = (params: {
    itemId: string;
    type: StockMovementType;
    amount: number;
    refNo?: string;
    recipientOrSource?: string;
    note?: string;
    lotNumber?: string;
    expiryDate?: string;
  }): { ok: boolean; error?: string } => {
    if (!currentUser || currentUser.role === 'executive') {
      return { ok: false, error: 'บัญชีนี้ไม่มีสิทธิ์บันทึกรายการสต๊อก' };
    }
    if ((params.type === 'in' || params.type === 'adjust') && currentUser.role !== 'admin') {
      return { ok: false, error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่รับเข้าหรือปรับยอดได้' };
    }

    const res = applyStockMovement({
      ...params,
      operatorName: currentUser.name,
      operatorRole: currentUser.role,
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    setStockItems(res.items);
    setStockMovements(res.movements);

    void (async () => {
      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      if ((token || bridgeActive) && spreadsheetId) {
        try {
          const tasks: Promise<unknown>[] = [
            syncStockItemsToSheet(spreadsheetId, res.items, token || ''),
          ];
          if (res.movement) {
            tasks.push(appendStockMovementToSheet(spreadsheetId, res.movement, token || ''));
          }
          await Promise.allSettled(tasks);
          void saveCurrentDatabaseSnapshotToDrive(token || '');
        } catch (err: any) {
          console.warn('Stock movement sync warning:', err?.message || err);
        }
      }
    })();

    const actionTitle =
      params.type === 'in'
        ? 'รับเข้าสต๊อกสำเร็จ'
        : params.type === 'out'
        ? 'เบิกจ่าย/ตัดสต๊อกสำเร็จ'
        : 'ปรับยอดสต๊อกสำเร็จ';

    if (res.updatedItem && res.movement) {
      logSystemActivityAndSyncSheets(
        actionTitle,
        'สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ',
        res.updatedItem.name,
        `${res.movement.qtyBefore} → ${res.movement.qtyAfter} ${res.updatedItem.unit}`
      );
      setToastNotification({
        type: 'success',
        title: actionTitle,
        message: `${res.updatedItem.name}: คงเหลือ ${res.movement.qtyAfter} ${res.updatedItem.unit}`,
      });
    }

    return { ok: true };
  };

  const handleSyncRequisitionsToStock = async () => {
    if (!currentUser || currentUser.role === 'executive') return null;
    const latestReqs = getStoredEquipmentRequisitions();
    const res = syncAllRequisitionsToStock(latestReqs, currentUser.name, currentUser.role, {
      dryRun: false,
    });

    if (res.deductedLinesCount > 0) {
      setStockItems(res.items);
      setStockMovements(res.movements);

      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      if ((token || bridgeActive) && spreadsheetId) {
        try {
          await Promise.allSettled([
            syncStockItemsToSheet(spreadsheetId, res.items, token || ''),
            syncStockMovementsToSheet(spreadsheetId, res.movements, token || ''),
          ]);
          void saveCurrentDatabaseSnapshotToDrive(token || '');
        } catch (err: any) {
          console.warn('Batch requisition stock sync warning:', err?.message || err);
        }
      }

      logSystemActivityAndSyncSheets(
        'ตรวจสอบและตัดสต๊อกใบเบิกย้อนหลัง',
        'สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ',
        `ตัดสต๊อก ${res.processedRequisitionsCount} ใบเบิก (${res.deductedLinesCount} รายการ)`,
        res.negativeResultCount > 0
          ? `มียอดคงเหลือติดลบ ${res.negativeResultCount} รายการ (อนุญาตให้บันทึกตามจริง)`
          : 'บันทึกครบถ้วนและซิงค์ Cloud แล้ว'
      );

      setToastNotification({
        type: 'success',
        title: 'บันทึกตัดสต๊อกใบเบิกสำเร็จ',
        message: `ตัดสต๊อก ${res.processedRequisitionsCount} ใบเบิก (${res.deductedLinesCount} รายการ)${
          res.negativeResultCount > 0 ? ` · ติดลบ ${res.negativeResultCount} รายการ` : ''
        }`,
      });
    } else {
      setToastNotification({
        type: 'info',
        title: 'ข้อมูลสต๊อกเป็นปัจจุบันแล้ว',
        message: 'ไม่พบใบเบิกที่ตกค้างในการตัดสต๊อก',
      });
    }

    return res;
  };

  const handleDeleteEquipmentRequisition = async (id: string) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) return;
    const target = equipmentRequisitions.find((r) => r.id === id);
    const updated = deleteEquipmentRequisition(id);
    setEquipmentRequisitions(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncRequisitionsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete requisition sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบประวัติใบเบิกอุปกรณ์',
      'เบิกอุปกรณ์และเวชภัณฑ์',
      target ? `${target.requisitionNo} (${target.teamLabel})` : id,
      'ลบใบเบิกอุปกรณ์ออกจากระบบ'
    );

    setToastNotification({
      type: 'info',
      title: 'ลบใบเบิกอุปกรณ์แล้ว',
      message: 'ลบรายการใบเบิกอุปกรณ์ออกจากระบบเรียบร้อยแล้ว',
    });
  };

  // Shift Swap handlers (แบบเปลี่ยนเวรปฏิบัติงาน)
  const [isSubmittingShiftSwap, setIsSubmittingShiftSwap] = useState(false);

  const handleSaveShiftSwap = async (record: ShiftSwapRecord) => {
    setIsSubmittingShiftSwap(true);
    try {
      let recordToSave = { ...record };
      const preSaved = saveShiftSwap(recordToSave);
      setShiftSwaps(preSaved);

      const isAdmin = currentUser?.role === 'admin';
      const syncErrors: string[] = [];
      let apiActivationUrl: string | undefined;

      const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
      const activeToken = token || '';
      const canWriteCloud = Boolean((activeToken || bridgeActive) && spreadsheetId);

      if (canWriteCloud && spreadsheetId) {
        try {
          recordToSave.googleSheetsSyncStatus = 'synced';
          const updated = saveShiftSwap(recordToSave);
          setShiftSwaps(updated);
          await syncShiftSwapsToSheet(spreadsheetId, updated, activeToken);
          void saveCurrentDatabaseSnapshotToDrive(activeToken);
        } catch (sheetErr: any) {
          recordToSave.googleSheetsSyncStatus = 'pending';
          const fallbackList = saveShiftSwap(recordToSave);
          setShiftSwaps(fallbackList);
          const formatted = formatGoogleApiError(
            sheetErr?.message || 'บันทึกลงตารางไม่สำเร็จ',
            'Google Sheets API'
          );
          apiActivationUrl = formatted.activationUrl;
          syncErrors.push(`Google Sheets: ${formatted.message}`);
        }
      }

      logSystemActivityAndSyncSheets(
        'บันทึกแบบเปลี่ยนเวรปฏิบัติงาน',
        'แบบเปลี่ยนเวรปฏิบัติงาน',
        `${record.swapNo} · ${record.requesterName} → ${record.substituteName}`,
        `เปลี่ยนเวรวันที่ ${record.originalDay} ${record.originalMonth} ${record.originalYear} เป็น ${record.swapDay} ${record.swapMonth} ${record.swapYear}`
      );

      if (!isAdmin) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกแบบเปลี่ยนเวรสำเร็จ!',
          message: `บันทึกแบบเปลี่ยนเวร ${record.swapNo} (${record.requesterName} → ${record.substituteName}) เรียบร้อยแล้ว`,
        });
      } else if (syncErrors.length > 0) {
        setToastNotification({
          type: 'error',
          title: 'บันทึกในเครื่องแล้ว แต่ซิงค์ Cloud ขัดข้อง',
          message: `บันทึกแบบเปลี่ยนเวร ${record.swapNo} แล้ว แต่ ${syncErrors.join(' | ')}`,
          linkUrl: apiActivationUrl || googleSheetsConfig.spreadsheetUrl,
          linkText: apiActivationUrl ? 'เปิดหน้าเปิดใช้งาน API ใน Google Cloud' : 'ตรวจสอบการเชื่อมต่อ Google',
        });
      } else if (canWriteCloud) {
        setToastNotification({
          type: 'success',
          title: 'บันทึกแบบเปลี่ยนเวรและซิงค์ครบถ้วน!',
          message: `บันทึกแบบเปลี่ยนเวร ${record.swapNo} ลง Google Sheets & Google Drive เรียบร้อยแล้ว`,
          linkUrl: googleSheetsConfig.spreadsheetUrl,
          linkText: 'เปิดดูใน Google Sheets',
        });
      } else {
        setToastNotification({
          type: 'success',
          title: 'บันทึกแบบเปลี่ยนเวรสำเร็จ!',
          message: `บันทึกแบบเปลี่ยนเวร ${record.swapNo} เรียบร้อยแล้ว`,
        });
      }
    } catch (err: any) {
      setToastNotification({
        type: 'error',
        title: 'เกิดข้อผิดพลาดในการบันทึกแบบเปลี่ยนเวร',
        message: err?.message || 'ไม่สามารถบันทึกแบบเปลี่ยนเวรได้',
      });
    } finally {
      setIsSubmittingShiftSwap(false);
    }
  };

  const handleUpdateShiftSwapStatus = async (id: string, status: ShiftSwapStatus) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) return;
    const target = shiftSwaps.find((r) => r.id === id);
    if (!target) return;

    const nowText = new Date().toLocaleString('th-TH');
    const updatedItem: ShiftSwapRecord = {
      ...target,
      status,
      approvedBy: currentUser.name,
      approvedAt: nowText,
    };

    const updated = saveShiftSwap(updatedItem);
    setShiftSwaps(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncShiftSwapsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Update shift swap status sync warning:', err?.message || err);
      }
    }

    const statusText =
      status === 'approved' ? 'อนุญาต' : status === 'rejected' ? 'ไม่อนุญาต' : 'รอพิจารณา';
    logSystemActivityAndSyncSheets(
      'อัปเดตสถานะแบบเปลี่ยนเวร',
      'แบบเปลี่ยนเวรปฏิบัติงาน',
      `${target.swapNo} (${target.requesterName} → ${target.substituteName})`,
      `เปลี่ยนสถานะเป็น: ${statusText}`
    );

    setToastNotification({
      type: 'success',
      title: 'อัปเดตสถานะแบบเปลี่ยนเวรแล้ว',
      message: `แบบเปลี่ยนเวร ${target.swapNo} เปลี่ยนสถานะเป็น "${statusText}" เรียบร้อยแล้ว`,
    });
  };

  const handleDeleteShiftSwap = async (id: string) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) return;
    const target = shiftSwaps.find((r) => r.id === id);
    const updated = deleteShiftSwap(id);
    setShiftSwaps(updated);

    const { token, spreadsheetId, bridgeActive } = await ensureTokenAndSheet(false);
    if ((token || bridgeActive) && spreadsheetId) {
      try {
        await syncShiftSwapsToSheet(spreadsheetId, updated, token || '');
        void saveCurrentDatabaseSnapshotToDrive(token || '');
      } catch (err: any) {
        console.warn('Delete shift swap sync warning:', err?.message || err);
      }
    }

    logSystemActivityAndSyncSheets(
      'ลบประวัติแบบเปลี่ยนเวร',
      'แบบเปลี่ยนเวรปฏิบัติงาน',
      target ? `${target.swapNo} (${target.requesterName} → ${target.substituteName})` : id,
      'ลบแบบเปลี่ยนเวรปฏิบัติงานออกจากระบบ'
    );

    setToastNotification({
      type: 'info',
      title: 'ลบแบบเปลี่ยนเวรแล้ว',
      message: 'ลบรายการแบบเปลี่ยนเวรปฏิบัติงานออกจากระบบเรียบร้อยแล้ว',
    });
  };

  // Export CSV
  const handleExportCsv = () => {
    if (!inspections.length) {
      setToastNotification({
        type: 'info',
        title: 'ไม่มีข้อมูล',
        message: 'ยังไม่มีข้อมูลการตรวจสภาพรถสำหรับส่งออก CSV',
      });
      return;
    }

    const headers = [
      'วัน-เวลาที่ตรวจ',
      'รอบเวร',
      'รหัสรถ',
      'เลขทะเบียน',
      'ผู้ตรวจเช็ค',
      'สถานะรวม',
      'เลขไมล์ (กม.)',
      'ไฟตัวรถ',
      'ไฟฉุกเฉิน',
      'กระจก',
      'ของเหลว',
      'แบตเตอรี่',
      'เสียง',
      'ยาง',
      'ปัญหาที่พบ/หมายเหตุ',
      'เอกสารแนบ',
      'รูป 4 ด้าน',
      'รหัสบันทึก',
    ];

    const rows = inspections.map((rec) =>
      formatRecordForSheet(rec).map((val) => `"${String(val).replace(/"/g, '""')}"`)
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `BLS_Vehicle_Inspections_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isLoggedIn || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col font-sans">
        <div className="flex-1 flex flex-col justify-center">
          <LoginView
            onLogin={handleLogin}
            staffList={staffList}
            onSetStaffPin={handleSetStaffPin}
            onGoogleLogin={handleGoogleLogin}
            isGoogleLoading={isGoogleLoading}
            googleUser={googleUser}
          />
        </div>
        <Footer />
        {toastNotification && (
          <div className="fixed bottom-5 right-5 z-70 max-w-md animate-in fade-in slide-in-from-bottom-3">
            <div
              className={`rounded-2xl border p-4 shadow-xl backdrop-blur-md ${
                toastNotification.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-100'
                  : toastNotification.type === 'error'
                  ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/90 dark:text-red-100'
                  : 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950/90 dark:text-sky-100'
              }`}
            >
              <div className="flex items-start gap-3">
                {toastNotification.type === 'success' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <h5 className="text-xs font-bold">{toastNotification.title}</h5>
                  <p className="mt-0.5 text-xs opacity-90 leading-relaxed">{toastNotification.message}</p>
                  {toastNotification.message.includes('Authorized domains') &&
                    typeof window !== 'undefined' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(window.location.hostname);
                        }}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-900/40 dark:text-red-200"
                      >
                        <Copy className="h-3 w-3" />
                        <span>คัดลอกโดเมน ({window.location.hostname})</span>
                      </button>
                    )}
                  {toastNotification.retryPopupIntent && (
                    <button
                      type="button"
                      disabled={isGoogleLoading}
                      onClick={() => handleRetryPopupLogin(toastNotification.retryPopupIntent)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-sky-500 disabled:opacity-50"
                    >
                      <span>{isGoogleLoading ? 'กำลังเปิดหน้าต่าง...' : 'ลองเข้าสู่ระบบด้วย Popup แทน'}</span>
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setToastNotification(null)}
                  className="text-xs opacity-60 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col font-sans">
      {/* Navbar with responsive desktop links, mobile bottom tab bar, and slide-over drawer */}
      <Navbar
        currentUser={currentUser}
        currentView={currentView}
        onViewChange={setCurrentView}
        onOpenGoogleSheets={() => {
          if (currentUser?.role === 'admin') {
            setGoogleSheetsModalOpen(true);
          }
        }}
        onSwitchRole={handleSwitchRole}
        onLogout={handleLogout}
        sheetsConnected={Boolean(googleSheetsConfig.spreadsheetId || hasNoLoginBridge())}
        spreadsheetUrl={googleSheetsConfig.spreadsheetUrl}
        activeDamageCount={damageRecords.filter((d) => !d.resolved).length}
        onTriggerSyncBack={currentUser.role === 'admin' ? handleTriggerSyncBack : undefined}
        isSyncing={isSyncingGSheets}
      />

      {/* Main Body with responsive spacing */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 sm:px-6 py-5 sm:py-6 pb-10 lg:pb-12">
        {currentView === 'form' && currentUser.role !== 'executive' && (
          <InspectionForm
            currentUser={currentUser}
            vehicles={vehicles}
            staffList={staffList}
            onSubmitInspection={handleSubmitInspection}
            onCancel={() => setCurrentView('dashboard')}
            isSubmitting={isSubmittingInspection}
          />
        )}

        {currentView === 'equipment' && (
          <EquipmentChecklistView
            currentUser={currentUser}
            vehicles={vehicles}
            records={equipmentInspections}
            onSaveRecord={handleSaveEquipmentInspection}
            onDeleteRecord={handleDeleteEquipmentInspection}
            isSubmitting={isSubmittingEquipment}
            onRefreshCloud={handleTriggerSyncBack}
            isSyncing={isSyncingGSheets}
            printedRecords={printedRecords}
            onMarkPrinted={(ids, label) =>
              handleMarkPrinted(ids, 'ตรวจความพร้อมอุปกรณ์ BLS', label)
            }
          />
        )}

        {currentView === 'requisition' && (
          <EquipmentRequisitionView
            currentUser={currentUser}
            vehicles={vehicles}
            records={equipmentRequisitions}
            stockItems={stockItems}
            onSaveRecord={handleSaveEquipmentRequisition}
            onUpdateStatus={handleUpdateRequisitionStatus}
            onDeleteRecord={handleDeleteEquipmentRequisition}
            isSubmitting={isSubmittingRequisition}
            printedRecords={printedRecords}
            onMarkPrinted={(ids, label) =>
              handleMarkPrinted(ids, 'เบิกอุปกรณ์และเวชภัณฑ์', label)
            }
          />
        )}

        {currentView === 'stock' && (
          <StockInventoryView
            currentUser={currentUser}
            stockItems={stockItems}
            stockMovements={stockMovements}
            onSaveItem={handleSaveStockItem}
            onDeleteItem={handleDeleteStockItem}
            onRecordMovement={handleRecordStockMovement}
            onRefreshCloud={handleTriggerSyncBack}
            isSyncing={isSyncingGSheets}
            onGoToRequisition={() => setCurrentView('requisition')}
            equipmentRequisitions={equipmentRequisitions}
            onSyncRequisitionsToStock={handleSyncRequisitionsToStock}
          />
        )}

        {currentView === 'shift_swap' && (
          <ShiftSwapView
            currentUser={currentUser}
            staffList={staffList}
            records={shiftSwaps}
            onSaveRecord={handleSaveShiftSwap}
            onUpdateStatus={handleUpdateShiftSwapStatus}
            onDeleteRecord={handleDeleteShiftSwap}
            isSubmitting={isSubmittingShiftSwap}
            printedRecords={printedRecords}
            onMarkPrinted={(ids, label) =>
              handleMarkPrinted(ids, 'แบบเปลี่ยนเวรปฏิบัติงาน', label)
            }
          />
        )}

        {(currentView === 'dashboard' ||
          (currentView === 'form' && currentUser.role === 'executive')) && (
          <AdminDashboard
            currentUser={currentUser}
            vehicles={vehicles}
            inspections={inspections}
            staffList={staffList}
            onOpenNewInspection={() => setCurrentView('form')}
            onViewRecordDetail={(rec) => setSelectedRecordDetail(rec)}
            onOpenVehicleModal={(veh) => {
              setVehicleToEdit(veh || null);
              setVehicleModalOpen(true);
            }}
            onDeleteVehicle={handleDeleteVehicle}
            onUpdateVehicleStatus={handleUpdateVehicleStatus}
            onOpenStaffModal={(staff) => {
              setStaffToEdit(staff || null);
              setStaffModalOpen(true);
            }}
            onDeleteStaff={handleDeleteStaff}
            onUpdateStaffStatus={handleUpdateStaffStatus}
            onResetStaffPin={handleResetStaffPin}
            onDeleteInspection={handleDeleteInspection}
            onClearAllInspections={handleClearAllInspections}
            onResetDemoData={handleResetDemoData}
            onOpenGoogleSheetsModal={() => {
              if (currentUser.role === 'admin') {
                setGoogleSheetsModalOpen(true);
              }
            }}
            spreadsheetUrl={
              currentUser.role === 'admin' || currentUser.role === 'executive'
                ? googleSheetsConfig.spreadsheetUrl
                : undefined
            }
            onExportCsv={handleExportCsv}
            onPrintInspection={(rec) => setRecordToPrint(rec)}
            onClearAllSystemData={handleClearAllSystemData}
            equipmentInspections={equipmentInspections}
            equipmentRequisitions={equipmentRequisitions}
            shiftSwaps={shiftSwaps}
            stockItems={stockItems}
            stockMovements={stockMovements}
            damageRecords={damageRecords}
            fuelLogs={fuelLogs}
            printedRecords={printedRecords}
            onNavigateView={setCurrentView}
          />
        )}

        {currentView === 'damage' && (
          <VehicleDamageView
            currentUser={currentUser}
            vehicles={vehicles}
            damageRecords={damageRecords}
            onSaveDamage={handleSaveDamage}
            onDeleteDamage={handleDeleteDamage}
            onUpdateDamageStatus={handleUpdateDamageStatus}
            printedRecords={printedRecords}
            onMarkPrinted={(ids, label) =>
              handleMarkPrinted(ids, 'รอยรอบตัวรถ BLS', label)
            }
          />
        )}

        {currentView === 'fuel' && (
          <FuelLogView
            currentUser={currentUser}
            vehicles={vehicles}
            fuelLogs={fuelLogs}
            onSaveFuelLog={handleSaveFuelLog}
            onDeleteFuelLog={handleDeleteFuelLog}
          />
        )}
      </main>

      <Footer extraBottomPadding />

      {/* Modals */}
      {recordToPrint && (
        <PrintReportView
          record={recordToPrint}
          staffList={staffList}
          printMeta={printedRecords[recordToPrint.id]}
          onMarkPrinted={(id) =>
            handleMarkPrinted(
              [id],
              'ตรวจสภาพรถกู้ชีพ BLS',
              `${recordToPrint.vehicleCode} (${recordToPrint.plateNumber}) · ${recordToPrint.uploadTimestamp}`
            )
          }
          onClose={() => setRecordToPrint(null)}
        />
      )}

      <InspectionDetailModal
        record={selectedRecordDetail}
        printMeta={selectedRecordDetail ? printedRecords[selectedRecordDetail.id] : undefined}
        onMarkPrinted={(id) =>
          handleMarkPrinted(
            [id],
            'ตรวจสภาพรถกู้ชีพ BLS',
            selectedRecordDetail
              ? `${selectedRecordDetail.vehicleCode} (${selectedRecordDetail.plateNumber}) · ${selectedRecordDetail.uploadTimestamp}`
              : id
          )
        }
        onClose={() => setSelectedRecordDetail(null)}
        onSyncGSheets={currentUser?.role === 'admin' ? handleSyncSingleRecord : undefined}
        isSyncing={isSyncingGSheets}
        isAdmin={currentUser?.role === 'admin'}
        onDeleteRecord={handleDeleteInspection}
      />

      <VehicleModal
        isOpen={vehicleModalOpen}
        onClose={() => {
          setVehicleModalOpen(false);
          setVehicleToEdit(null);
        }}
        onSave={handleSaveVehicle}
        vehicleToEdit={vehicleToEdit}
      />

      <StaffModal
        isOpen={staffModalOpen}
        onClose={() => {
          setStaffModalOpen(false);
          setStaffToEdit(null);
        }}
        onSave={handleSaveStaff}
        staffToEdit={staffToEdit}
      />

      {currentUser.role === 'admin' && (
        <GoogleSheetsModal
          isOpen={googleSheetsModalOpen}
          onClose={() => setGoogleSheetsModalOpen(false)}
          config={googleSheetsConfig}
          onSaveConfig={(cfg) => {
            setGoogleSheetsConfig(cfg);
            saveGoogleSheetsConfig(cfg);
          }}
          inspections={inspections}
          onUpdateInspection={(updated) => {
            updateInspectionRecord(updated);
            setInspections(getStoredInspections());
          }}
          googleUser={googleUser}
          onGoogleLoginSuccess={(u) => setGoogleUser(u)}
          vehicles={vehicles}
          staffList={staffList}
          currentUser={currentUser}
          damageRecords={damageRecords}
          fuelLogs={fuelLogs}
          equipmentInspections={equipmentInspections}
          equipmentRequisitions={equipmentRequisitions}
          shiftSwaps={shiftSwaps}
          stockItems={stockItems}
          stockMovements={stockMovements}
          onSyncBackData={handleSyncBackData}
        />
      )}

      <AdminAuthModal
        isOpen={adminAuthModalOpen}
        onClose={() => setAdminAuthModalOpen(false)}
        onSuccess={() => {
          setIsAdminVerified(true);
          setAdminAuthModalOpen(false);
          const updated: UserProfile = {
            ...(currentUser || DEMO_USERS.admin),
            role: 'admin',
          };
          setCurrentUserState(updated);
          setCurrentUser(updated);
          setCurrentView('dashboard');
          setToastNotification({
            type: 'success',
            title: 'เข้าสู่ระบบผู้ดูแลเรียบร้อย',
            message: 'ยืนยันความปลอดภัยสำเร็จ ยินดีต้อนรับสู่แดชบอร์ดผู้ดูแลระบบ',
          });
        }}
        onGoogleLogin={handleGoogleLogin}
        isGoogleLoading={isGoogleLoading}
        googleUser={googleUser}
        targetUserName={currentUser?.name}
        mode="switch_role"
      />

      {/* Toast Notification */}
      {toastNotification && (
        <div className="fixed bottom-5 right-5 z-70 max-w-md animate-in fade-in slide-in-from-bottom-3">
          <div
            className={`rounded-2xl border p-4 shadow-xl backdrop-blur-md ${
              toastNotification.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-100'
                : toastNotification.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/90 dark:text-red-100'
                : 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950/90 dark:text-sky-100'
            }`}
          >
            <div className="flex items-start gap-3">
              {toastNotification.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <h5 className="text-xs font-bold">{toastNotification.title}</h5>
                <p className="mt-0.5 text-xs opacity-90 leading-relaxed">{toastNotification.message}</p>
                {toastNotification.message.includes('Authorized domains') &&
                  typeof window !== 'undefined' && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(window.location.hostname);
                      }}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-900/40 dark:text-red-200"
                    >
                      <Copy className="h-3 w-3" />
                      <span>คัดลอกโดเมน ({window.location.hostname})</span>
                    </button>
                  )}
                {toastNotification.retryPopupIntent && (
                  <button
                    type="button"
                    disabled={isGoogleLoading}
                    onClick={() => handleRetryPopupLogin(toastNotification.retryPopupIntent)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-sky-500 disabled:opacity-50"
                  >
                    <span>{isGoogleLoading ? 'กำลังเปิดหน้าต่าง...' : 'ลองเข้าสู่ระบบด้วย Popup แทน'}</span>
                  </button>
                )}
                {toastNotification.linkUrl && (
                  <a
                    href={toastNotification.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-bold text-xs underline"
                  >
                    <span>{toastNotification.linkText || 'เปิดดูลิงก์'}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <button
                onClick={() => setToastNotification(null)}
                className="text-xs opacity-60 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [standalonePrintSwap] = useState<ShiftSwapRecord | null>(() =>
    decodeShiftSwapFromCurrentUrl(getStoredShiftSwaps())
  );

  if (standalonePrintSwap) {
    return <ShiftSwapPrintStandalonePage record={standalonePrintSwap} />;
  }

  return <MainApp />;
}

