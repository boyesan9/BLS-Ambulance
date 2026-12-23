import {
  AmbulanceVehicle,
  InspectionRecord,
  SystemAuditLogEntry,
  UserProfile,
  VehicleDamageItem,
  DamageSeverity,
  FuelLogRecord,
  EquipmentInspectionRecord,
  EquipmentCheckItem,
  EquipmentConditionStatus,
  EquipmentRequisitionRecord,
  ShiftSwapRecord,
  StockItemRecord,
  StockMovementRecord,
  StockMovementType,
  PrintRecordMeta,
} from '../types';
import { createFreshChecklist } from '../data/defaultChecklist';
import {
  ORGANIZATION_NAME,
  EQUIPMENT_TEMPLATE_ITEMS,
  createFreshEquipmentChecklist,
  getDefaultThaiDateParts,
} from '../data/equipmentChecklist';
import {
  generateSvgDamagePlaceholder,
  toDisplayableDriveImageUrl,
  normalizePlateNumber,
  parseFuelDateTimestamp,
  recalculateFuelLogs,
} from './storage';
import {
  callAppsScriptBridge,
  getActiveAppsScriptUrl,
  readSheetValuesWithoutLogin,
} from './googleBridge';

export interface SheetCreationResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
}

export const INSPECTION_SHEET_TITLE = 'บันทึกการตรวจรถกู้ชีพ_BLS';
export const FOUR_SIDE_PHOTOS_SHEET_TITLE = 'ถ่ายสภาพรถ4ด้าน_BLS';
export const VEHICLES_SHEET_TITLE = 'รายการรถกู้ชีพ_BLS';
export const STAFF_SHEET_TITLE = 'รายชื่อเจ้าหน้าที่_BLS';
export const AUDIT_LOG_SHEET_TITLE = 'บันทึกกิจกรรมระบบ_AuditLog';
export const DAMAGE_SHEET_TITLE = 'รอยรอบตัวรถ_BLS';
export const FUEL_SHEET_TITLE = 'ประวัติการเติมน้ำมัน_BLS';
export const EQUIPMENT_SHEET_TITLE = 'ตรวจความพร้อมอุปกรณ์_BLS';
export const EQUIPMENT_HISTORY_SHEET_TITLE = 'ประวัติจำนวนอุปกรณ์_BLS';
export const REQUISITION_SHEET_TITLE = 'เบิกอุปกรณ์_BLS';
export const SHIFT_SWAP_SHEET_TITLE = 'แบบเปลี่ยนเวร_BLS';
export const PRINT_HISTORY_SHEET_TITLE = 'ประวัติการพิมพ์รายงาน_BLS';
export const STOCK_ITEMS_SHEET_TITLE = 'สต๊อกอุปกรณ์และเวชภัณฑ์_BLS';
export const STOCK_MOVEMENTS_SHEET_TITLE = 'ประวัติรับจ่ายสต๊อก_BLS';

export const INSPECTION_HEADERS = [
  'วัน-เวลาที่ตรวจ',
  'รอบเวร',
  'รหัสรถ',
  'เลขทะเบียน',
  'ผู้ตรวจเช็ค',
  'สถานะรวม',
  'เลขไมล์ (กม.)',
  'ไฟตัวรถ (8 รายการ)',
  'ไฟฉุกเฉิน (7 รายการ)',
  'กระจกมองหลัง/ข้าง',
  'ระบบของเหลว (3 รายการ)',
  'สภาพแบตเตอรี่',
  'สัญญาณเสียง',
  'สภาพยางรถ',
  'ปัญหาที่พบ / หมายเหตุ',
  'เอกสารแนบ',
  'รูป 4 ด้าน',
  'รหัสบันทึก (ID)',
  'รูปด้านหน้า (Front)',
  'รูปด้านหลัง (Rear)',
  'รูปด้านซ้าย (Left)',
  'รูปด้านขวา (Right)',
];

export const FOUR_SIDE_PHOTO_HEADERS = [
  'วันที่ตรวจ',
  'วัน-เวลาที่ตรวจ',
  'รอบเวร',
  'รหัสรถ',
  'เลขทะเบียน',
  'ผู้ตรวจเช็ค',
  'ลิงก์รูปด้านหน้า (Front)',
  'ลิงก์รูปด้านหลัง (Rear)',
  'ลิงก์รูปด้านซ้าย (Left)',
  'ลิงก์รูปด้านขวา (Right)',
  'ภาพด้านหน้า',
  'ภาพด้านหลัง',
  'ภาพด้านซ้าย',
  'ภาพด้านขวา',
  'โฟลเดอร์ Google Drive',
  'รหัสบันทึก (ID)',
];

export const VEHICLE_HEADERS = [
  'รหัสรถ',
  'เลขทะเบียน',
  'ยี่ห้อ/รุ่น',
  'ปี',
  'สถานะความพร้อม',
  'เลขไมล์ล่าสุด (กม.)',
  'วันที่ตรวจล่าสุด',
  'ผู้ตรวจล่าสุด',
  'หมายเหตุ',
  'รหัสอ้างอิง (ID)',
  'อัปเดตล่าสุด',
  'ลิงก์รูปรถ (Google Drive)',
  'โฟลเดอร์ Drive',
];

export const STAFF_HEADERS = [
  'รหัสพนักงาน',
  'ชื่อ-นามสกุล',
  'ระดับสิทธิ์',
  'ตำแหน่ง',
  'ฝ่าย/สังกัด',
  'เบอร์โทรศัพท์',
  'สถานะเข้าเวร',
  'อีเมล',
  'รหัสอ้างอิง (ID)',
  'อัปเดตล่าสุด',
  'รหัสผ่าน (PIN)',
];

export const AUDIT_LOG_HEADERS = [
  'วัน-เวลาที่เกิดกิจกรรม',
  'ประเภทกิจกรรม',
  'หมวดหมู่ข้อมูล',
  'รายการที่เปลี่ยนแปลง',
  'ผู้ดำเนินการ (ชื่อ/บทบาท)',
  'รายละเอียด',
  'รหัสกิจกรรม (Log ID)',
];

export const DAMAGE_HEADERS = [
  'วัน-เวลาที่ตรวจพบ',
  'รหัสรถ',
  'เลขทะเบียน',
  'ตำแหน่งที่เกิดรอย',
  'ระดับความเสียหาย',
  'รายละเอียดลักษณะรอย',
  'เลขไมล์ขณะพบรอย (กม.)',
  'ผู้ตรวจพบ',
  'สิทธิ์ผู้ตรวจ',
  'ลิงก์รูปถ่าย Google Drive',
  'รูปมุมอื่นๆ (Google Drive)',
  'โฟลเดอร์ Drive',
  'สถานะซ่อมสี/แก้ไข',
  'รหัสรายการ (ID)',
];

export const FUEL_HEADERS = [
  'วันที่-เวลาเติม',
  'รหัสรถ',
  'เลขทะเบียน',
  'เลขไมล์ขณะเติม (กม.)',
  'เลขไมล์ครั้งก่อน (กม.)',
  'ระยะทางที่วิ่งได้ (กม.)',
  'จำนวนลิตร',
  'ยอดเงินรวม (บาท)',
  'ราคาต่อลิตร (บาท/ลิตร)',
  'อัตราสิ้นเปลือง (กม./ลิตร)',
  'ค่าใช้จ่ายต่อกิโลเมตร (บาท/กม.)',
  'ชนิดน้ำมัน',
  'ปั๊มน้ำมัน / สถานี',
  'ผู้เติม / พนักงานขับรถ',
  'ลิงก์สลิป/ใบเสร็จ Google Drive',
  'โฟลเดอร์ Drive',
  'หมายเหตุ',
  'รหัสบันทึก (ID)',
];

export const EQUIPMENT_HEADERS = [
  'วันที่ตรวจ (พ.ศ.)',
  'หน่วยงาน',
  'ชุดปฏิบัติการ',
  'รหัสรถ/ทะเบียน',
  'ผู้ตรวจเช็ค',
  'สถานะความพร้อมรวม',
  'รายการบังคับผ่าน (จาก 31)',
  'รายการไม่ครบ/ชำรุด',
  'รายละเอียดที่ขาด/ชำรุด/หมายเหตุ',
  'บันทึกเวลาในระบบ',
  'รหัสอ้างอิง (ID)',
  'ข้อมูลรายการอุปกรณ์ (JSON)',
];

export const EQUIPMENT_HISTORY_HEADERS = [
  'วันที่ตรวจ (พ.ศ.)',
  'ชุดปฏิบัติการ',
  'รหัสรถ/ทะเบียน',
  'ผู้ตรวจเช็ค',
  'หมวดอุปกรณ์',
  'รหัสรายการ',
  'ชื่อรายการอุปกรณ์',
  'เกณฑ์ขั้นต่ำ',
  'จำนวนที่มีจริง',
  'หน่วย',
  'สถานะ',
  'หมายเหตุรายการ',
  'บันทึกเวลาในระบบ',
  'รหัสอ้างอิงการตรวจ (ID)',
  'รหัสอุปกรณ์ (Item ID)',
];

export const REQUISITION_HEADERS = [
  'เลขที่ใบเบิก',
  'วันที่ขอเบิก (พ.ศ.)',
  'หน่วยงาน',
  'ชุดปฏิบัติการ',
  'รหัสรถ/ทะเบียน',
  'ผู้ขอเบิก',
  'จำนวนรายการ',
  'จำนวนชิ้นรวม',
  'รายการที่ขอเบิกทั้งหมด',
  'สถานะใบเบิก',
  'ผู้อนุมัติ/จ่ายของ',
  'หมายเหตุ',
  'เวลาบันทึกในระบบ',
  'รหัสอ้างอิง (ID)',
];

export const SHIFT_SWAP_HEADERS = [
  'เลขที่เอกสาร',
  'วันที่เขียนแบบฟอร์ม',
  'คำสั่งที่ / ปี',
  'คำสั่งประจำเดือน',
  'ผู้ขอเปลี่ยนเวร',
  'ตำแหน่ง/สำนัก (ผู้ขอ)',
  'วันที่อยู่เวรเดิม',
  'ผู้ยินยอมเปลี่ยนเวรแทน',
  'ตำแหน่ง/สำนัก (ผู้แทน)',
  'วันที่มาอยู่เวรแทน',
  'เหตุผล/หมายเหตุ',
  'สถานะการพิจารณา',
  'ผู้พิจารณา/บันทึกผล',
  'วัน-เวลาที่พิจารณา',
  'เวลาบันทึกในระบบ',
  'รหัสอ้างอิง (ID)',
  'ข้อมูลแบบฟอร์ม (JSON)',
];

export const PRINT_HISTORY_HEADERS = [
  'ประเภทเอกสาร',
  'รายละเอียด / รายการ',
  'วันที่สร้างรายการ',
  'ผู้บันทึก / ผู้ตรวจ',
  'สถานะการพิมพ์',
  'วัน-เวลาที่พิมพ์ล่าสุด',
  'ผู้สั่งพิมพ์ล่าสุด',
  'จำนวนครั้งที่พิมพ์',
  'รหัสอ้างอิง (ID)',
];

export const STOCK_ITEMS_HEADERS = [
  'รหัสสินค้า',
  'หมวดหมู่',
  'ชื่อรายการอุปกรณ์/เวชภัณฑ์',
  'หน่วยนับ',
  'คงเหลือปัจจุบัน',
  'จำนวนขั้นต่ำแจ้งเตือน',
  'สถานะสต๊อก',
  'เลขที่ล็อต (Lot)',
  'วันหมดอายุ',
  'จุดจัดเก็บ',
  'หมายเหตุ',
  'อัปเดตล่าสุด',
  'ผู้อัปเดต',
  'รหัสอ้างอิง (ID)',
  'ข้อมูล JSON',
];

export const STOCK_MOVEMENTS_HEADERS = [
  'วัน-เวลาที่ทำรายการ',
  'ประเภทรายการ',
  'ชื่อรายการอุปกรณ์/เวชภัณฑ์',
  'หมวดหมู่',
  'จำนวนที่เปลี่ยนแปลง',
  'หน่วยนับ',
  'คงเหลือก่อนทำรายการ',
  'คงเหลือหลังทำรายการ',
  'เลขที่อ้างอิง',
  'ผู้รับ / แหล่งที่มา',
  'หมายเหตุ',
  'ผู้ทำรายการ',
  'รหัสสินค้า (Item ID)',
  'รหัสธุรกรรม (ID)',
  'ข้อมูล JSON',
];

const ensuredSpreadsheetsCache = new Set<string>();

/**
 * Ensure all required sheets exist in the spreadsheet and have proper headers.
 * Cached per spreadsheetId for the session to avoid redundant network round-trips on every save.
 */
export async function ensureAllSpreadsheetTabs(
  spreadsheetId: string,
  accessToken: string,
  force = false
): Promise<void> {
  if (!spreadsheetId) return;
  const cacheKey = `${spreadsheetId}::${accessToken ? 'oauth' : 'bridge'}`;
  if (!force && ensuredSpreadsheetsCache.has(cacheKey)) {
    return;
  }

  const neededSheets = [
    { title: INSPECTION_SHEET_TITLE, headers: INSPECTION_HEADERS },
    { title: FOUR_SIDE_PHOTOS_SHEET_TITLE, headers: FOUR_SIDE_PHOTO_HEADERS },
    { title: VEHICLES_SHEET_TITLE, headers: VEHICLE_HEADERS },
    { title: STAFF_SHEET_TITLE, headers: STAFF_HEADERS },
    { title: AUDIT_LOG_SHEET_TITLE, headers: AUDIT_LOG_HEADERS },
    { title: DAMAGE_SHEET_TITLE, headers: DAMAGE_HEADERS },
    { title: FUEL_SHEET_TITLE, headers: FUEL_HEADERS },
    { title: EQUIPMENT_SHEET_TITLE, headers: EQUIPMENT_HEADERS },
    { title: EQUIPMENT_HISTORY_SHEET_TITLE, headers: EQUIPMENT_HISTORY_HEADERS },
    { title: REQUISITION_SHEET_TITLE, headers: REQUISITION_HEADERS },
    { title: SHIFT_SWAP_SHEET_TITLE, headers: SHIFT_SWAP_HEADERS },
    { title: PRINT_HISTORY_SHEET_TITLE, headers: PRINT_HISTORY_HEADERS },
    { title: STOCK_ITEMS_SHEET_TITLE, headers: STOCK_ITEMS_HEADERS },
    { title: STOCK_MOVEMENTS_SHEET_TITLE, headers: STOCK_MOVEMENTS_HEADERS },
  ];

  if (!accessToken) {
    if (getActiveAppsScriptUrl()) {
      await callAppsScriptBridge('ensureTabs', { spreadsheetId, tabs: neededSheets });
      ensuredSpreadsheetsCache.add(cacheKey);
    }
    return;
  }

  const getUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;
  const res = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) return;

  const data = await res.json();
  const existingTitles = new Set(
    (data.sheets || []).map((s: any) => s.properties?.title)
  );
  const requestsToAdd: any[] = [];
  for (const item of neededSheets) {
    if (!existingTitles.has(item.title)) {
      requestsToAdd.push({
        addSheet: {
          properties: {
            title: item.title,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      });
    }
  }

  if (requestsToAdd.length > 0) {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests: requestsToAdd }),
    });
  }

  // Populate headers for any newly added sheets in parallel
  const headerTasks = neededSheets
    .filter((item) => !existingTitles.has(item.title))
    .map((item) => {
      const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        item.title
      )}!A1:Z1?valueInputOption=USER_ENTERED`;
      return fetch(putUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [item.headers] }),
      });
    });

  if (headerTasks.length > 0) {
    await Promise.all(headerTasks);
  }
  ensuredSpreadsheetsCache.add(cacheKey);
}

/**
 * Create a new spreadsheet with all 8 BLS management sheets pre-configured.
 */
export async function createInspectionSpreadsheet(
  accessToken: string,
  title = 'ระบบตรวจสภาพรถกู้ชีพ BLS - บันทึกส่วนกลาง'
): Promise<SheetCreationResult> {
  const neededSheets = [
    { title: INSPECTION_SHEET_TITLE, headers: INSPECTION_HEADERS },
    { title: FOUR_SIDE_PHOTOS_SHEET_TITLE, headers: FOUR_SIDE_PHOTO_HEADERS },
    { title: VEHICLES_SHEET_TITLE, headers: VEHICLE_HEADERS },
    { title: STAFF_SHEET_TITLE, headers: STAFF_HEADERS },
    { title: AUDIT_LOG_SHEET_TITLE, headers: AUDIT_LOG_HEADERS },
    { title: DAMAGE_SHEET_TITLE, headers: DAMAGE_HEADERS },
    { title: FUEL_SHEET_TITLE, headers: FUEL_HEADERS },
    { title: EQUIPMENT_SHEET_TITLE, headers: EQUIPMENT_HEADERS },
    { title: EQUIPMENT_HISTORY_SHEET_TITLE, headers: EQUIPMENT_HISTORY_HEADERS },
    { title: REQUISITION_SHEET_TITLE, headers: REQUISITION_HEADERS },
    { title: SHIFT_SWAP_SHEET_TITLE, headers: SHIFT_SWAP_HEADERS },
    { title: PRINT_HISTORY_SHEET_TITLE, headers: PRINT_HISTORY_HEADERS },
    { title: STOCK_ITEMS_SHEET_TITLE, headers: STOCK_ITEMS_HEADERS },
    { title: STOCK_MOVEMENTS_SHEET_TITLE, headers: STOCK_MOVEMENTS_HEADERS },
  ];

  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: neededSheets.map((item) => ({
        properties: {
          title: item.title,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || 'ไม่สามารถสร้าง Google Spreadsheet ได้');
  }

  const data = await response.json();
  const spreadsheetId = data.spreadsheetId;
  const spreadsheetUrl =
    data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Write header rows to all 6 tabs in parallel
  for (const item of neededSheets) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        item.title
      )}!A1:Z1?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [item.headers] }),
      }
    );
  }

  return { spreadsheetId, spreadsheetUrl };
}

/**
 * Format an inspection record into a single row for Tab 1
 */
export function formatRecordForSheet(record: InspectionRecord): (string | number)[] {
  const getCatSummary = (catId: number) => {
    const items = record.vehicleChecklist.filter((c) => c.categoryId === catId);
    if (!items.length) return '-';
    const fails = items.filter((i) => i.status === 'fail');
    const warns = items.filter((i) => i.status === 'warning');
    if (fails.length > 0) {
      return `❌ ไม่ผ่าน (${fails.map((f) => f.subTitle).join(', ')})`;
    }
    if (warns.length > 0) {
      return `⚠️ เฝ้าระวัง (${warns.map((w) => w.subTitle).join(', ')})`;
    }
    return `✅ ปกติ (${items.length}/${items.length})`;
  };

  const lights = getCatSummary(1);
  const emergency = getCatSummary(2);
  const mirrors = getCatSummary(3);
  const fluids = getCatSummary(4);
  const battery = getCatSummary(5);
  const sound = getCatSummary(6);
  const tires = getCatSummary(7);

  const statusLabel =
    record.overallStatus === 'normal'
      ? 'ปกติ (พร้อมปฏิบัติการ)'
      : record.overallStatus === 'issue_found'
      ? 'พบข้อบกพร่อง (เฝ้าระวัง)'
      : 'งดใช้งาน (ส่งซ่อมบำรุง)';

  const issuesList = record.vehicleChecklist
    .filter((i) => i.status !== 'pass' || (i.issueNotes && i.issueNotes.trim() !== ''))
    .map((i) => `[${i.subTitle}: ${i.status.toUpperCase()}] ${i.issueNotes || 'ไม่ได้ระบุหมายเหตุ'}`)
    .join(' | ');

  const fullNotes = [issuesList, record.summaryNotes].filter(Boolean).join(' --- ');

  let docInfo = record.documentAttachment
    ? `แนบเอกสาร: ${record.documentAttachment.name} (${record.documentAttachment.type.toUpperCase()})`
    : 'ไม่มีเอกสารแนบ';
  if (record.driveLinks?.documentUrl) {
    docInfo += ` | ลิงก์ Drive: ${record.driveLinks.documentUrl}`;
  }

  const frontResolved = record.photos.front || record.driveLinks?.frontPhotoUrl;
  const rearResolved = record.photos.rear || record.driveLinks?.rearPhotoUrl;
  const leftResolved = record.photos.left || record.driveLinks?.leftPhotoUrl;
  const rightResolved = record.photos.right || record.driveLinks?.rightPhotoUrl;

  const photosCount = [frontResolved, rearResolved, leftResolved, rightResolved].filter(Boolean).length;

  let photosSummary = photosCount ? `ถ่ายครบ 4 ด้าน (${photosCount}/4)` : 'ไม่ครบ';
  if (record.driveLinks?.folderUrl) {
    photosSummary += ` | ลิงก์ Drive: ${record.driveLinks.folderUrl}`;
  }
  const frontLink =
    record.driveLinks?.frontPhotoUrl ||
    (record.photos.front && record.photos.front.startsWith('http') ? record.photos.front : '');
  const rearLink =
    record.driveLinks?.rearPhotoUrl ||
    (record.photos.rear && record.photos.rear.startsWith('http') ? record.photos.rear : '');
  const leftLink =
    record.driveLinks?.leftPhotoUrl ||
    (record.photos.left && record.photos.left.startsWith('http') ? record.photos.left : '');
  const rightLink =
    record.driveLinks?.rightPhotoUrl ||
    (record.photos.right && record.photos.right.startsWith('http') ? record.photos.right : '');

  if (frontLink) photosSummary += ` | หน้า: ${frontLink}`;
  if (rearLink) photosSummary += ` | หลัง: ${rearLink}`;
  if (leftLink) photosSummary += ` | ซ้าย: ${leftLink}`;
  if (rightLink) photosSummary += ` | ขวา: ${rightLink}`;

  return [
    record.uploadTimestamp,
    record.shiftLabel,
    record.vehicleCode,
    record.plateNumber,
    record.inspectorName,
    statusLabel,
    record.odometerReading || 0,
    lights,
    emergency,
    mirrors,
    fluids,
    battery,
    sound,
    tires,
    fullNotes || 'ไม่มีปัญหาที่พบ',
    docInfo,
    photosSummary,
    record.id,
    frontLink || '-',
    rearLink || '-',
    leftLink || '-',
    rightLink || '-',
  ];
}

function resolveSideHttpUrl(rawPhoto?: string, driveUrl?: string): string {
  if (driveUrl && driveUrl.startsWith('http')) return driveUrl;
  if (rawPhoto && rawPhoto.startsWith('http')) return rawPhoto;
  return '';
}

function buildSheetImageFormula(url?: string): string {
  if (!url || !url.startsWith('http')) return '-';
  const displayUrl = (toDisplayableDriveImageUrl(undefined, url) || url).replace(/"/g, '');
  return `=IMAGE("${displayUrl}")`;
}

export function extractInspectionDateOnly(uploadTimestamp: string, createdAt?: number): string {
  const raw = (uploadTimestamp || '').trim();
  if (raw) {
    const match = raw.match(/(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/);
    if (match) return match[1];
    const firstToken = raw.split(/[\s,]+/)[0];
    if (firstToken) return firstToken;
  }
  if (createdAt) {
    return new Date(createdAt).toLocaleDateString('th-TH', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  return '-';
}

/**
 * Format an inspection record for the dedicated daily 4-side photo sheet (ถ่ายสภาพรถ4ด้าน_BLS)
 */
export function formatFourSidePhotosForSheet(record: InspectionRecord): (string | number)[] {
  const frontUrl = resolveSideHttpUrl(record.photos?.front, record.driveLinks?.frontPhotoUrl);
  const rearUrl = resolveSideHttpUrl(record.photos?.rear, record.driveLinks?.rearPhotoUrl);
  const leftUrl = resolveSideHttpUrl(record.photos?.left, record.driveLinks?.leftPhotoUrl);
  const rightUrl = resolveSideHttpUrl(record.photos?.right, record.driveLinks?.rightPhotoUrl);

  const dateOnly = extractInspectionDateOnly(record.uploadTimestamp, record.createdAt);
  const hasInlineOnly = (raw?: string, httpUrl?: string) =>
    !httpUrl && Boolean(raw && raw.startsWith('data:image/') && !raw.startsWith('data:image/svg+xml'));

  return [
    dateOnly,
    record.uploadTimestamp,
    record.shiftLabel,
    record.vehicleCode,
    record.plateNumber,
    record.inspectorName,
    frontUrl || (hasInlineOnly(record.photos?.front, frontUrl) ? 'บันทึกภาพในเครื่องแล้ว (รอซิงค์ Drive)' : '-'),
    rearUrl || (hasInlineOnly(record.photos?.rear, rearUrl) ? 'บันทึกภาพในเครื่องแล้ว (รอซิงค์ Drive)' : '-'),
    leftUrl || (hasInlineOnly(record.photos?.left, leftUrl) ? 'บันทึกภาพในเครื่องแล้ว (รอซิงค์ Drive)' : '-'),
    rightUrl || (hasInlineOnly(record.photos?.right, rightUrl) ? 'บันทึกภาพในเครื่องแล้ว (รอซิงค์ Drive)' : '-'),
    buildSheetImageFormula(frontUrl),
    buildSheetImageFormula(rearUrl),
    buildSheetImageFormula(leftUrl),
    buildSheetImageFormula(rightUrl),
    record.driveLinks?.folderUrl || '-',
    record.id,
  ];
}

/**
 * Append inspection record to Tab 1 and dedicated 4-side photo Tab (ถ่ายสภาพรถ4ด้าน_BLS)
 */
export async function appendInspectionToSheet(
  spreadsheetId: string,
  record: InspectionRecord,
  accessToken: string
): Promise<{ success: boolean; updatedRange?: string }> {
  const rowValues = formatRecordForSheet(record);
  const photoRowValues = formatFourSidePhotosForSheet(record);

  if (!accessToken && getActiveAppsScriptUrl()) {
    await Promise.all([
      callAppsScriptBridge('appendRow', {
        spreadsheetId,
        sheetTitle: INSPECTION_SHEET_TITLE,
        headers: INSPECTION_HEADERS,
        row: rowValues,
      }),
      callAppsScriptBridge('appendRow', {
        spreadsheetId,
        sheetTitle: FOUR_SIDE_PHOTOS_SHEET_TITLE,
        headers: FOUR_SIDE_PHOTO_HEADERS,
        row: photoRowValues,
      }),
    ]);
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    INSPECTION_SHEET_TITLE
  )}!A:V:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const photoAppendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    FOUR_SIDE_PHOTOS_SHEET_TITLE
  )}!A:P:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const [response] = await Promise.all([
    fetch(appendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [rowValues] }),
    }),
    fetch(photoAppendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [photoRowValues] }),
    }).catch((e) => console.warn('4-side photo tab append warning:', e)),
  ]);

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกตรวจสภาพลงชีต (${response.status})`);
  }

  const result = await response.json();
  return {
    success: true,
    updatedRange: result.updates?.updatedRange,
  };
}

/**
 * Mirror / Sync entire Inspections list to Tab 1 (บันทึกการตรวจรถกู้ชีพ_BLS) & Tab 9 (ถ่ายสภาพรถ4ด้าน_BLS)
 * Clears stale/deleted rows and writes exact 1:1 records matching Google Drive & App
 */
export async function syncInspectionsToSheet(
  spreadsheetId: string,
  records: InspectionRecord[],
  accessToken: string
): Promise<void> {
  const appsScriptUrl = getActiveAppsScriptUrl();
  if (!accessToken && appsScriptUrl) {
    await Promise.all([
      callAppsScriptBridge('syncTab', {
        spreadsheetId,
        sheetTitle: INSPECTION_SHEET_TITLE,
        headers: INSPECTION_HEADERS,
        rows: records.map(formatRecordForSheet),
      }),
      callAppsScriptBridge('syncTab', {
        spreadsheetId,
        sheetTitle: FOUR_SIDE_PHOTOS_SHEET_TITLE,
        headers: FOUR_SIDE_PHOTO_HEADERS,
        rows: records.map(formatFourSidePhotosForSheet),
      }),
    ]);
    return;
  }

  try {
    await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

    // Ensure Tab 1 header row has all 22 columns (A1:V1)
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        INSPECTION_SHEET_TITLE
      )}!A1:V1?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [INSPECTION_HEADERS] }),
      }
    );

    const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      INSPECTION_SHEET_TITLE
    )}!A2:V2000:clear`;

    const clearRes = await fetch(clearUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!clearRes.ok) {
      const errorJson = await clearRes.json().catch(() => ({}));
      throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการล้างข้อมูลเดิมในชีตตรวจสภาพรถ (${clearRes.status})`);
    }

    // Ensure dedicated 4-side photo tab headers (A1:P1) and clear rows
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        FOUR_SIDE_PHOTOS_SHEET_TITLE
      )}!A1:P1?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [FOUR_SIDE_PHOTO_HEADERS] }),
      }
    );

    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        FOUR_SIDE_PHOTOS_SHEET_TITLE
      )}!A2:P2000:clear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (records.length === 0) return;

    const rows = records.map(formatRecordForSheet);
    const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      INSPECTION_SHEET_TITLE
    )}!A2:V${rows.length + 1}?valueInputOption=USER_ENTERED`;

    const response = await fetch(putUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    });

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการซิงค์ตารางตรวจสภาพรถลง Google Sheets (${response.status})`);
    }

    const photoRows = records.map(formatFourSidePhotosForSheet);
    const photoPutUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      FOUR_SIDE_PHOTOS_SHEET_TITLE
    )}!A2:P${photoRows.length + 1}?valueInputOption=USER_ENTERED`;

    const photoRes = await fetch(photoPutUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: photoRows }),
    });

    if (!photoRes.ok) {
      const errorJson = await photoRes.json().catch(() => ({}));
      throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการซิงค์ชีตถ่ายสภาพรถ 4 ด้าน (${photoRes.status})`);
    }
  } catch (directErr) {
    if (appsScriptUrl) {
      await Promise.all([
        callAppsScriptBridge('syncTab', {
          spreadsheetId,
          sheetTitle: INSPECTION_SHEET_TITLE,
          headers: INSPECTION_HEADERS,
          rows: records.map(formatRecordForSheet),
        }),
        callAppsScriptBridge('syncTab', {
          spreadsheetId,
          sheetTitle: FOUR_SIDE_PHOTOS_SHEET_TITLE,
          headers: FOUR_SIDE_PHOTO_HEADERS,
          rows: records.map(formatFourSidePhotosForSheet),
        }),
      ]);
      return;
    }
    throw directErr;
  }
}

/**
 * Sync entire Fleet list to Tab 2 (รายการรถกู้ชีพ_BLS)
 */
export async function syncVehiclesToSheet(
  spreadsheetId: string,
  vehicles: AmbulanceVehicle[],
  accessToken: string
): Promise<void> {
  const nowStr = new Date().toLocaleString('th-TH');
  const buildBridgeRows = () =>
    vehicles.map((v) => {
      const photoLink =
        v.drivePhotoUrl ||
        (v.imageUrl && !v.imageUrl.startsWith('data:') ? v.imageUrl : '') ||
        '';
      return [
        v.code,
        v.plateNumber,
        v.brandModel || 'Toyota Commuter BLS',
        v.year || '2024',
        v.status === 'available'
          ? 'พร้อมปฏิบัติการ'
          : v.status === 'issue_found'
          ? 'พบข้อบกพร่อง'
          : 'งดใช้-ส่งซ่อมบำรุง',
        v.currentOdometer || 0,
        v.lastInspectionDate || '-',
        v.lastInspector || '-',
        v.notes || '',
        v.id,
        nowStr,
        photoLink,
        v.driveFolderUrl || '',
      ];
    });

  const appsScriptUrl = getActiveAppsScriptUrl();
  if (!accessToken && appsScriptUrl) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: VEHICLES_SHEET_TITLE,
      headers: VEHICLE_HEADERS,
      rows: buildBridgeRows(),
    });
    return;
  }

  try {
    await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

    // Ensure header row includes Drive photo columns (A1:M1)
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        VEHICLES_SHEET_TITLE
      )}!A1:M1?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [VEHICLE_HEADERS] }),
      }
    );

    if (!headerRes.ok) {
      const errJson = await headerRes.json().catch(() => ({}));
      throw new Error(
        errJson.error?.message || `เกิดข้อผิดพลาดในการอัปเดตหัวตารางรถใน Google Sheets (${headerRes.status})`
      );
    }

    const rows = buildBridgeRows();

    // Pad empty rows to overwrite if fleet count decreased
    const paddedRows = [...rows];
    while (paddedRows.length < 50) {
      paddedRows.push(new Array(13).fill(''));
    }

    const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      VEHICLES_SHEET_TITLE
    )}!A2:M52?valueInputOption=USER_ENTERED`;

    const response = await fetch(putUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: paddedRows }),
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(
        errJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกรายการรถลง Google Sheets (${response.status})`
      );
    }
  } catch (directErr) {
    if (appsScriptUrl) {
      await callAppsScriptBridge('syncTab', {
        spreadsheetId,
        sheetTitle: VEHICLES_SHEET_TITLE,
        headers: VEHICLE_HEADERS,
        rows: buildBridgeRows(),
      });
      return;
    }
    throw directErr;
  }
}

/**
 * Sync entire Staff roster to Tab 3 (รายชื่อเจ้าหน้าที่_BLS)
 */
export async function syncStaffToSheet(
  spreadsheetId: string,
  staffList: UserProfile[],
  accessToken: string
): Promise<void> {
  const formatStaffRoleLabel = (role: UserProfile['role']) =>
    role === 'admin'
      ? 'ผู้ดูแลระบบ (Admin)'
      : role === 'executive'
      ? 'ผู้บริหาร (Executive)'
      : 'พนักงานทั่วไป (Staff)';

  const nowStr = new Date().toLocaleString('th-TH');
  if (!accessToken && getActiveAppsScriptUrl()) {
    const bridgeRows = staffList.map((s) => [
      s.employeeId,
      s.name,
      formatStaffRoleLabel(s.role),
      s.position || (s.role === 'executive' ? 'ผู้บริหาร' : 'เจ้าหน้าที่กู้ชีพ'),
      s.department || 'ฝ่ายปฏิบัติการกู้ชีพ BLS',
      s.phone || '-',
      s.status === 'on_leave' ? 'พักเวร' : s.status === 'inactive' ? 'ไม่ได้ปฏิบัติงาน' : 'พร้อมปฏิบัติงาน',
      s.email || '-',
      s.id,
      nowStr,
      s.pin_code ? `'${s.pin_code}` : '',
    ]);
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: STAFF_SHEET_TITLE,
      headers: STAFF_HEADERS,
      rows: bridgeRows,
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const rows = staffList.map((s) => [
    s.employeeId,
    s.name,
    formatStaffRoleLabel(s.role),
    s.position || (s.role === 'executive' ? 'ผู้บริหาร' : 'เจ้าหน้าที่กู้ชีพ'),
    s.department || 'ฝ่ายปฏิบัติการกู้ชีพ BLS',
    s.phone || '-',
    s.status === 'on_leave' ? 'พักเวร' : s.status === 'inactive' ? 'ไม่ได้ปฏิบัติงาน' : 'พร้อมปฏิบัติงาน',
    s.email || '-',
    s.id,
    nowStr,
    s.pin_code || '',
  ]);

  // Pad empty rows to overwrite if staff count decreased
  const paddedRows = [STAFF_HEADERS, ...rows];
  while (paddedRows.length < 51) {
    paddedRows.push(new Array(11).fill(''));
  }

  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STAFF_SHEET_TITLE
  )}!A1:K52?valueInputOption=RAW`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: paddedRows }),
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกรายชื่อเจ้าหน้าที่ลง Google Sheets (${response.status})`);
  }
}

/**
 * Append audit log entry to Tab 4 (บันทึกกิจกรรมระบบ_AuditLog)
 */
export async function appendAuditLogToSheet(
  spreadsheetId: string,
  entry: SystemAuditLogEntry,
  accessToken: string
): Promise<void> {
  try {
    const row = [
      entry.timestamp,
      entry.action,
      entry.module,
      entry.targetItem,
      entry.operator,
      entry.details,
      entry.id,
    ];

    if (!accessToken && getActiveAppsScriptUrl()) {
      await callAppsScriptBridge('appendRow', {
        spreadsheetId,
        sheetTitle: AUDIT_LOG_SHEET_TITLE,
        headers: AUDIT_LOG_HEADERS,
        row,
      });
      return;
    }

    await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      AUDIT_LOG_SHEET_TITLE
    )}!A:G:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

    await fetch(appendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [row] }),
    });
  } catch (e) {
    console.warn('Audit log write warning:', e);
  }
}

/**
 * Pull all system data from Google Sheets back into the application (Sync Back / Restore)
 */
export async function pullAllDataFromGoogleSheets(
  spreadsheetId: string,
  accessToken = ''
): Promise<{
  vehicles: AmbulanceVehicle[];
  staffList: UserProfile[];
  inspections: InspectionRecord[];
  inspectionsCount: number;
  damageRecords: VehicleDamageItem[];
  fuelLogs: FuelLogRecord[];
  equipmentInspections: EquipmentInspectionRecord[];
  exactEquipmentItemIds: string[];
  equipmentRequisitions: EquipmentRequisitionRecord[];
  shiftSwaps: ShiftSwapRecord[];
  stockItems: StockItemRecord[];
  stockMovements: StockMovementRecord[];
  printedRecords: Record<string, PrintRecordMeta>;
  printHistoryRowCount: number;
  pulledAt: string;
}> {
  const pulledAt = new Date().toLocaleString('th-TH');

  // Helper to fetch rows using OAuth token (when signed in) OR login-free bridge / public sheet read
  let bridgeTabsCache: Record<string, string[][]> | null = null;
  const fetchTabRows = async (sheetTitle: string, rangeSuffix: string): Promise<string[][]> => {
    if (accessToken) {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        sheetTitle
      )}!${rangeSuffix}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.values) ? data.values : [];
      }
      return [];
    }

    if (!bridgeTabsCache && getActiveAppsScriptUrl()) {
      try {
        const batchRes = await callAppsScriptBridge<{ ok: boolean; tabs: Record<string, string[][]> }>('readAllTabs', {
          spreadsheetId,
          sheetTitles: [
            VEHICLES_SHEET_TITLE,
            STAFF_SHEET_TITLE,
            INSPECTION_SHEET_TITLE,
            DAMAGE_SHEET_TITLE,
            FUEL_SHEET_TITLE,
            EQUIPMENT_SHEET_TITLE,
            EQUIPMENT_HISTORY_SHEET_TITLE,
            REQUISITION_SHEET_TITLE,
            SHIFT_SWAP_SHEET_TITLE,
            PRINT_HISTORY_SHEET_TITLE,
            STOCK_ITEMS_SHEET_TITLE,
            STOCK_MOVEMENTS_SHEET_TITLE,
          ],
        });
        bridgeTabsCache = batchRes?.tabs || {};
      } catch (err) {
        console.warn('Apps Script readAllTabs warning:', err);
        bridgeTabsCache = {};
      }
    }

    if (bridgeTabsCache && Array.isArray(bridgeTabsCache[sheetTitle])) {
      return bridgeTabsCache[sheetTitle];
    }

    return await readSheetValuesWithoutLogin(spreadsheetId, sheetTitle, rangeSuffix);
  };

  // 1. Pull Vehicles
  const vehRows = await fetchTabRows(VEHICLES_SHEET_TITLE, 'A2:M100');
  const vehicles: AmbulanceVehicle[] = [];
  if (vehRows.length > 0) {
    const rows: string[][] = vehRows;
    for (const r of rows) {
      if (r[0] && r[1]) {
        // Has code and plateNumber
        const statusStr = r[4] || '';
        const status =
          statusStr.includes('ซ่อม') || statusStr.includes('งดใช้')
            ? 'maintenance'
            : statusStr.includes('ปัญหา') || statusStr.includes('บกพร่อง')
            ? 'issue_found'
            : 'available';

        const drivePhotoUrl = r[11]?.startsWith('http') ? r[11] : undefined;
        const driveFolderUrl = r[12]?.startsWith('http') ? r[12] : undefined;

        vehicles.push({
          id: r[9] || `veh-${r[0]}`,
          code: r[0],
          plateNumber: normalizePlateNumber(r[1]),
          brandModel: r[2] || 'Toyota Commuter BLS',
          year: r[3] || '2024',
          status,
          currentOdometer: Number(r[5]) || 0,
          lastInspectionDate: r[6] || '-',
          lastInspector: r[7] || '-',
          notes: r[8] || '',
          imageUrl: toDisplayableDriveImageUrl(undefined, drivePhotoUrl),
          drivePhotoUrl,
          driveFolderUrl,
        });
      }
    }
  }

  // 2. Pull Staff
  const staffRows = await fetchTabRows(STAFF_SHEET_TITLE, 'A2:K100');
  const staffList: UserProfile[] = [];
  if (staffRows.length > 0) {
    const rows: string[][] = staffRows;
    for (const r of rows) {
      if (r[0] && r[1]) {
        // Has employeeId and name
        const roleStr = (r[2] || '').toLowerCase();
        const role: UserProfile['role'] =
          roleStr.includes('admin') || roleStr.includes('ผู้ดูแล') || (r[8] || '').includes('admin')
            ? 'admin'
            : roleStr.includes('executive') || roleStr.includes('ผู้บริหาร') || (r[8] || '').includes('executive')
            ? 'executive'
            : 'staff';
        const status = (r[6] || '').includes('พักเวร')
          ? 'on_leave'
          : (r[6] || '').includes('ไม่ได้ปฏิบัติงาน')
          ? 'inactive'
          : 'active';

        const rawPin = (r[10] || '').trim().replace(/^'/, '');

        staffList.push({
          id: (r[8] || '').trim() || `user-${r[0].trim()}`,
          employeeId: r[0].trim(),
          name: r[1].trim(),
          role,
          position: (r[3] || '').trim() || 'เจ้าหน้าที่กู้ชีพ',
          department: (r[4] || '').trim() || 'ฝ่ายปฏิบัติการกู้ชีพ BLS',
          phone: (r[5] || '').trim() || '-',
          status,
          email: (r[7] || '').trim() === '-' ? '' : (r[7] || '').trim(),
          pin_code: rawPin,
        });
      }
    }
  }

  // 3. Pull Inspections (Tab 1: บันทึกการตรวจรถกู้ชีพ_BLS)
  const inspRows = await fetchTabRows(INSPECTION_SHEET_TITLE, 'A2:V1000');
  const inspections: InspectionRecord[] = [];
  if (inspRows.length > 0) {
    const rows: string[][] = inspRows;
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      if (r && r[0] && r[2]) {
        const vehCode = r[2].trim();
        const plateNum = normalizePlateNumber((r[3] || '').trim());
        const matchedVeh = vehicles.find(
          (v) => v.code === vehCode || (plateNum && v.plateNumber === plateNum)
        );

        const inspectorName = (r[4] || '').trim() || 'เจ้าหน้าที่';
        const matchedStaff = staffList.find((s) => s.name === inspectorName);

        const shiftLabel = (r[1] || '').trim() || 'เวร 24 ชั่วโมง (08:00 น. - 08:00 น. ของอีกวัน)';
        const shift: InspectionRecord['shift'] = shiftLabel.includes('เช้า')
          ? 'morning'
          : shiftLabel.includes('บ่าย')
          ? 'afternoon'
          : shiftLabel.includes('ดึก')
          ? 'night'
          : '24hr';

        const statusCell = (r[5] || '').trim();
        const overallStatus: InspectionRecord['overallStatus'] =
          statusCell.includes('งดใช้งาน') || statusCell.includes('ส่งซ่อม')
            ? 'needs_repair'
            : statusCell.includes('พบข้อบกพร่อง') || statusCell.includes('เฝ้าระวัง')
            ? 'issue_found'
            : 'normal';

        const checklist = createFreshChecklist();
        for (let catId = 1; catId <= 7; catId++) {
          const catCell = (r[6 + catId] || '').trim();
          const isFail = catCell.includes('❌') || catCell.includes('ไม่ผ่าน');
          const isWarn = !isFail && (catCell.includes('⚠️') || catCell.includes('เฝ้าระวัง'));
          if (isFail || isWarn) {
            const catItems = checklist.filter((c) => c.categoryId === catId);
            const matchedAnySub = catItems.some((item) => catCell.includes(item.subTitle));
            for (const item of catItems) {
              if (!matchedAnySub || catCell.includes(item.subTitle)) {
                item.status = isFail ? 'fail' : 'warning';
              }
            }
          }
        }

        const rawNotes = (r[14] || '').trim();
        const summaryNotes = rawNotes && rawNotes !== 'ไม่มีปัญหาที่พบ' ? rawNotes : '';

        const docUrlMatch = (r[15] || '').match(/https:\/\/[^\s|]+/);
        const photoCell = r[16] || '';
        const folderUrlMatch =
          photoCell.match(/ลิงก์ Drive:\s*(https:\/\/[^\s|]+)/) ||
          photoCell.match(/(https:\/\/drive\.google\.com\/drive\/folders\/[^\s|]+)/) ||
          photoCell.match(/https:\/\/[^\s|]+/);
        const frontUrlMatch = photoCell.match(/หน้า:\s*(https:\/\/[^\s|]+)/);
        const rearUrlMatch = photoCell.match(/หลัง:\s*(https:\/\/[^\s|]+)/);
        const leftUrlMatch = photoCell.match(/ซ้าย:\s*(https:\/\/[^\s|]+)/);
        const rightUrlMatch = photoCell.match(/ขวา:\s*(https:\/\/[^\s|]+)/);

        const colFront = (r[18] || '').trim().startsWith('http') ? r[18].trim() : undefined;
        const colRear = (r[19] || '').trim().startsWith('http') ? r[19].trim() : undefined;
        const colLeft = (r[20] || '').trim().startsWith('http') ? r[20].trim() : undefined;
        const colRight = (r[21] || '').trim().startsWith('http') ? r[21].trim() : undefined;

        const frontDriveUrl = colFront || frontUrlMatch?.[1];
        const rearDriveUrl = colRear || rearUrlMatch?.[1];
        const leftDriveUrl = colLeft || leftUrlMatch?.[1];
        const rightDriveUrl = colRight || rightUrlMatch?.[1];
        const folderUrl = folderUrlMatch?.[1] || folderUrlMatch?.[0];

        const recordId = (r[17] || '').trim() || `insp-sheet-${vehCode}-${idx + 1}`;

        const hasAnyDriveLinks = Boolean(
          docUrlMatch?.[0] ||
            folderUrl ||
            frontDriveUrl ||
            rearDriveUrl ||
            leftDriveUrl ||
            rightDriveUrl
        );

        inspections.push({
          id: recordId,
          vehicleId: matchedVeh?.id || `veh-${vehCode}`,
          vehicleCode: vehCode,
          plateNumber: plateNum || matchedVeh?.plateNumber || '',
          shift,
          shiftLabel,
          inspectorName,
          inspectorRole: matchedStaff?.role || 'staff',
          odometerReading: Number(String(r[6] || '').replace(/[^0-9.]/g, '')) || 0,
          vehicleChecklist: checklist,
          photos: {
            front: toDisplayableDriveImageUrl(undefined, frontDriveUrl) || '',
            rear: toDisplayableDriveImageUrl(undefined, rearDriveUrl) || '',
            left: toDisplayableDriveImageUrl(undefined, leftDriveUrl) || '',
            right: toDisplayableDriveImageUrl(undefined, rightDriveUrl) || '',
          },
          summaryNotes,
          overallStatus,
          uploadTimestamp: r[0].trim(),
          createdAt: Date.now() - idx * 1000,
          googleSheetsSyncStatus: 'synced',
          driveLinks: hasAnyDriveLinks
            ? {
                documentUrl: docUrlMatch?.[0],
                folderUrl,
                frontPhotoUrl: frontDriveUrl,
                rearPhotoUrl: rearDriveUrl,
                leftPhotoUrl: leftDriveUrl,
                rightPhotoUrl: rightDriveUrl,
              }
            : undefined,
        });
      }
    }
  }

  // 3b. Merge dedicated 4-side photos tab (ถ่ายสภาพรถ4ด้าน_BLS) so per-day separated links always restore cleanly
  const fourSideRows = await fetchTabRows(FOUR_SIDE_PHOTOS_SHEET_TITLE, 'A2:P1000');
  if (fourSideRows.length > 0 && inspections.length > 0) {
    const byId = new Map(inspections.map((rec) => [rec.id, rec]));
    const byTimestampVeh = new Map(
      inspections.map((rec) => [`${rec.uploadTimestamp}|${rec.vehicleCode}`, rec])
    );
    for (const pr of fourSideRows) {
      const recId = (pr[15] || '').trim();
      const tsVehKey = `${(pr[1] || '').trim()}|${(pr[3] || '').trim()}`;
      const target = (recId && byId.get(recId)) || byTimestampVeh.get(tsVehKey);
      if (!target) continue;

      const fUrl = (pr[6] || '').trim().startsWith('http') ? pr[6].trim() : undefined;
      const rUrl = (pr[7] || '').trim().startsWith('http') ? pr[7].trim() : undefined;
      const lUrl = (pr[8] || '').trim().startsWith('http') ? pr[8].trim() : undefined;
      const riUrl = (pr[9] || '').trim().startsWith('http') ? pr[9].trim() : undefined;
      const folUrl = (pr[14] || '').trim().startsWith('http') ? pr[14].trim() : undefined;

      target.driveLinks = {
        ...(target.driveLinks || {}),
        frontPhotoUrl: target.driveLinks?.frontPhotoUrl || fUrl,
        rearPhotoUrl: target.driveLinks?.rearPhotoUrl || rUrl,
        leftPhotoUrl: target.driveLinks?.leftPhotoUrl || lUrl,
        rightPhotoUrl: target.driveLinks?.rightPhotoUrl || riUrl,
        folderUrl: target.driveLinks?.folderUrl || folUrl,
      };
      if (!target.photos.front && target.driveLinks.frontPhotoUrl) {
        target.photos.front = toDisplayableDriveImageUrl(undefined, target.driveLinks.frontPhotoUrl) || '';
      }
      if (!target.photos.rear && target.driveLinks.rearPhotoUrl) {
        target.photos.rear = toDisplayableDriveImageUrl(undefined, target.driveLinks.rearPhotoUrl) || '';
      }
      if (!target.photos.left && target.driveLinks.leftPhotoUrl) {
        target.photos.left = toDisplayableDriveImageUrl(undefined, target.driveLinks.leftPhotoUrl) || '';
      }
      if (!target.photos.right && target.driveLinks.rightPhotoUrl) {
        target.photos.right = toDisplayableDriveImageUrl(undefined, target.driveLinks.rightPhotoUrl) || '';
      }
    }
  }
  const inspectionsCount = inspections.length;

  // 4. Pull Damage Records
  const damageRows = await fetchTabRows(DAMAGE_SHEET_TITLE, 'A2:N200');
  const damageRecords: VehicleDamageItem[] = [];
  if (damageRows.length > 0) {
    const rows: string[][] = damageRows;
    for (const r of rows) {
      if (r[1] && r[3]) {
        // Has vehicleCode and positionArea
        const rawSev = r[4] || '';
        let severity: DamageSeverity = 'minor_scratch';
        if (rawSev.includes('ลึก')) severity = 'deep_scratch';
        else if (rawSev.includes('บุบ')) severity = 'dent';
        else if (rawSev.includes('แตก') || rawSev.includes('หัก')) severity = 'crack';
        else if (rawSev.includes('สะเก็ด') || rawSev.includes('หลุด')) severity = 'paint_chip';
        else if (rawSev.includes('สนิม')) severity = 'rust';

        const driveUrl = r[9]?.startsWith('http') ? r[9] : undefined;
        const fallbackSvg = generateSvgDamagePlaceholder(r[3], r[5] || r[1]);

        const normalizedDamagePlate = normalizePlateNumber((r[2] || '').trim());
        const matchedVeh = vehicles.find(
          (v) => v.code === r[1].trim() || (normalizedDamagePlate && v.plateNumber === normalizedDamagePlate)
        );

        damageRecords.push({
          id: r[13] || `dmg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          vehicleId: matchedVeh?.id || `veh-${r[1].trim()}`,
          vehicleCode: r[1].trim(),
          plateNumber: normalizedDamagePlate,
          positionArea: r[3],
          severity,
          description: r[5] || '',
          odometerAtReport: Number(r[6]) || undefined,
          inspectorName: r[7] || 'เจ้าหน้าที่',
          inspectorRole: (r[8] || '').includes('Admin')
            ? 'admin'
            : (r[8] || '').includes('Executive') || (r[8] || '').includes('ผู้บริหาร')
            ? 'executive'
            : 'staff',
          photoUrl: driveUrl || fallbackSvg,
          drivePhotoUrl: driveUrl,
          driveFolderUrl: r[11]?.startsWith('http') ? r[11] : undefined,
          resolved: (r[12] || '').includes('ซ่อมสีแล้ว'),
          createdAt: r[0] || '',
          googleSheetsSyncStatus: 'synced',
        });
      }
    }
  }

  // 5. Pull Fuel Logs (parse comma/unit-formatted numbers safely & recalculate odometer chain)
  const parseSheetNumber = (val: unknown): number | undefined => {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : undefined;
    }
    const cleaned = String(val ?? '').replace(/,/g, '').trim();
    if (!cleaned || cleaned === '-') return undefined;
    const match = cleaned.match(/[+-]?\d+(?:\.\d+)?/);
    if (!match) return undefined;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const fuelRows = await fetchTabRows(FUEL_SHEET_TITLE, 'A2:R500');
  const rawFuelLogs: FuelLogRecord[] = [];
  if (fuelRows.length > 0) {
    const rows: string[][] = fuelRows;
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      if (r[0] && r[1]) {
        const normalizedFuelPlate = normalizePlateNumber((r[2] || '').trim());
        const matchedVeh = vehicles.find(
          (v) => v.code === r[1].trim() || (normalizedFuelPlate && v.plateNumber === normalizedFuelPlate)
        );
        const logId = (r[17] || '').trim() || `fuel-sheet-${idx + 1}`;
        const idTsMatch = logId.match(/^fuel-(\d{10,})/);
        const fallbackTs = idTsMatch ? Number(idTsMatch[1]) : Date.now() - idx * 1000;
        const createdAt = parseFuelDateTimestamp(r[0], fallbackTs) || fallbackTs;
        rawFuelLogs.push({
          id: logId,
          vehicleId: matchedVeh?.id || `veh-${r[1].trim()}`,
          vehicleCode: r[1].trim(),
          plateNumber: normalizedFuelPlate,
          fuelDate: r[0],
          odometer: parseSheetNumber(r[3]) ?? 0,
          previousOdometer: parseSheetNumber(r[4]),
          distanceDriven: parseSheetNumber(r[5]),
          liters: parseSheetNumber(r[6]) ?? 0,
          totalCost: parseSheetNumber(r[7]) ?? 0,
          pricePerLiter: parseSheetNumber(r[8]),
          kmPerLiter: parseSheetNumber(r[9]),
          costPerKm: parseSheetNumber(r[10]),
          fuelType: r[11] || 'ดีเซล B7',
          gasStation: r[12] || '',
          driverName: r[13] || 'เจ้าหน้าที่',
          receiptDriveUrl: r[14]?.startsWith('http') ? r[14] : undefined,
          driveFolderUrl: r[15]?.startsWith('http') ? r[15] : undefined,
          notes: r[16] && r[16] !== '-' ? r[16] : '',
          createdAt,
          googleSheetsSyncStatus: 'synced',
        });
      }
    }
  }
  const fuelLogs: FuelLogRecord[] = recalculateFuelLogs(rawFuelLogs);

  // 6. Pull Equipment Inspections (Tab 7 A:L + Tab 10 itemized history rows)
  const eqRows = await fetchTabRows(EQUIPMENT_SHEET_TITLE, 'A2:L500');
  const eqHistoryRows = await fetchTabRows(EQUIPMENT_HISTORY_SHEET_TITLE, 'A2:O5000');
  const eqHistoryMap = parseEquipmentHistoryMap(eqHistoryRows);
  const { records: equipmentInspections, exactIds: exactEquipmentItemIds } =
    parseEquipmentSheetRows(eqRows, vehicles, pulledAt, eqHistoryMap);

  // 7. Pull Equipment Requisitions
  const reqRows = await fetchTabRows(REQUISITION_SHEET_TITLE, 'A2:N500');
  const equipmentRequisitions: EquipmentRequisitionRecord[] = [];
  if (reqRows.length > 0) {
    const rows: string[][] = reqRows;
    const defaultDate = getDefaultThaiDateParts();
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      if (r && r[0] && r[1]) {
        const teamLabel = (r[3] || '').trim() || 'ชุดปฏิบัติการที่ 1';
        const team = teamLabel.includes('2') ? 'team_2' : 'team_1';
        const statusStr = (r[9] || '').trim();
        const status: EquipmentRequisitionRecord['status'] = statusStr.includes('จ่าย')
          ? 'dispensed'
          : statusStr.includes('อนุมัติ') && !statusStr.includes('รอ')
          ? 'approved'
          : 'pending';
        const vehParts = (r[4] || '').split('/').map((s) => s.trim());
        const vehicleCode = vehParts[0] && vehParts[0] !== '-' ? vehParts[0] : undefined;
        const plateNumber = vehParts[1] ? normalizePlateNumber(vehParts[1]) : undefined;
        const matchedVeh = vehicleCode
          ? vehicles.find((v) => v.code === vehicleCode || (plateNumber && v.plateNumber === plateNumber))
          : undefined;
        const dateFormatted = r[1].trim();
        const dateMatch = dateFormatted.match(/(\d+)\s+([^\s]+)\s+(\d+)/);

        const parsedItems = String(r[8] || '')
          .split('|')
          .map((part, pIdx) => {
            const trimmed = part.trim();
            if (!trimmed) return null;
            const m = trimmed.match(/^(.*?)\s+x(\d+)\s*(.*)$/);
            return {
              id: `req-sheet-item-${idx}-${pIdx}`,
              category: 'รายการเบิกอุปกรณ์',
              name: m ? m[1].trim() : trimmed,
              unit: m && m[3] ? m[3].trim() : 'ชิ้น',
              requestedQty: m ? Number(m[2]) || 1 : 1,
            };
          })
          .filter(Boolean) as EquipmentRequisitionRecord['items'];

        equipmentRequisitions.push({
          id: (r[13] || '').trim() || `req-sheet-${idx + 1}`,
          requisitionNo: r[0].trim(),
          organizationName: (r[2] || '').trim() || ORGANIZATION_NAME,
          team,
          teamLabel,
          inspectDay: dateMatch ? dateMatch[1] : defaultDate.day,
          inspectMonth: dateMatch ? dateMatch[2] : defaultDate.month,
          inspectYear: dateMatch ? dateMatch[3] : defaultDate.year,
          requestDateFormatted: dateFormatted,
          vehicleId: matchedVeh?.id,
          vehicleCode,
          plateNumber,
          requesterName: (r[5] || '').trim() || 'เจ้าหน้าที่',
          requesterRole: 'staff',
          items: parsedItems,
          totalItemTypes: Number(r[6]) || parsedItems.length,
          totalQuantity: Number(r[7]) || parsedItems.reduce((s, i) => s + i.requestedQty, 0),
          status,
          approvedBy: (r[10] || '').trim() === '-' ? undefined : (r[10] || '').trim(),
          purposeNotes: (r[11] || '').trim() === '-' ? '' : (r[11] || '').trim(),
          uploadTimestamp: (r[12] || '').trim() || pulledAt,
          createdAt: Date.now() - idx * 1000,
          googleSheetsSyncStatus: 'synced',
        });
      }
    }
  }

  // 8. Pull Shift Swaps (Tab 12: แบบเปลี่ยนเวร_BLS)
  const swapRows = await fetchTabRows(SHIFT_SWAP_SHEET_TITLE, 'A2:Q500');
  const shiftSwaps: ShiftSwapRecord[] = [];
  if (swapRows.length > 0) {
    const defaultDate = getDefaultThaiDateParts();
    const parseThaiDateStr = (val?: string) => {
      const m = String(val || '')
        .trim()
        .match(/(\d+)\s+([^\s]+)\s+(\d+)/);
      return {
        day: m ? m[1] : defaultDate.day,
        month: m ? m[2] : defaultDate.month,
        year: m ? m[3] : defaultDate.year,
      };
    };

    for (let idx = 0; idx < swapRows.length; idx++) {
      const r = swapRows[idx];
      if (!r || (!r[0] && !r[4])) continue;

      if (r[16]) {
        try {
          const parsedJson = JSON.parse(r[16]);
          if (parsedJson && typeof parsedJson === 'object' && parsedJson.requesterName) {
            shiftSwaps.push({
              ...parsedJson,
              googleSheetsSyncStatus: 'synced',
            });
            continue;
          }
        } catch {
          // fallback to column parsing
        }
      }

      const writeDate = parseThaiDateStr(r[1]);
      const orderMatch = String(r[2] || '').split('/');
      const orderMonthParts = String(r[3] || '')
        .trim()
        .split(/\s+/);
      const reqPosParts = String(r[5] || '').split('/');
      const origDate = parseThaiDateStr(r[6]);
      const subPosParts = String(r[8] || '').split('/');
      const swapDate = parseThaiDateStr(r[9]);
      const statusText = String(r[11] || '').trim();
      const status: ShiftSwapRecord['status'] = statusText.includes('ไม่')
        ? 'rejected'
        : statusText.includes('อนุญาต') || statusText.includes('อนุมัติ')
        ? 'approved'
        : 'pending';

      shiftSwaps.push({
        id: (r[15] || '').trim() || `swap-sheet-${idx + 1}`,
        swapNo: (r[0] || '').trim() || `SWP-${idx + 1}`,
        writtenAtLocation: ORGANIZATION_NAME,
        writeDay: writeDate.day,
        writeMonth: writeDate.month,
        writeYear: writeDate.year,
        orderNumber: (orderMatch[0] || '').trim(),
        orderYear: (orderMatch[1] || defaultDate.year).trim(),
        orderMonth: orderMonthParts[0] || defaultDate.month,
        orderBuddhistYear: orderMonthParts[1] || defaultDate.year,
        requesterName: (r[4] || '').trim() || 'เจ้าหน้าที่',
        requesterPosition: (reqPosParts[0] || 'คนงานทั่วไป').trim(),
        requesterOffice: (reqPosParts[1] || 'ปลัด').trim(),
        originalDay: origDate.day,
        originalMonth: origDate.month,
        originalYear: origDate.year,
        substituteName: (r[7] || '').trim() || '-',
        substitutePosition: (subPosParts[0] || 'คนงานทั่วไป').trim(),
        substituteOffice: (subPosParts[1] || 'ปลัด').trim(),
        swapDay: swapDate.day,
        swapMonth: swapDate.month,
        swapYear: swapDate.year,
        reason: r[10] && r[10] !== '-' ? r[10].trim() : '',
        status,
        approvedBy: r[12] && r[12] !== '-' ? r[12].trim() : undefined,
        approvedAt: r[13] && r[13] !== '-' ? r[13].trim() : undefined,
        uploadTimestamp: (r[14] || '').trim() || pulledAt,
        createdAt: Date.now() - idx * 1000,
        googleSheetsSyncStatus: 'synced',
      });
    }
  }

  // 9. Pull Print Status History (Tab 11: ประวัติการพิมพ์รายงาน_BLS)
  const printRows = await fetchTabRows(PRINT_HISTORY_SHEET_TITLE, 'A2:I2000');
  const printedRecords: Record<string, PrintRecordMeta> = {};
  let printHistoryRowCount = 0;
  if (printRows.length > 0) {
    for (const r of printRows) {
      const recordId = String(r[8] || '').trim();
      if (!recordId) continue;
      printHistoryRowCount += 1;
      const statusText = String(r[4] || '').trim();
      const printCountRaw = Number(String(r[7] || '').replace(/[^0-9]/g, '')) || 0;
      const isPrinted =
        (statusText.includes('พิมพ์แล้ว') && !statusText.includes('ยังไม่')) ||
        printCountRaw > 0;
      if (isPrinted) {
        const printedAtVal = String(r[5] || '').trim();
        const printedByVal = String(r[6] || '').trim();
        printedRecords[recordId] = {
          printed: true,
          printedAt: printedAtVal && printedAtVal !== '-' ? printedAtVal : '',
          printedBy: printedByVal && printedByVal !== '-' ? printedByVal : undefined,
          printCount: Math.max(printCountRaw, 1),
        };
      }
    }
  }

  // 10. Pull Stock Items (Tab 13: สต๊อกอุปกรณ์และเวชภัณฑ์_BLS)
  const stockItemRows = await fetchTabRows(STOCK_ITEMS_SHEET_TITLE, 'A2:O500');
  const stockItems: StockItemRecord[] = [];
  if (stockItemRows.length > 0) {
    for (let idx = 0; idx < stockItemRows.length; idx++) {
      const r = stockItemRows[idx];
      if (!r || !r[2]) continue;
      let parsed: Partial<StockItemRecord> = {};
      if (r[14]) {
        try {
          parsed = JSON.parse(String(r[14]));
        } catch {
          parsed = {};
        }
      }
      const id = (parsed.id || r[13] || `stk-sheet-${idx + 1}`).trim();
      stockItems.push({
        id,
        code: (parsed.code || r[0] || `EMS-${String(idx + 1).padStart(3, '0')}`).trim(),
        category: (parsed.category || r[1] || '').trim(),
        name: (parsed.name || r[2] || '').trim(),
        unit: (parsed.unit || r[3] || 'ชิ้น').trim(),
        currentQty:
          typeof parsed.currentQty === 'number'
            ? parsed.currentQty
            : Number(String(r[4] || '0').replace(/[^0-9.-]/g, '')) || 0,
        minQty:
          typeof parsed.minQty === 'number'
            ? parsed.minQty
            : Number(String(r[5] || '2').replace(/[^0-9.-]/g, '')) || 0,
        lotNumber: parsed.lotNumber ?? (r[7] && r[7] !== '-' ? String(r[7]).trim() : undefined),
        expiryDate: parsed.expiryDate ?? (r[8] && r[8] !== '-' ? String(r[8]).trim() : undefined),
        location: parsed.location ?? (r[9] && r[9] !== '-' ? String(r[9]).trim() : undefined),
        notes: parsed.notes ?? (r[10] && r[10] !== '-' ? String(r[10]).trim() : undefined),
        isCustom: parsed.isCustom,
        updatedAt: (parsed.updatedAt || r[11] || pulledAt).trim(),
        updatedBy: parsed.updatedBy ?? (r[12] && r[12] !== '-' ? String(r[12]).trim() : undefined),
        googleSheetsSyncStatus: 'synced',
      });
    }
  }

  // 11. Pull Stock Movements (Tab 14: ประวัติรับจ่ายสต๊อก_BLS)
  const stockMoveRows = await fetchTabRows(STOCK_MOVEMENTS_SHEET_TITLE, 'A2:O1000');
  const stockMovements: StockMovementRecord[] = [];
  if (stockMoveRows.length > 0) {
    for (let idx = 0; idx < stockMoveRows.length; idx++) {
      const r = stockMoveRows[idx];
      if (!r || !r[2]) continue;
      let parsed: Partial<StockMovementRecord> = {};
      if (r[14]) {
        try {
          parsed = JSON.parse(String(r[14]));
        } catch {
          parsed = {};
        }
      }
      const rawType = String(r[1] || '').trim();
      const inferredType: StockMovementType =
        parsed.type ||
        (rawType.includes('รับเข้า')
          ? 'in'
          : rawType.includes('ใบเบิก')
          ? 'requisition_dispense'
          : rawType.includes('ปรับยอด')
          ? 'adjust'
          : 'out');
      stockMovements.push({
        id: (parsed.id || r[13] || `stk-mv-sheet-${idx + 1}`).trim(),
        itemId: (parsed.itemId || r[12] || '').trim(),
        itemName: (parsed.itemName || r[2] || '').trim(),
        category: (parsed.category || r[3] || '').trim(),
        unit: (parsed.unit || r[5] || 'ชิ้น').trim(),
        type: inferredType,
        qtyChange:
          typeof parsed.qtyChange === 'number'
            ? parsed.qtyChange
            : Number(String(r[4] || '0').replace(/[^0-9.-]/g, '')) || 0,
        qtyBefore:
          typeof parsed.qtyBefore === 'number'
            ? parsed.qtyBefore
            : Number(String(r[6] || '0').replace(/[^0-9.-]/g, '')) || 0,
        qtyAfter:
          typeof parsed.qtyAfter === 'number'
            ? parsed.qtyAfter
            : Number(String(r[7] || '0').replace(/[^0-9.-]/g, '')) || 0,
        refNo: parsed.refNo ?? (r[8] && r[8] !== '-' ? String(r[8]).trim() : undefined),
        recipientOrSource:
          parsed.recipientOrSource ?? (r[9] && r[9] !== '-' ? String(r[9]).trim() : undefined),
        note: parsed.note ?? (r[10] && r[10] !== '-' ? String(r[10]).trim() : undefined),
        operatorName: (parsed.operatorName || r[11] || '-').trim(),
        operatorRole: parsed.operatorRole,
        createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now() - idx * 1000,
        timestamp: (parsed.timestamp || r[0] || pulledAt).trim(),
        googleSheetsSyncStatus: 'synced',
      });
    }
  }

  return {
    vehicles,
    staffList,
    inspections,
    inspectionsCount,
    damageRecords,
    fuelLogs,
    equipmentInspections,
    exactEquipmentItemIds,
    equipmentRequisitions,
    shiftSwaps,
    stockItems,
    stockMovements,
    printedRecords,
    printHistoryRowCount,
    pulledAt,
  };
}

/**
 * Format damage record for sheet
 */
export function formatDamageForSheet(item: VehicleDamageItem): any[] {
  const severityMap: Record<string, string> = {
    minor_scratch: 'รอยขูดขีดตื้น (ขนแมว/ผิวสี)',
    deep_scratch: 'รอยขูดขีดลึก (ถึงชั้นสีรองพื้น)',
    dent: 'รอยบุบ / ยุบตัว',
    crack: 'รอยแตกร้าว / แตกหัก',
    rust: 'สนิม / ผุกร่อน',
    paint_chip: 'สีหลุดร่อน / สะเก็ดหินกระเทาะ',
  };

  const addDrivePhotos = (item.driveAdditionalPhotoUrls || []).join(' | ');

  return [
    item.createdAt,
    item.vehicleCode,
    item.plateNumber,
    item.positionArea,
    severityMap[item.severity] || item.severity,
    item.description || '-',
    item.odometerAtReport || 0,
    item.inspectorName,
    item.inspectorRole === 'admin'
      ? 'ผู้ดูแลระบบ (Admin)'
      : item.inspectorRole === 'executive'
      ? 'ผู้บริหาร (Executive)'
      : 'พนักงานทั่วไป (Staff)',
    item.drivePhotoUrl || (item.photoUrl ? 'มีภาพบันทึกในระบบ' : '-'),
    addDrivePhotos || '-',
    item.driveFolderUrl || '-',
    item.resolved ? `ซ่อมสีแล้ว (${item.resolvedAt || '-'})` : 'ยังไม่ซ่อมสี/มีรอยอยู่',
    item.id,
  ];
}

/**
 * Append single damage record to Sheet
 */
export async function appendDamageToSheet(
  spreadsheetId: string,
  item: VehicleDamageItem,
  accessToken: string
): Promise<{ success: boolean }> {
  const rowValues = formatDamageForSheet(item);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: DAMAGE_SHEET_TITLE,
      headers: DAMAGE_HEADERS,
      row: rowValues,
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    DAMAGE_SHEET_TITLE
  )}!A:N:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกรอยตัวรถลง Google Sheets (${response.status})`);
  }

  return { success: true };
}

/**
 * Mirror / Sync entire Damage Records list to Sheet Tab
 */
export async function syncDamageToSheet(
  spreadsheetId: string,
  items: VehicleDamageItem[],
  accessToken: string
): Promise<void> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: DAMAGE_SHEET_TITLE,
      headers: DAMAGE_HEADERS,
      rows: items.map(formatDamageForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);
  const rows = items.map(formatDamageForSheet);

  const padded = [...rows];
  while (padded.length < 50) {
    padded.push(new Array(DAMAGE_HEADERS.length).fill(''));
  }

  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    DAMAGE_SHEET_TITLE
  )}!A2:N52?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: padded }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการอัปเดตตารางรอยตัวรถลง Google Sheets (${response.status})`);
  }
}

/**
 * Format fuel log record for sheet
 */
export function formatFuelLogForSheet(log: FuelLogRecord): any[] {
  return [
    log.fuelDate,
    log.vehicleCode,
    log.plateNumber,
    log.odometer,
    log.previousOdometer || '-',
    log.distanceDriven ? `${log.distanceDriven} กม.` : '-',
    log.liters,
    log.totalCost,
    log.pricePerLiter ? `${log.pricePerLiter} บ./ล.` : '-',
    log.kmPerLiter ? `${log.kmPerLiter} กม./ลิตร` : '-',
    log.costPerKm ? `${log.costPerKm} บ./กม.` : '-',
    log.fuelType,
    log.gasStation || '-',
    log.driverName,
    log.receiptDriveUrl || (log.receiptPhotoUrl ? 'มีภาพสลิปในระบบ' : '-'),
    log.driveFolderUrl || '-',
    log.notes || '-',
    log.id,
  ];
}

/**
 * Append single fuel log to Sheet
 */
export async function appendFuelLogToSheet(
  spreadsheetId: string,
  log: FuelLogRecord,
  accessToken: string
): Promise<{ success: boolean }> {
  const rowValues = formatFuelLogForSheet(log);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: FUEL_SHEET_TITLE,
      headers: FUEL_HEADERS,
      row: rowValues,
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    FUEL_SHEET_TITLE
  )}!A:R:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกประวัติน้ำมันลง Google Sheets (${response.status})`);
  }

  return { success: true };
}

/**
 * Mirror / Sync entire Fuel Logs list to Sheet Tab
 */
export async function syncFuelLogsToSheet(
  spreadsheetId: string,
  logs: FuelLogRecord[],
  accessToken: string
): Promise<void> {
  const recalculated = recalculateFuelLogs(logs);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: FUEL_SHEET_TITLE,
      headers: FUEL_HEADERS,
      rows: recalculated.map(formatFuelLogForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);
  const rows = recalculated.map(formatFuelLogForSheet);

  const padded = [...rows];
  const minRows = Math.max(50, rows.length);
  while (padded.length < minRows) {
    padded.push(new Array(FUEL_HEADERS.length).fill(''));
  }

  const endRow = padded.length + 1;
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    FUEL_SHEET_TITLE
  )}!A2:R${endRow}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: padded }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการอัปเดตตารางประวัติน้ำมันลง Google Sheets (${response.status})`);
  }
}

type CompactEquipmentTuple = [string, number, 'r' | 'i' | 'd', string];

interface SerializedEquipmentSheetPayload {
  v: 1;
  sn: string;
  items: CompactEquipmentTuple[];
}

function serializeEquipmentItemsForSheet(record: EquipmentInspectionRecord): string {
  const payload: SerializedEquipmentSheetPayload = {
    v: 1,
    sn: record.summaryNotes || '',
    items: (record.items || []).map((item) => [
      item.id,
      Number.isFinite(item.availableQty) ? Math.max(0, Math.floor(item.availableQty)) : 0,
      item.conditionStatus === 'damaged'
        ? 'd'
        : item.conditionStatus === 'incomplete'
        ? 'i'
        : 'r',
      item.notes || '',
    ]),
  };
  return JSON.stringify(payload);
}

function computeEquipmentMetricsFromItems(items: EquipmentCheckItem[]): {
  requiredPassedCount: number;
  requiredTotalCount: number;
  overallStatus: EquipmentInspectionRecord['overallStatus'];
} {
  const requiredItems = items.filter((i) => i.minCount !== null);
  const requiredPassedCount = requiredItems.filter(
    (i) => i.conditionStatus !== 'damaged' && i.availableQty >= (i.minCount || 0)
  ).length;
  const damagedCount = items.filter((i) => i.conditionStatus === 'damaged').length;
  const incompleteRequiredCount = requiredItems.length - requiredPassedCount;
  const overallStatus: EquipmentInspectionRecord['overallStatus'] =
    damagedCount > 0 ? 'critical' : incompleteRequiredCount > 0 ? 'incomplete' : 'ready';
  return {
    requiredPassedCount,
    requiredTotalCount: requiredItems.length,
    overallStatus,
  };
}

function parseSerializedEquipmentItems(
  rawJson: string
): { items: EquipmentCheckItem[]; summaryNotes: string } | null {
  const trimmed = (rawJson || '').trim().replace(/^'/, '');
  if (!trimmed || !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as SerializedEquipmentSheetPayload;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    const tupleMap = new Map<string, CompactEquipmentTuple>();
    for (const t of parsed.items) {
      if (Array.isArray(t) && typeof t[0] === 'string') {
        tupleMap.set(t[0], t);
      }
    }
    const hydrated: EquipmentCheckItem[] = EQUIPMENT_TEMPLATE_ITEMS.map((tpl) => {
      const tuple = tupleMap.get(tpl.id);
      if (!tuple) {
        const qty = tpl.minCount !== null ? 0 : 0;
        return {
          ...tpl,
          availableQty: qty,
          conditionStatus: tpl.minCount === null ? 'ready' : 'incomplete',
          notes: '',
        };
      }
      const qty = Math.max(0, Math.floor(Number(tuple[1]) || 0));
      const statusCode = tuple[2];
      const conditionStatus: EquipmentConditionStatus =
        statusCode === 'd' ? 'damaged' : statusCode === 'i' ? 'incomplete' : 'ready';
      return {
        ...tpl,
        availableQty: qty,
        conditionStatus,
        notes: typeof tuple[3] === 'string' ? tuple[3] : '',
      };
    });
    return {
      items: hydrated,
      summaryNotes: typeof parsed.sn === 'string' ? parsed.sn : '',
    };
  } catch {
    return null;
  }
}

function reconstructLegacyEquipmentItems(
  rawNotesCol: string,
  passedCount: number,
  overallStatus: EquipmentInspectionRecord['overallStatus']
): { items: EquipmentCheckItem[]; summaryNotes: string } {
  const cleanedRaw = (rawNotesCol || '').trim();
  const baseItems = createFreshEquipmentChecklist(overallStatus === 'ready' || passedCount > 0);
  if (!cleanedRaw || cleanedRaw === '-' || cleanedRaw === 'ครบถ้วนสมบูรณ์ทุกรายการ') {
    return { items: baseItems, summaryNotes: '' };
  }

  const parts = cleanedRaw.split(' --- ');
  const firstPart = parts[0] || '';
  const trailingSummary = parts.slice(1).join(' --- ').trim();

  const segments = firstPart
    .split(' | ')
    .map((s) => s.trim())
    .filter(Boolean);

  let matchedAnyIssue = false;
  for (const seg of segments) {
    const matchedItem = baseItems.find((item) => {
      const prefix = `${item.itemCode} ${item.name}`;
      return seg.startsWith(prefix);
    });
    if (!matchedItem) continue;
    matchedAnyIssue = true;

    const prefix = `${matchedItem.itemCode} ${matchedItem.name}`;
    const rest = seg.slice(prefix.length).trim();
    const parenMatch = rest.match(/^\((.*)\)$/);
    const inner = parenMatch ? parenMatch[1].trim() : rest;

    if (inner.startsWith('ชำรุด')) {
      matchedItem.conditionStatus = 'damaged';
      const noteIdx = inner.indexOf(':');
      if (noteIdx >= 0) {
        matchedItem.notes = inner.slice(noteIdx + 1).trim();
      }
    } else {
      const qtyMatch = inner.match(/^มี\s*(\d+)/);
      if (qtyMatch) {
        matchedItem.availableQty = Math.max(0, Number(qtyMatch[1]));
      }
      matchedItem.conditionStatus =
        matchedItem.minCount !== null && matchedItem.availableQty < matchedItem.minCount
          ? 'incomplete'
          : 'ready';
      const noteIdx = inner.indexOf(':');
      if (noteIdx >= 0) {
        matchedItem.notes = inner.slice(noteIdx + 1).trim();
      }
    }
  }

  const summaryNotes = matchedAnyIssue ? trailingSummary : cleanedRaw;
  return { items: baseItems, summaryNotes };
}

function parseEquipmentCreatedAt(id: string, fallbackIdx: number): number {
  const idMatch = id.match(/eq-insp-(\d{10,})/);
  if (idMatch) {
    const parsedTs = Number(idMatch[1]);
    if (Number.isFinite(parsedTs) && parsedTs > 1577836800000) {
      return parsedTs;
    }
  }
  return Date.now() - fallbackIdx * 1000;
}

type ParsedHistoryItemEntry = {
  availableQty: number;
  conditionStatus: EquipmentConditionStatus;
  notes: string;
};

/**
 * Parse rows from Tab 10 (ประวัติจำนวนอุปกรณ์_BLS) into a lookup Map<recordId, Map<itemIdOrKey, entry>>
 */
export function parseEquipmentHistoryMap(
  historyRows: string[][]
): Map<string, Map<string, ParsedHistoryItemEntry>> {
  const byRecord = new Map<string, Map<string, ParsedHistoryItemEntry>>();
  if (!Array.isArray(historyRows) || historyRows.length === 0) return byRecord;

  for (const r of historyRows) {
    if (!r || !r[13]) continue;
    const recordId = String(r[13]).trim();
    if (!recordId) continue;

    const itemId = String(r[14] || '').trim();
    const fallbackKey = `${String(r[5] || '').trim()}|${String(r[6] || '').trim()}`;
    const qty = Math.max(0, Math.floor(Number(String(r[8] || '0').replace(/[^0-9.-]/g, '')) || 0));
    const statusText = String(r[10] || '').trim();
    const conditionStatus: EquipmentConditionStatus = statusText.includes('ชำรุด')
      ? 'damaged'
      : statusText.includes('ไม่ครบ')
      ? 'incomplete'
      : 'ready';
    const rawNote = String(r[11] || '').trim();
    const notes = rawNote === '-' ? '' : rawNote;

    let itemMap = byRecord.get(recordId);
    if (!itemMap) {
      itemMap = new Map<string, ParsedHistoryItemEntry>();
      byRecord.set(recordId, itemMap);
    }
    const entry: ParsedHistoryItemEntry = { availableQty: qty, conditionStatus, notes };
    if (itemId) itemMap.set(itemId, entry);
    if (fallbackKey !== '|') itemMap.set(fallbackKey, entry);
  }

  return byRecord;
}

function hydrateItemsFromHistoryMap(
  itemMap: Map<string, ParsedHistoryItemEntry>
): EquipmentCheckItem[] {
  return EQUIPMENT_TEMPLATE_ITEMS.map((tpl) => {
    const matched =
      itemMap.get(tpl.id) || itemMap.get(`${tpl.itemCode}|${tpl.name}`);
    if (!matched) {
      return {
        ...tpl,
        availableQty: 0,
        conditionStatus: tpl.minCount === null ? 'ready' : 'incomplete',
        notes: '',
      };
    }
    return {
      ...tpl,
      availableQty: matched.availableQty,
      conditionStatus: matched.conditionStatus,
      notes: matched.notes,
    };
  });
}

export function parseEquipmentSheetRows(
  eqRows: string[][],
  vehicles: AmbulanceVehicle[],
  pulledAt = new Date().toLocaleString('th-TH'),
  historyByRecordId?: Map<string, Map<string, ParsedHistoryItemEntry>>
): { records: EquipmentInspectionRecord[]; exactIds: string[] } {
  const equipmentInspections: EquipmentInspectionRecord[] = [];
  const exactIds: string[] = [];
  if (!Array.isArray(eqRows) || eqRows.length === 0) {
    return { records: equipmentInspections, exactIds };
  }

  const defaultDate = getDefaultThaiDateParts();
  const defaultRequiredTotal = EQUIPMENT_TEMPLATE_ITEMS.filter((i) => i.minCount !== null).length;

  for (let idx = 0; idx < eqRows.length; idx++) {
    const r = eqRows[idx];
    if (r && r[0] && r[2]) {
      const id = (r[10] || '').trim() || `eq-insp-sheet-${idx + 1}`;
      const teamLabel = r[2].trim();
      const team = teamLabel.includes('2') ? 'team_2' : 'team_1';
      const statusText = (r[5] || '').trim();
      const fallbackStatus: EquipmentInspectionRecord['overallStatus'] =
        statusText.includes('ชำรุด') || statusText.includes('เร่งด่วน')
          ? 'critical'
          : statusText.includes('ไม่ครบ')
          ? 'incomplete'
          : 'ready';

      const passCol = String(r[6] || '').trim().replace(/^'/, '');
      const passMatch = passCol.match(/^(\d+)\s*\/\s*(\d+)$/);
      const fallbackPassed = passMatch ? Number(passMatch[1]) : defaultRequiredTotal;
      const fallbackTotal = passMatch ? Number(passMatch[2]) : defaultRequiredTotal;

      const vehParts = (r[3] || '').split('/').map((s) => s.trim());
      const vehicleCode = vehParts[0] && vehParts[0] !== '-' ? vehParts[0] : undefined;
      const plateNumber = vehParts[1] ? normalizePlateNumber(vehParts[1]) : undefined;
      const matchedVeh = vehicleCode
        ? vehicles.find((v) => v.code === vehicleCode || (plateNumber && v.plateNumber === plateNumber))
        : undefined;
      const dateFormatted = r[0].trim();
      const dateMatch = dateFormatted.match(/(\d+)\s+([^\s]+)\s+(\d+)/);

      const exactParsed = parseSerializedEquipmentItems(r[11] || '');
      const historyItemMap = historyByRecordId?.get(id);
      let items: EquipmentCheckItem[];
      let summaryNotes: string;
      let requiredPassedCount = fallbackPassed;
      let requiredTotalCount = fallbackTotal;
      let overallStatus = fallbackStatus;

      if (exactParsed) {
        items = exactParsed.items;
        summaryNotes = exactParsed.summaryNotes;
        const computed = computeEquipmentMetricsFromItems(items);
        requiredPassedCount = computed.requiredPassedCount;
        requiredTotalCount = computed.requiredTotalCount;
        overallStatus = computed.overallStatus;
        exactIds.push(id);
      } else if (historyItemMap && historyItemMap.size > 0) {
        items = hydrateItemsFromHistoryMap(historyItemMap);
        const legacyNotes = reconstructLegacyEquipmentItems(r[8] || '', fallbackPassed, fallbackStatus);
        summaryNotes = legacyNotes.summaryNotes;
        const computed = computeEquipmentMetricsFromItems(items);
        requiredPassedCount = computed.requiredPassedCount;
        requiredTotalCount = computed.requiredTotalCount;
        overallStatus = computed.overallStatus;
        exactIds.push(id);
      } else {
        const legacyParsed = reconstructLegacyEquipmentItems(r[8] || '', fallbackPassed, fallbackStatus);
        items = legacyParsed.items;
        summaryNotes = legacyParsed.summaryNotes;
      }

      equipmentInspections.push({
        id,
        organizationName: (r[1] || '').trim() || ORGANIZATION_NAME,
        team,
        teamLabel,
        inspectDay: dateMatch ? dateMatch[1] : defaultDate.day,
        inspectMonth: dateMatch ? dateMatch[2] : defaultDate.month,
        inspectYear: dateMatch ? dateMatch[3] : defaultDate.year,
        inspectDateFormatted: dateFormatted,
        vehicleId: matchedVeh?.id,
        vehicleCode,
        plateNumber,
        inspectorName: (r[4] || '').trim() || 'เจ้าหน้าที่',
        inspectorRole: 'staff',
        items,
        requiredPassedCount,
        requiredTotalCount,
        overallStatus,
        summaryNotes,
        uploadTimestamp: (r[9] || '').trim() || pulledAt,
        createdAt: parseEquipmentCreatedAt(id, idx),
        googleSheetsSyncStatus: 'synced',
      });
    }
  }

  equipmentInspections.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { records: equipmentInspections, exactIds };
}

/**
 * Lightweight pull of Tab 7 (ตรวจความพร้อมอุปกรณ์_BLS) + Tab 10 (ประวัติจำนวนอุปกรณ์_BLS)
 * so multi-device saves can safely merge with latest cloud records without overwriting other devices.
 */
export async function pullEquipmentInspectionsFromSheet(
  spreadsheetId: string,
  accessToken = '',
  vehicles: AmbulanceVehicle[] = []
): Promise<{ records: EquipmentInspectionRecord[]; exactIds: string[] }> {
  let eqRows: string[][] = [];
  let eqHistoryRows: string[][] = [];

  if (accessToken) {
    const [eqRes, histRes] = await Promise.all([
      fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
          EQUIPMENT_SHEET_TITLE
        )}!A2:L500`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      ),
      fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
          EQUIPMENT_HISTORY_SHEET_TITLE
        )}!A2:O5000`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      ).catch(() => null),
    ]);
    if (!eqRes.ok) {
      throw new Error(`ไม่สามารถดึงข้อมูลอุปกรณ์จาก Google Sheets ได้ (${eqRes.status})`);
    }
    const eqData = await eqRes.json();
    eqRows = Array.isArray(eqData.values) ? eqData.values : [];
    if (histRes && histRes.ok) {
      const histData = await histRes.json();
      eqHistoryRows = Array.isArray(histData.values) ? histData.values : [];
    }
  } else if (getActiveAppsScriptUrl()) {
    const batchRes = await callAppsScriptBridge<{ ok: boolean; tabs: Record<string, string[][]> }>(
      'readAllTabs',
      {
        spreadsheetId,
        sheetTitles: [EQUIPMENT_SHEET_TITLE, EQUIPMENT_HISTORY_SHEET_TITLE],
      }
    );
    eqRows = Array.isArray(batchRes?.tabs?.[EQUIPMENT_SHEET_TITLE])
      ? batchRes.tabs[EQUIPMENT_SHEET_TITLE]
      : [];
    eqHistoryRows = Array.isArray(batchRes?.tabs?.[EQUIPMENT_HISTORY_SHEET_TITLE])
      ? batchRes.tabs[EQUIPMENT_HISTORY_SHEET_TITLE]
      : [];
  } else {
    [eqRows, eqHistoryRows] = await Promise.all([
      readSheetValuesWithoutLogin(spreadsheetId, EQUIPMENT_SHEET_TITLE, 'A2:L500'),
      readSheetValuesWithoutLogin(spreadsheetId, EQUIPMENT_HISTORY_SHEET_TITLE, 'A2:O5000'),
    ]);
  }

  const historyMap = parseEquipmentHistoryMap(eqHistoryRows);
  return parseEquipmentSheetRows(eqRows, vehicles, undefined, historyMap);
}

/**
 * Format all items of equipment inspections into itemized daily history rows (Tab 10: ประวัติจำนวนอุปกรณ์_BLS)
 */
export function formatEquipmentHistoryRows(
  records: EquipmentInspectionRecord[]
): (string | number)[][] {
  const rows: (string | number)[][] = [];
  for (const record of records) {
    const vehLabel = record.vehicleCode
      ? `${record.vehicleCode}${record.plateNumber ? ` / ${record.plateNumber}` : ''}`
      : '-';
    for (const item of record.items || []) {
      const statusLabel =
        item.conditionStatus === 'damaged'
          ? 'ชำรุด'
          : item.conditionStatus === 'incomplete' ||
            (item.minCount !== null && item.availableQty < item.minCount)
          ? 'ไม่ครบ'
          : 'พร้อม';
      rows.push([
        record.inspectDateFormatted,
        record.teamLabel,
        vehLabel,
        record.inspectorName,
        item.categoryTitle,
        item.itemCode,
        item.name,
        item.minRequirementLabel,
        item.availableQty,
        item.unit,
        statusLabel,
        item.notes || '-',
        record.uploadTimestamp,
        record.id,
        item.id,
      ]);
    }
  }
  return rows;
}

/**
 * Format equipment readiness inspection record for sheet (Tab 7: ตรวจความพร้อมอุปกรณ์_BLS)
 */
export function formatEquipmentRecordForSheet(
  record: EquipmentInspectionRecord,
  escapeTextForBridge = false
): (string | number)[] {
  const statusLabel =
    record.overallStatus === 'ready'
      ? 'พร้อมปฏิบัติการ (ครบเกณฑ์)'
      : record.overallStatus === 'incomplete'
      ? 'อุปกรณ์ไม่ครบตามเกณฑ์'
      : 'พบอุปกรณ์ชำรุด/เร่งด่วน';

  const issues = record.items.filter(
    (item) =>
      item.conditionStatus === 'damaged' ||
      item.conditionStatus === 'incomplete' ||
      (item.minCount !== null && item.availableQty < item.minCount)
  );

  const issueDetails = issues
    .map((i) => {
      const stateText =
        i.conditionStatus === 'damaged'
          ? 'ชำรุด'
          : `มี ${i.availableQty}/${i.minRequirementLabel}`;
      return `${i.itemCode} ${i.name} (${stateText}${i.notes ? `: ${i.notes}` : ''})`;
    })
    .join(' | ');

  const notesCombined = [issueDetails, record.summaryNotes].filter(Boolean).join(' --- ');
  const vehLabel = record.vehicleCode
    ? `${record.vehicleCode}${record.plateNumber ? ` / ${record.plateNumber}` : ''}`
    : '-';

  const passRatioText = `${record.requiredPassedCount}/${record.requiredTotalCount}`;

  return [
    record.inspectDateFormatted,
    record.organizationName,
    record.teamLabel,
    vehLabel,
    record.inspectorName,
    statusLabel,
    escapeTextForBridge ? `'${passRatioText}` : passRatioText,
    issues.length,
    notesCombined || 'ครบถ้วนสมบูรณ์ทุกรายการ',
    record.uploadTimestamp,
    record.id,
    serializeEquipmentItemsForSheet(record),
  ];
}

export async function syncEquipmentHistoryToSheet(
  spreadsheetId: string,
  records: EquipmentInspectionRecord[],
  accessToken: string
): Promise<void> {
  const historyRows = formatEquipmentHistoryRows(records);

  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: EQUIPMENT_HISTORY_SHEET_TITLE,
      headers: EQUIPMENT_HISTORY_HEADERS,
      rows: historyRows,
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    EQUIPMENT_HISTORY_SHEET_TITLE
  )}!A2:O5000:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const allRows = [EQUIPMENT_HISTORY_HEADERS, ...historyRows];
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    EQUIPMENT_HISTORY_SHEET_TITLE
  )}!A1:O${allRows.length}?valueInputOption=RAW`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: allRows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการอัปเดตประวัติจำนวนอุปกรณ์รายวันลง Google Sheets (${response.status})`
    );
  }
}

export async function appendEquipmentInspectionToSheet(
  spreadsheetId: string,
  record: EquipmentInspectionRecord,
  accessToken: string
): Promise<{ success: boolean }> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: EQUIPMENT_SHEET_TITLE,
      headers: EQUIPMENT_HEADERS,
      row: formatEquipmentRecordForSheet(record, true),
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const rowValues = formatEquipmentRecordForSheet(record, false);
  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    EQUIPMENT_SHEET_TITLE
  )}!A:L:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกตรวจอุปกรณ์ลง Google Sheets (${response.status})`);
  }

  // Also append itemized daily quantities to Tab 10 (best-effort)
  const itemRows = formatEquipmentHistoryRows([record]);
  if (itemRows.length > 0) {
    const appendHistUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      EQUIPMENT_HISTORY_SHEET_TITLE
    )}!A:O:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    await fetch(appendHistUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: itemRows }),
    }).catch(console.warn);
  }

  return { success: true };
}

export async function syncEquipmentInspectionsToSheet(
  spreadsheetId: string,
  records: EquipmentInspectionRecord[],
  accessToken: string
): Promise<void> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await Promise.all([
      callAppsScriptBridge('syncTab', {
        spreadsheetId,
        sheetTitle: EQUIPMENT_SHEET_TITLE,
        headers: EQUIPMENT_HEADERS,
        rows: records.map((r) => formatEquipmentRecordForSheet(r, true)),
      }),
      syncEquipmentHistoryToSheet(spreadsheetId, records, accessToken).catch(console.warn),
    ]);
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    EQUIPMENT_SHEET_TITLE
  )}!A2:L500:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const rows = [EQUIPMENT_HEADERS, ...records.map((r) => formatEquipmentRecordForSheet(r, false))];
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    EQUIPMENT_SHEET_TITLE
  )}!A1:L${rows.length}?valueInputOption=RAW`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการอัปเดตตารางตรวจอุปกรณ์ลง Google Sheets (${response.status})`);
  }

  // Also sync itemized daily history tab (Tab 10: ประวัติจำนวนอุปกรณ์_BLS)
  await syncEquipmentHistoryToSheet(spreadsheetId, records, accessToken).catch(console.warn);
}

/**
 * Format equipment requisition record for sheet (Tab 8: เบิกอุปกรณ์_BLS)
 */
export function formatRequisitionForSheet(record: EquipmentRequisitionRecord): (string | number)[] {
  const statusLabel =
    record.status === 'dispensed'
      ? 'จ่ายอุปกรณ์แล้ว'
      : record.status === 'approved'
      ? 'อนุมัติแล้ว (รอจ่าย)'
      : 'รออนุมัติ';

  const itemsText = record.items
    .map((i) => `${i.name} x${i.requestedQty} ${i.unit}`)
    .join(' | ');

  const vehLabel = record.vehicleCode
    ? `${record.vehicleCode}${record.plateNumber ? ` / ${record.plateNumber}` : ''}`
    : '-';

  return [
    record.requisitionNo,
    record.requestDateFormatted,
    record.organizationName,
    record.teamLabel,
    vehLabel,
    record.requesterName,
    record.totalItemTypes,
    record.totalQuantity,
    itemsText || '-',
    statusLabel,
    record.approvedBy || '-',
    record.purposeNotes || '-',
    record.uploadTimestamp,
    record.id,
  ];
}

export async function appendRequisitionToSheet(
  spreadsheetId: string,
  record: EquipmentRequisitionRecord,
  accessToken: string
): Promise<{ success: boolean }> {
  const rowValues = formatRequisitionForSheet(record);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: REQUISITION_SHEET_TITLE,
      headers: REQUISITION_HEADERS,
      row: rowValues,
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    REQUISITION_SHEET_TITLE
  )}!A:N:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการบันทึกใบเบิกอุปกรณ์ลง Google Sheets (${response.status})`);
  }

  return { success: true };
}

export async function syncRequisitionsToSheet(
  spreadsheetId: string,
  records: EquipmentRequisitionRecord[],
  accessToken: string
): Promise<void> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: REQUISITION_SHEET_TITLE,
      headers: REQUISITION_HEADERS,
      rows: records.map(formatRequisitionForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    REQUISITION_SHEET_TITLE
  )}!A2:N500:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (records.length === 0) return;

  const rows = records.map(formatRequisitionForSheet);
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    REQUISITION_SHEET_TITLE
  )}!A2:N${rows.length + 1}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `เกิดข้อผิดพลาดในการอัปเดตตารางเบิกอุปกรณ์ลง Google Sheets (${response.status})`);
  }
}

export function formatShiftSwapForSheet(record: ShiftSwapRecord): any[] {
  const statusLabel =
    record.status === 'approved'
      ? 'อนุญาต'
      : record.status === 'rejected'
      ? 'ไม่อนุญาต'
      : 'รอพิจารณา';

  return [
    record.swapNo,
    `${record.writeDay} ${record.writeMonth} ${record.writeYear}`,
    `${record.orderNumber || '-'}/${record.orderYear || '-'}`,
    `${record.orderMonth} ${record.orderBuddhistYear}`,
    record.requesterName,
    `${record.requesterPosition || 'คนงานทั่วไป'} / ${record.requesterOffice || 'ปลัด'}`,
    `${record.originalDay} ${record.originalMonth} ${record.originalYear}`,
    record.substituteName,
    `${record.substitutePosition || 'คนงานทั่วไป'} / ${record.substituteOffice || 'ปลัด'}`,
    `${record.swapDay} ${record.swapMonth} ${record.swapYear}`,
    record.reason || '-',
    statusLabel,
    record.approvedBy || '-',
    record.approvedAt || '-',
    record.uploadTimestamp,
    record.id,
    JSON.stringify(record),
  ];
}

export async function appendShiftSwapToSheet(
  spreadsheetId: string,
  record: ShiftSwapRecord,
  accessToken: string
): Promise<{ success: boolean }> {
  const rowValues = formatShiftSwapForSheet(record);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: SHIFT_SWAP_SHEET_TITLE,
      headers: SHIFT_SWAP_HEADERS,
      row: rowValues,
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    SHIFT_SWAP_SHEET_TITLE
  )}!A:Q:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการบันทึกแบบเปลี่ยนเวรลง Google Sheets (${response.status})`
    );
  }

  return { success: true };
}

export async function syncShiftSwapsToSheet(
  spreadsheetId: string,
  records: ShiftSwapRecord[],
  accessToken: string
): Promise<void> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: SHIFT_SWAP_SHEET_TITLE,
      headers: SHIFT_SWAP_HEADERS,
      rows: records.map(formatShiftSwapForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    SHIFT_SWAP_SHEET_TITLE
  )}!A2:Q500:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (records.length === 0) return;

  const rows = records.map(formatShiftSwapForSheet);
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    SHIFT_SWAP_SHEET_TITLE
  )}!A2:Q${rows.length + 1}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการอัปเดตตารางแบบเปลี่ยนเวรลง Google Sheets (${response.status})`
    );
  }
}

export interface PrintHistorySyncDataset {
  inspections: InspectionRecord[];
  equipmentInspections: EquipmentInspectionRecord[];
  equipmentRequisitions: EquipmentRequisitionRecord[];
  shiftSwaps?: ShiftSwapRecord[];
  damageRecords: VehicleDamageItem[];
  printedRecords: Record<string, PrintRecordMeta>;
}

/**
 * Build rows for Tab 11: ประวัติการพิมพ์รายงาน_BLS covering all printable records
 * with explicit status "พิมพ์แล้ว" or "ยังไม่พิมพ์".
 */
export function buildPrintHistoryRows(
  dataset: PrintHistorySyncDataset
): (string | number)[][] {
  const rows: (string | number)[][] = [];
  const seenIds = new Set<string>();
  const printedMap = dataset.printedRecords || {};

  const makeRow = (
    moduleLabel: string,
    title: string,
    createdDate: string,
    author: string,
    id: string
  ): (string | number)[] => {
    seenIds.add(id);
    const meta = printedMap[id];
    const isPrinted = Boolean(meta?.printed);
    return [
      moduleLabel,
      title,
      createdDate || '-',
      author || '-',
      isPrinted ? 'พิมพ์แล้ว' : 'ยังไม่พิมพ์',
      isPrinted && meta?.printedAt ? meta.printedAt : '-',
      isPrinted && meta?.printedBy ? meta.printedBy : '-',
      isPrinted ? Math.max(meta?.printCount || 1, 1) : 0,
      id,
    ];
  };

  for (const rec of dataset.inspections || []) {
    if (!rec?.id || seenIds.has(rec.id)) continue;
    rows.push(
      makeRow(
        'ตรวจสภาพรถกู้ชีพ BLS',
        `${rec.vehicleCode} (${normalizePlateNumber(rec.plateNumber)}) · ${rec.shiftLabel || rec.shift || ''}`.trim(),
        rec.uploadTimestamp || '-',
        rec.inspectorName || '-',
        rec.id
      )
    );
  }

  for (const rec of dataset.equipmentInspections || []) {
    if (!rec?.id || seenIds.has(rec.id)) continue;
    const vehInfo = rec.vehicleCode ? ` · ${rec.vehicleCode}` : '';
    rows.push(
      makeRow(
        'ตรวจความพร้อมอุปกรณ์ BLS',
        `${rec.teamLabel} · วันที่ ${rec.inspectDateFormatted}${vehInfo}`,
        rec.uploadTimestamp || rec.inspectDateFormatted || '-',
        rec.inspectorName || '-',
        rec.id
      )
    );
  }

  for (const rec of dataset.equipmentRequisitions || []) {
    if (!rec?.id || seenIds.has(rec.id)) continue;
    rows.push(
      makeRow(
        'เบิกอุปกรณ์และเวชภัณฑ์',
        `${rec.requisitionNo} · ${rec.teamLabel} (${rec.totalItemTypes} รายการ / ${rec.totalQuantity} หน่วย)`,
        rec.uploadTimestamp || rec.requestDateFormatted || '-',
        rec.requesterName || '-',
        rec.id
      )
    );
  }

  for (const rec of dataset.shiftSwaps || []) {
    if (!rec?.id || seenIds.has(rec.id)) continue;
    rows.push(
      makeRow(
        'แบบเปลี่ยนเวรปฏิบัติงาน',
        `${rec.swapNo} · ${rec.requesterName} → ${rec.substituteName} (เวร ${rec.originalDay} ${rec.originalMonth} → ${rec.swapDay} ${rec.swapMonth})`,
        rec.uploadTimestamp || `${rec.writeDay} ${rec.writeMonth} ${rec.writeYear}`,
        rec.requesterName || '-',
        rec.id
      )
    );
  }

  for (const item of dataset.damageRecords || []) {
    if (!item?.id || seenIds.has(item.id)) continue;
    rows.push(
      makeRow(
        'รอยรอบตัวรถ BLS',
        `${item.vehicleCode} (${normalizePlateNumber(item.plateNumber)}) · ${item.positionArea}`,
        item.createdAt || '-',
        item.inspectorName || '-',
        item.id
      )
    );
  }

  // Preserve any extra printed IDs that might not be in current local lists
  for (const [id, meta] of Object.entries(printedMap)) {
    if (!id || seenIds.has(id) || !meta?.printed) continue;
    rows.push([
      'รายงานอื่นๆ',
      id,
      '-',
      '-',
      'พิมพ์แล้ว',
      meta.printedAt || '-',
      meta.printedBy || '-',
      Math.max(meta.printCount || 1, 1),
      id,
    ]);
  }

  return rows;
}

/**
 * Mirror / Sync complete Print Status History (พิมพ์แล้ว / ยังไม่พิมพ์) to Tab 11 in Google Sheets.
 */
export async function syncPrintHistoryToSheet(
  spreadsheetId: string,
  dataset: PrintHistorySyncDataset,
  accessToken: string
): Promise<void> {
  const rows = buildPrintHistoryRows(dataset);

  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: PRINT_HISTORY_SHEET_TITLE,
      headers: PRINT_HISTORY_HEADERS,
      rows,
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    PRINT_HISTORY_SHEET_TITLE
  )}!A2:I2000:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (rows.length === 0) return;

  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    PRINT_HISTORY_SHEET_TITLE
  )}!A2:I${rows.length + 1}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการอัปเดตประวัติการพิมพ์ลง Google Sheets (${response.status})`
    );
  }
}

// ============================================
// สต๊อกอุปกรณ์และเวชภัณฑ์กู้ชีพ (Tabs 13 & 14)
// ============================================
function getStockStatusLabel(item: StockItemRecord): string {
  const qty = Number(item.currentQty) || 0;
  const min = Number(item.minQty) || 0;
  if (qty < 0) return 'ติดลบ (ขาดสต๊อก)';
  if (qty === 0) return 'หมดสต๊อก';
  if (qty <= min) return 'ใกล้หมด';
  return 'ปกติ';
}

function getStockMovementTypeLabel(type: StockMovementType): string {
  switch (type) {
    case 'in':
      return 'รับเข้าสต๊อก';
    case 'out':
      return 'เบิกจ่าย/ตัดสต๊อก';
    case 'requisition_dispense':
      return 'ตัดอัตโนมัติจากใบเบิก';
    case 'adjust':
    default:
      return 'ปรับยอดตรวจนับ';
  }
}

export function formatStockItemForSheet(item: StockItemRecord): any[] {
  return [
    item.code || '-',
    item.category || '-',
    item.name,
    item.unit || 'ชิ้น',
    Number(item.currentQty) || 0,
    Number(item.minQty) || 0,
    getStockStatusLabel(item),
    item.lotNumber || '-',
    item.expiryDate || '-',
    item.location || '-',
    item.notes || '-',
    item.updatedAt || '-',
    item.updatedBy || '-',
    item.id,
    JSON.stringify({
      id: item.id,
      code: item.code,
      category: item.category,
      name: item.name,
      unit: item.unit,
      currentQty: item.currentQty,
      minQty: item.minQty,
      lotNumber: item.lotNumber,
      expiryDate: item.expiryDate,
      location: item.location,
      notes: item.notes,
      isCustom: item.isCustom,
      updatedAt: item.updatedAt,
      updatedBy: item.updatedBy,
    }),
  ];
}

export async function syncStockItemsToSheet(
  spreadsheetId: string,
  items: StockItemRecord[],
  accessToken: string
): Promise<void> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: STOCK_ITEMS_SHEET_TITLE,
      headers: STOCK_ITEMS_HEADERS,
      rows: items.map(formatStockItemForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STOCK_ITEMS_SHEET_TITLE
  )}!A2:O500:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (items.length === 0) return;

  const rows = items.map(formatStockItemForSheet);
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STOCK_ITEMS_SHEET_TITLE
  )}!A2:O${rows.length + 1}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการอัปเดตตารางสต๊อกอุปกรณ์ลง Google Sheets (${response.status})`
    );
  }
}

export function formatStockMovementForSheet(record: StockMovementRecord): any[] {
  return [
    record.timestamp,
    getStockMovementTypeLabel(record.type),
    record.itemName,
    record.category || '-',
    record.qtyChange > 0 ? `+${record.qtyChange}` : `${record.qtyChange}`,
    record.unit || 'ชิ้น',
    record.qtyBefore,
    record.qtyAfter,
    record.refNo || '-',
    record.recipientOrSource || '-',
    record.note || '-',
    record.operatorName || '-',
    record.itemId,
    record.id,
    JSON.stringify({
      id: record.id,
      itemId: record.itemId,
      itemName: record.itemName,
      category: record.category,
      unit: record.unit,
      type: record.type,
      qtyChange: record.qtyChange,
      qtyBefore: record.qtyBefore,
      qtyAfter: record.qtyAfter,
      refNo: record.refNo,
      recipientOrSource: record.recipientOrSource,
      note: record.note,
      operatorName: record.operatorName,
      operatorRole: record.operatorRole,
      createdAt: record.createdAt,
      timestamp: record.timestamp,
    }),
  ];
}

export async function appendStockMovementToSheet(
  spreadsheetId: string,
  record: StockMovementRecord,
  accessToken: string
): Promise<{ success: boolean }> {
  const rowValues = formatStockMovementForSheet(record);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('appendRow', {
      spreadsheetId,
      sheetTitle: STOCK_MOVEMENTS_SHEET_TITLE,
      headers: STOCK_MOVEMENTS_HEADERS,
      row: rowValues,
    });
    return { success: true };
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STOCK_MOVEMENTS_SHEET_TITLE
  )}!A:O:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการบันทึกประวัติรับ-จ่ายสต๊อกลง Google Sheets (${response.status})`
    );
  }

  return { success: true };
}

export async function syncStockMovementsToSheet(
  spreadsheetId: string,
  records: StockMovementRecord[],
  accessToken: string
): Promise<void> {
  const trimmed = records.slice(0, 1000);
  if (!accessToken && getActiveAppsScriptUrl()) {
    await callAppsScriptBridge('syncTab', {
      spreadsheetId,
      sheetTitle: STOCK_MOVEMENTS_SHEET_TITLE,
      headers: STOCK_MOVEMENTS_HEADERS,
      rows: trimmed.map(formatStockMovementForSheet),
    });
    return;
  }

  await ensureAllSpreadsheetTabs(spreadsheetId, accessToken);

  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STOCK_MOVEMENTS_SHEET_TITLE
  )}!A2:O1000:clear`;

  await fetch(clearUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (trimmed.length === 0) return;

  const rows = trimmed.map(formatStockMovementForSheet);
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
    STOCK_MOVEMENTS_SHEET_TITLE
  )}!A2:O${rows.length + 1}?valueInputOption=USER_ENTERED`;

  const response = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error?.message ||
        `เกิดข้อผิดพลาดในการอัปเดตประวัติรับ-จ่ายสต๊อกลง Google Sheets (${response.status})`
    );
  }
}



