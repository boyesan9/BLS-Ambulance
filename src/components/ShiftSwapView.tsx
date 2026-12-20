import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PrintRecordMeta,
  ShiftSwapRecord,
  ShiftSwapStatus,
  UserProfile,
} from '../types';
import {
  THAI_MONTHS,
  getDefaultThaiDateParts,
} from '../data/equipmentChecklist';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileText,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
  AlertCircle,
} from 'lucide-react';

interface ShiftSwapViewProps {
  currentUser: UserProfile;
  staffList: UserProfile[];
  records: ShiftSwapRecord[];
  onSaveRecord: (record: ShiftSwapRecord) => void | Promise<void>;
  onUpdateStatus: (id: string, status: ShiftSwapStatus) => void | Promise<void>;
  onDeleteRecord: (id: string) => void | Promise<void>;
  isSubmitting?: boolean;
  printedRecords?: Record<string, PrintRecordMeta>;
  onMarkPrinted?: (recordIds: string[], targetLabel?: string) => void;
}

const DEFAULT_WRITTEN_LOCATION = 'สำนักงานองค์การบริหารส่วนตำบลหงษ์เจริญ';

const TH_SARABUN_IT9_FONT =
  "'TH Sarabun IT๙', 'TH Sarabun IT9', 'THSarabunIT9', 'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', sans-serif";

const THAI_DIGIT_MAP = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const toThaiDigits = (value?: string | number | null): string =>
  String(value ?? '').replace(/[0-9]/g, (d) => THAI_DIGIT_MAP[Number(d)]);

const getSafeShiftSwapPdfFilename = (rec: ShiftSwapRecord) =>
  `แบบเปลี่ยนเวรปฏิบัติงาน_${rec.swapNo}_${rec.requesterName}_${rec.writeDay}-${rec.writeMonth}-${rec.writeYear}`
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

export function buildShiftSwapPrintTabUrl(rec: ShiftSwapRecord): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(rec));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${baseUrl}?printShiftSwap=${encodeURIComponent(rec.id)}#swap=${b64}`;
  } catch {
    return `${baseUrl}?printShiftSwap=${encodeURIComponent(rec.id)}`;
  }
}

export function decodeShiftSwapFromCurrentUrl(
  storedRecords: ShiftSwapRecord[]
): ShiftSwapRecord | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const swapId = params.get('printShiftSwap');
    if (!swapId) return null;

    const hash = window.location.hash || '';
    const match = hash.match(/swap=([A-Za-z0-9\-_]+)/);
    if (match && match[1]) {
      const padded = match[1].replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (parsed && typeof parsed === 'object' && parsed.requesterName) {
        return parsed as ShiftSwapRecord;
      }
    }

    return storedRecords.find((r) => r.id === swapId) || null;
  } catch {
    return null;
  }
}

const FillSlot: React.FC<{
  children?: React.ReactNode;
  minWidth: number;
  isBlank?: boolean;
}> = ({ children, minWidth, isBlank = false }) => (
  <span
    style={{
      textIndent: 0,
      minWidth: `${minWidth}px`,
      fontSize: '16pt',
      lineHeight: 'inherit',
    }}
    className="relative inline-block px-1.5 text-center align-baseline"
  >
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-0 right-0 border-b border-dotted border-slate-900"
      style={{ bottom: '0.22em' }}
    />
    <span className={`relative ${isBlank ? 'text-transparent select-none' : 'text-black'}`}>
      {isBlank ? '\u00A0' : children}
    </span>
  </span>
);

const SignatureDotsRow: React.FC<{ prefix: string; suffix?: string }> = ({
  prefix,
  suffix = '',
}) => (
  <div className="flex w-full items-baseline whitespace-nowrap" style={{ fontSize: '16pt' }}>
    <span className="shrink-0">{prefix}</span>
    <span
      aria-hidden="true"
      className="mx-0.5 flex-1 border-b border-dotted border-slate-900"
      style={{ transform: 'translateY(-0.22em)' }}
    />
    {suffix && <span className="shrink-0">{suffix}</span>}
  </div>
);

const ShiftSwapA4Content: React.FC<{ record: ShiftSwapRecord }> = ({ record }) => (
  <div
    className="mx-auto max-w-[740px] space-y-2.5 text-black bg-white"
    style={{ fontFamily: TH_SARABUN_IT9_FONT, fontSize: '16pt', lineHeight: 1.5 }}
  >
    {/* Official Centered Title */}
    <div className="text-center mb-3" style={{ fontSize: '16pt', lineHeight: 1.4 }}>
      <h2 className="font-bold" style={{ fontSize: '16pt' }}>
        แบบเปลี่ยนเวรปฏิบัติงาน
      </h2>
      <p className="font-normal" style={{ fontSize: '16pt' }}>
        การปฏิบัติงานการแพทย์ฉุกเฉินองค์การบริหารส่วนตำบลหงษ์เจริญ
      </p>
    </div>

    {/* Written Location & Date (Official Right-Aligned Block) */}
    <div className="flex flex-col items-end pt-1 space-y-1" style={{ fontSize: '16pt' }}>
      <p>เขียนที่ {toThaiDigits(record.writtenAtLocation || DEFAULT_WRITTEN_LOCATION)}</p>
      <p className="pr-2 whitespace-nowrap">
        วันที่{' '}
        <FillSlot minWidth={56} isBlank={!record.writeDay}>
          {toThaiDigits(record.writeDay)}
        </FillSlot>{' '}
        เดือน{' '}
        <FillSlot minWidth={128} isBlank={!record.writeMonth}>
          {toThaiDigits(record.writeMonth)}
        </FillSlot>{' '}
        พ.ศ.{' '}
        <FillSlot minWidth={64} isBlank={!record.writeYear}>
          {toThaiDigits(record.writeYear)}
        </FillSlot>
      </p>
    </div>

    {/* Salutation */}
    <div className="pt-1 pb-0.5" style={{ fontSize: '16pt' }}>
      <p>เรียน&nbsp;&nbsp;&nbsp;นายกองค์การบริหารส่วนตำบลหงษ์เจริญ</p>
    </div>

    {/* Official Body Paragraphs (2.5 cm indent, 16pt all, values centered in dotted slots) */}
    <div className="space-y-1 text-justify" style={{ fontSize: '16pt', lineHeight: 1.5 }}>
      <p style={{ textIndent: '72px' }}>
        ตามคำสั่งองค์การบริหารส่วนตำบลหงษ์เจริญที่{' '}
        <FillSlot minWidth={64} isBlank={!record.orderNumber}>
          {toThaiDigits(record.orderNumber)}
        </FillSlot>{' '}
        /{' '}
        <FillSlot minWidth={64} isBlank={!record.orderYear}>
          {toThaiDigits(record.orderYear)}
        </FillSlot>{' '}
        เรื่อง ให้พนักงานจ้างอยู่เวรเพื่อปฏิบัติงานการแพทย์ฉุกเฉิน ประจำเดือน{' '}
        <FillSlot minWidth={130} isBlank={!record.orderMonth}>
          {toThaiDigits(record.orderMonth)}
        </FillSlot>{' '}
        พ.ศ.{' '}
        <FillSlot minWidth={64} isBlank={!record.orderBuddhistYear}>
          {toThaiDigits(record.orderBuddhistYear)}
        </FillSlot>{' '}
        นั้น
      </p>

      <p style={{ textIndent: '72px' }}>
        ข้าพเจ้า{' '}
        <FillSlot minWidth={205} isBlank={!record.requesterName}>
          {toThaiDigits(record.requesterName)}
        </FillSlot>{' '}
        ตำแหน่ง{' '}
        <FillSlot minWidth={115}>คนงานทั่วไป</FillSlot>{' '}
        สำนัก{' '}
        <FillSlot minWidth={56}>ปลัด</FillSlot>{' '}
        มีคำสั่งอยู่เวรในวันที่{' '}
        <FillSlot minWidth={52} isBlank={!record.originalDay}>
          {toThaiDigits(record.originalDay)}
        </FillSlot>{' '}
        เดือน{' '}
        <FillSlot minWidth={120} isBlank={!record.originalMonth}>
          {toThaiDigits(record.originalMonth)}
        </FillSlot>{' '}
        พ.ศ.{' '}
        <FillSlot minWidth={60} isBlank={!record.originalYear}>
          {toThaiDigits(record.originalYear)}
        </FillSlot>
      </p>

      <p style={{ textIndent: 0 }}>
        เนื่องจากข้าพเจ้ามีเหตุจำเป็นไม่สามารถอยู่เวรเพื่อปฏิบัติงานการแพทย์ฉุกเฉินตามคำสั่งองค์การบริหารส่วนตำบลหงษ์เจริญได้ จึงขอเปลี่ยนเวรเป็น{' '}
        <FillSlot minWidth={205} isBlank={!record.substituteName}>
          {toThaiDigits(record.substituteName)}
        </FillSlot>{' '}
        ตำแหน่ง{' '}
        <FillSlot minWidth={115}>คนงานทั่วไป</FillSlot>{' '}
        สำนัก{' '}
        <FillSlot minWidth={56}>ปลัด</FillSlot>{' '}
        อยู่เวรเพื่อปฏิบัติงานการแพทย์ฉุกเฉินในวันที่{' '}
        <FillSlot minWidth={52} isBlank={!record.swapDay}>
          {toThaiDigits(record.swapDay)}
        </FillSlot>{' '}
        เดือน{' '}
        <FillSlot minWidth={120} isBlank={!record.swapMonth}>
          {toThaiDigits(record.swapMonth)}
        </FillSlot>{' '}
        พ.ศ.{' '}
        <FillSlot minWidth={60} isBlank={!record.swapYear}>
          {toThaiDigits(record.swapYear)}
        </FillSlot>{' '}
        แทน และข้าพเจ้า จะมาปฏิบัติงานแทนในวันที่{' '}
        <FillSlot minWidth={56} isBlank={!record.requesterReturnDay}>
          {toThaiDigits(record.requesterReturnDay)}
        </FillSlot>{' '}
        เดือน{' '}
        <FillSlot minWidth={124} isBlank={!record.requesterReturnMonth}>
          {toThaiDigits(record.requesterReturnMonth)}
        </FillSlot>{' '}
        พ.ศ.{' '}
        <FillSlot minWidth={60} isBlank={!record.requesterReturnYear}>
          {toThaiDigits(record.requesterReturnYear)}
        </FillSlot>
      </p>

      <p style={{ textIndent: '72px' }}>จึงเรียนมาเพื่อโปรดพิจารณา</p>
    </div>

    {/* Official Signature Block */}
    <div className="flex flex-col items-end gap-4 pt-5 pr-2" style={{ fontSize: '16pt' }}>
      <div className="w-[360px] max-w-full text-center leading-[1.4]">
        <SignatureDotsRow prefix="(ลงชื่อ)" suffix="ผู้ขอเปลี่ยนเวร" />
        <p className="mt-0.5 whitespace-nowrap">
          ({' '}
          <FillSlot minWidth={210} isBlank={!record.requesterName}>
            {toThaiDigits(record.requesterName)}
          </FillSlot>{' '}
          )
        </p>
      </div>
      <div className="w-[360px] max-w-full text-center leading-[1.4]">
        <SignatureDotsRow prefix="(ลงชื่อ)" suffix="ผู้ยินยอมเปลี่ยนเวร" />
        <p className="mt-0.5 whitespace-nowrap">
          ({' '}
          <FillSlot minWidth={210} isBlank={!record.substituteName}>
            {toThaiDigits(record.substituteName)}
          </FillSlot>{' '}
          )
        </p>
      </div>
    </div>

    <hr className="border-t border-slate-900 my-5" />

    {/* Bottom 3-Column Approval Box (16pt TH Sarabun IT๙ throughout) */}
    <div className="overflow-x-auto">
      <table
        className="w-full min-w-[600px] border-collapse border border-slate-900 table-fixed"
        style={{ fontSize: '16pt', lineHeight: 1.32 }}
      >
        <tbody>
          <tr>
            <td className="border border-slate-900 px-2.5 py-2 align-top">
              <div className="min-h-[46px]">ได้พิจารณาแล้วสมควรอนุญาต</div>
              <div className="text-center mt-2">
                <SignatureDotsRow prefix="ลงชื่อ" />
                <p>(นายวสันต์ วรรณเผือก)</p>
                <p className="text-[19.3333px]">เจ้าพนักงานป้องกันและบรรเทาสาธารณภัย</p>
              </div>
            </td>
            <td className="border border-slate-900 px-2.5 py-2 align-top">
              <div className="min-h-[46px]">
                เห็นควร{' '}
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-middle text-[11pt] font-bold leading-none" />{' '}
                อนุญาต{' '}
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-middle text-[11pt] font-bold leading-none" />{' '}
                ไม่อนุญาต
              </div>
              <div className="text-center mt-2">
                <SignatureDotsRow prefix="ลงชื่อ" />
                <p>(นางสาวอภิญญา จินาห้อง)</p>
                <p>หัวหน้าสำนักปลัด</p>
              </div>
            </td>
            <td className="border border-slate-900 px-2.5 py-2 align-top">
              <div className="min-h-[46px]">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-middle text-[11pt] font-bold leading-none" />{' '}
                อนุญาต{' '}
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-middle text-[11pt] font-bold leading-none" />{' '}
                ไม่อนุญาต
              </div>
              <div className="text-center mt-2">
                <SignatureDotsRow prefix="ลงชื่อ" />
                <p>(นายนิยม สังข์เอียด)</p>
                <p className="text-[20.3333px]">นายกองค์การบริหารส่วนตำบลหงษ์เจริญ</p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
);

export const ShiftSwapPrintStandalonePage: React.FC<{ record: ShiftSwapRecord }> = ({
  record,
}) => {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = getSafeShiftSwapPdfFilename(record);
    document.body.classList.add('shift-swap-printing');

    let cancelled = false;
    const autoPrint = async () => {
      try {
        if ((document as any).fonts?.ready) {
          await Promise.race([
            (document as any).fonts.ready,
            new Promise((res) => setTimeout(res, 1000)),
          ]);
        }
      } catch {
        // ignore font wait errors
      }
      if (!cancelled) {
        setTimeout(() => {
          if (!cancelled) {
            window.focus();
            window.print();
          }
        }, 120);
      }
    };
    void autoPrint();

    return () => {
      cancelled = true;
      document.title = prevTitle;
      document.body.classList.remove('shift-swap-printing');
    };
  }, [record]);

  return (
    <div className="min-h-screen bg-slate-100 pb-12">
      <div className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900 px-4 py-3 text-white shadow-md">
        <div className="mx-auto flex max-w-[794px] flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">
              แบบเปลี่ยนเวรปฏิบัติงาน ({record.swapNo}) · พร้อมพิมพ์ A4
            </p>
            <p className="text-[11px] text-slate-300">
              หากหน้าต่างพิมพ์ไม่เปิดอัตโนมัติ กรุณากดปุ่ม &ldquo;สั่งพิมพ์ / บันทึกเป็น .PDF&rdquo; ด้านขวา
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              document.title = getSafeShiftSwapPdfFilename(record);
              window.focus();
              window.print();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 active:scale-95 transition-all"
          >
            <Printer className="h-4 w-4" />
            <span>สั่งพิมพ์ / บันทึกเป็น .PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-[794px] rounded-md bg-white p-8 sm:p-14 shadow-lg">
        <ShiftSwapA4Content record={record} />
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div id="shift-swap-print-portal" className="hidden">
            <ShiftSwapA4Content record={record} />
          </div>,
          document.body
        )}
    </div>
  );
};

export const ShiftSwapView: React.FC<ShiftSwapViewProps> = ({
  currentUser,
  staffList,
  records,
  onSaveRecord,
  onUpdateStatus,
  onDeleteRecord,
  isSubmitting = false,
  printedRecords = {},
  onMarkPrinted,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isExecutive = currentUser.role === 'executive';
  const isStaff = currentUser.role === 'staff';
  const defaultDate = useMemo(() => getDefaultThaiDateParts(), []);

  const [activeTab, setActiveTab] = useState<'create' | 'history'>(() =>
    isExecutive ? 'history' : 'create'
  );

  React.useEffect(() => {
    if (isExecutive && activeTab !== 'history') {
      setActiveTab('history');
    }
  }, [isExecutive, activeTab]);

  // Form states matching Scan2026-12-18_074645_b0ba45b2.jpg
  const [writtenAtLocation, setWrittenAtLocation] = useState(DEFAULT_WRITTEN_LOCATION);
  const [writeDay, setWriteDay] = useState(defaultDate.day);
  const [writeMonth, setWriteMonth] = useState(defaultDate.month);
  const [writeYear, setWriteYear] = useState(defaultDate.year);

  const [orderNumber, setOrderNumber] = useState('');
  const [orderYear, setOrderYear] = useState(defaultDate.year);
  const [orderMonth, setOrderMonth] = useState(defaultDate.month);
  const [orderBuddhistYear, setOrderBuddhistYear] = useState(defaultDate.year);

  const [requesterName, setRequesterName] = useState(currentUser.name || '');
  const [requesterPosition, setRequesterPosition] = useState('คนงานทั่วไป');
  const [requesterOffice, setRequesterOffice] = useState('ปลัด');
  const [originalDay, setOriginalDay] = useState(defaultDate.day);
  const [originalMonth, setOriginalMonth] = useState(defaultDate.month);
  const [originalYear, setOriginalYear] = useState(defaultDate.year);
  const [requesterReturnDay, setRequesterReturnDay] = useState(defaultDate.day);
  const [requesterReturnMonth, setRequesterReturnMonth] = useState(defaultDate.month);
  const [requesterReturnYear, setRequesterReturnYear] = useState(defaultDate.year);

  const [substituteName, setSubstituteName] = useState('');
  const [substitutePosition, setSubstitutePosition] = useState('คนงานทั่วไป');
  const [substituteOffice, setSubstituteOffice] = useState('ปลัด');
  const [swapDay, setSwapDay] = useState(defaultDate.day);
  const [swapMonth, setSwapMonth] = useState(defaultDate.month);
  const [swapYear, setSwapYear] = useState(defaultDate.year);

  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // History & Modal states
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | ShiftSwapStatus>('all');
  const [printRecord, setPrintRecord] = useState<ShiftSwapRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShiftSwapRecord | null>(null);
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);

  useEffect(() => {
    if (printRecord) {
      document.body.classList.add('shift-swap-printing');
    } else {
      document.body.classList.remove('shift-swap-printing');
      setPrintBlockedHint(false);
    }
    return () => {
      document.body.classList.remove('shift-swap-printing');
    };
  }, [printRecord]);

  // Sync requester name when currentUser changes for staff
  React.useEffect(() => {
    if (isStaff && currentUser.name) {
      setRequesterName(currentUser.name);
    }
  }, [isStaff, currentUser.name]);

  const activeStaffOptions = useMemo(() => {
    const namesSeen = new Set<string>();
    const list: UserProfile[] = [];
    for (const s of staffList) {
      const cleanName = (s.name || '').trim();
      if (!cleanName || namesSeen.has(cleanName)) continue;
      namesSeen.add(cleanName);
      list.push(s);
    }
    return list;
  }, [staffList]);

  const handleSelectRequesterStaff = (staffId: string) => {
    const found = activeStaffOptions.find((s) => s.id === staffId);
    if (!found) return;
    setRequesterName(found.name);
    setRequesterPosition('คนงานทั่วไป');
    setRequesterOffice('ปลัด');
    setFormError(null);
  };

  const handleSelectSubstituteStaff = (staffId: string) => {
    const found = activeStaffOptions.find((s) => s.id === staffId);
    if (!found) return;
    setSubstituteName(found.name);
    setSubstitutePosition('คนงานทั่วไป');
    setSubstituteOffice('ปลัด');
    setFormError(null);
  };

  const handleResetForm = () => {
    const nowDate = getDefaultThaiDateParts();
    setWrittenAtLocation(DEFAULT_WRITTEN_LOCATION);
    setWriteDay(nowDate.day);
    setWriteMonth(nowDate.month);
    setWriteYear(nowDate.year);
    setOrderNumber('');
    setOrderYear(nowDate.year);
    setOrderMonth(nowDate.month);
    setOrderBuddhistYear(nowDate.year);
    setRequesterName(currentUser.name || '');
    setRequesterPosition('คนงานทั่วไป');
    setRequesterOffice('ปลัด');
    setOriginalDay(nowDate.day);
    setOriginalMonth(nowDate.month);
    setOriginalYear(nowDate.year);
    setRequesterReturnDay(nowDate.day);
    setRequesterReturnMonth(nowDate.month);
    setRequesterReturnYear(nowDate.year);
    setSubstituteName('');
    setSubstitutePosition('คนงานทั่วไป');
    setSubstituteOffice('ปลัด');
    setSwapDay(nowDate.day);
    setSwapMonth(nowDate.month);
    setSwapYear(nowDate.year);
    setReason('');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRequester = requesterName.trim();
    const cleanSubstitute = substituteName.trim();
    if (!cleanRequester) {
      setFormError('กรุณาระบุชื่อผู้ขอเปลี่ยนเวร (ข้าพเจ้า)');
      return;
    }
    if (!cleanSubstitute) {
      setFormError('กรุณาระบุชื่อผู้ยินยอมเปลี่ยนเวรแทน');
      return;
    }
    if (cleanRequester === cleanSubstitute) {
      setFormError('ผู้ขอเปลี่ยนเวรและผู้ยินยอมเปลี่ยนเวรแทนต้องไม่ใช่บุคคลเดียวกัน');
      return;
    }

    const dayStr = writeDay.trim() || defaultDate.day;
    const monthStr = writeMonth || defaultDate.month;
    const yearStr = writeYear.trim() || defaultDate.year;
    const dayNum = parseInt(dayStr, 10);
    const dayPadded = String(Number.isNaN(dayNum) ? new Date().getDate() : dayNum).padStart(2, '0');
    const monthIdx = THAI_MONTHS.indexOf(monthStr);
    const monthPadded = String(monthIdx >= 0 ? monthIdx + 1 : new Date().getMonth() + 1).padStart(2, '0');
    const yearShort = yearStr.replace(/\D/g, '').slice(-2).padStart(2, '0');
    const dateSuffix = `${dayPadded}${monthPadded}${yearShort}`;
    const sameDateSeqs = records
      .filter((r) => r.swapNo.endsWith(`-${dateSuffix}`))
      .map((r) => parseInt(r.swapNo.replace('SWP-', '').split('-')[0], 10))
      .filter((n) => !Number.isNaN(n) && n > 0);
    const nextSeq = sameDateSeqs.length > 0 ? Math.max(...sameDateSeqs) + 1 : 1;
    const swapNo = `SWP-${String(nextSeq).padStart(3, '0')}-${dateSuffix}`;

    const newRecord: ShiftSwapRecord = {
      id: `swap-${Date.now()}`,
      swapNo,
      writtenAtLocation: writtenAtLocation.trim() || DEFAULT_WRITTEN_LOCATION,
      writeDay: dayStr,
      writeMonth: monthStr,
      writeYear: yearStr,
      orderNumber: orderNumber.trim(),
      orderYear: orderYear.trim() || defaultDate.year,
      orderMonth: orderMonth || defaultDate.month,
      orderBuddhistYear: orderBuddhistYear.trim() || defaultDate.year,
      requesterName: cleanRequester,
      requesterPosition: requesterPosition.trim() || 'คนงานทั่วไป',
      requesterOffice: requesterOffice.trim() || 'ปลัด',
      originalDay: originalDay.trim() || dayStr,
      originalMonth: originalMonth || monthStr,
      originalYear: originalYear.trim() || yearStr,
      substituteName: cleanSubstitute,
      substitutePosition: substitutePosition.trim() || 'คนงานทั่วไป',
      substituteOffice: substituteOffice.trim() || 'ปลัด',
      swapDay: swapDay.trim() || dayStr,
      swapMonth: swapMonth || monthStr,
      swapYear: swapYear.trim() || yearStr,
      requesterReturnDay: requesterReturnDay.trim(),
      requesterReturnMonth: requesterReturnDay.trim() ? requesterReturnMonth || monthStr : '',
      requesterReturnYear: requesterReturnDay.trim() ? requesterReturnYear.trim() || yearStr : '',
      reason: reason.trim(),
      status: 'pending',
      createdAt: Date.now(),
      uploadTimestamp: new Date().toLocaleString('th-TH'),
      googleSheetsSyncStatus: 'pending',
    };

    await onSaveRecord(newRecord);
    handleResetForm();
    setActiveTab('history');
  };

  const filteredRecords = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (historyStatusFilter !== 'all' && rec.status !== historyStatusFilter) return false;
      if (q) {
        const hay = `${rec.swapNo} ${rec.requesterName} ${rec.substituteName} ${rec.orderNumber} ${rec.orderMonth} ${rec.originalDay} ${rec.originalMonth} ${rec.swapDay} ${rec.swapMonth} ${rec.requesterReturnDay || ''} ${rec.requesterReturnMonth || ''} ${rec.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, historyStatusFilter, historySearch]);

  const counts = useMemo(() => {
    return {
      total: records.length,
      pending: records.filter((r) => r.status === 'pending').length,
      approved: records.filter((r) => r.status === 'approved').length,
      rejected: records.filter((r) => r.status === 'rejected').length,
    };
  }, [records]);

  const handlePrintDirect = (rec: ShiftSwapRecord) => {
    onMarkPrinted?.([rec.id], `${rec.swapNo} · ${rec.requesterName} → ${rec.substituteName}`);
    const previousTitle = document.title;
    let beforePrintTriggered = false;
    const onBeforePrint = () => {
      beforePrintTriggered = true;
    };
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', restoreTitle);
    document.body.classList.add('shift-swap-printing');
    document.title = getSafeShiftSwapPdfFilename(rec);

    const startedAt = performance.now();
    try {
      window.focus();
      window.print();
      const elapsed = performance.now() - startedAt;

      if (!beforePrintTriggered && elapsed < 40) {
        restoreTitle();
        const printUrl = buildShiftSwapPrintTabUrl(rec);
        const anchor = document.createElement('a');
        anchor.href = printUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);

        setPrintBlockedHint(true);
        setPrintStatus('กำลังเปิดหน้าต่างพิมพ์ในแท็บใหม่ให้โดยอัตโนมัติ (ไม่ต้องโหลดไฟล์)');
        setTimeout(() => setPrintStatus(null), 5000);
      } else {
        setPrintBlockedHint(false);
        setPrintStatus('เปิดหน้าต่างพิมพ์ / บันทึกเป็น .PDF แล้ว');
        setTimeout(() => {
          restoreTitle();
          setPrintStatus(null);
        }, 4000);
      }
    } catch {
      restoreTitle();
      const printUrl = buildShiftSwapPrintTabUrl(rec);
      const anchor = document.createElement('a');
      anchor.href = printUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setPrintBlockedHint(true);
      setPrintStatus('เปิดหน้าต่างพิมพ์ในแท็บใหม่แล้ว');
    }
  };

  const getStatusBadge = (status: ShiftSwapStatus) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>อนุญาตแล้ว</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-xl bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-800 dark:bg-red-950/60 dark:text-red-300">
          <XCircle className="h-3.5 w-3.5" />
          <span>ไม่อนุญาต</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <Clock className="h-3.5 w-3.5" />
        <span>รอพิจารณา</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
            <ArrowLeftRight className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              แบบเปลี่ยนเวรปฏิบัติงาน (การแพทย์ฉุกเฉิน อบต.หงษ์เจริญ)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              บันทึกคำขอเปลี่ยนเวรปฏิบัติงานการแพทย์ฉุกเฉิน พร้อมพิมพ์แบบฟอร์มราชการ A4 และติดตามสถานะการอนุญาต
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-850 self-start md:self-auto">
          {!isExecutive && (
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                activeTab === 'create'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>ยื่นแบบเปลี่ยนเวร</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>ประวัติ &amp; พิมพ์ ({records.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Create Shift Swap Form */}
      {activeTab === 'create' && !isExecutive && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Header & Order Reference */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  ข้อมูลหัวเอกสาร &amp; อ้างอิงคำสั่งอยู่เวร
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetForm}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                <span>ล้างข้อมูล</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  เขียนที่
                </label>
                <input
                  type="text"
                  value={writtenAtLocation}
                  onChange={(e) => setWrittenAtLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  วันที่เขียนแบบฟอร์ม (วันที่ / เดือน / พ.ศ.)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={writeDay}
                    onChange={(e) => setWriteDay(e.target.value)}
                    placeholder="วันที่"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                  <select
                    value={writeMonth}
                    onChange={(e) => setWriteMonth(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  >
                    {THAI_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={writeYear}
                    onChange={(e) => setWriteYear(e.target.value)}
                    placeholder="พ.ศ."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-900/40 dark:bg-indigo-950/20 space-y-3">
              <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                ตามคำสั่งองค์การบริหารส่วนตำบลหงษ์เจริญ (เรื่อง ให้พนักงานจ้างอยู่เวรเพื่อปฏิบัติงานการแพทย์ฉุกเฉิน)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    คำสั่งที่
                  </label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="เช่น 415"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    / ปีคำสั่ง
                  </label>
                  <input
                    type="text"
                    value={orderYear}
                    onChange={(e) => setOrderYear(e.target.value)}
                    placeholder={defaultDate.year}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ประจำเดือน
                  </label>
                  <select
                    value={orderMonth}
                    onChange={(e) => setOrderMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {THAI_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    พ.ศ.
                  </label>
                  <input
                    type="text"
                    value={orderBuddhistYear}
                    onChange={(e) => setOrderBuddhistYear(e.target.value)}
                    placeholder={defaultDate.year}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Requester & Substitute Two-Column Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left Card: Requester */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      1. ข้อมูลผู้ขอเปลี่ยนเวร (ข้าพเจ้า)
                    </h3>
                    <p className="text-[11px] text-slate-400">ผู้ที่มีคำสั่งอยู่เวรเดิมแต่ติดเหตุจำเป็น</p>
                  </div>
                </div>
              </div>

              {isAdmin && activeStaffOptions.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    เลือกด่วนจากรายชื่อเจ้าหน้าที่
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleSelectRequesterStaff(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-slate-200"
                  >
                    <option value="">-- เลือกรายชื่อเจ้าหน้าที่ (หรือพิมพ์เองด้านล่าง) --</option>
                    {activeStaffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.position || 'เจ้าหน้าที่'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ชื่อ-นามสกุล (ข้าพเจ้า) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={requesterName}
                  readOnly={isStaff}
                  onChange={(e) => {
                    setRequesterName(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="ระบุชื่อ-นามสกุลผู้ขอเปลี่ยนเวร"
                  className={`w-full rounded-xl border px-3 py-2.5 text-xs font-semibold focus:outline-none ${
                    isStaff
                      ? 'border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200 cursor-not-allowed'
                      : 'border-slate-200 bg-white text-slate-900 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                  }`}
                />
                {isStaff && (
                  <p className="mt-1 text-[10.5px] text-sky-600 dark:text-sky-400">
                    ใช้ชื่อตามบัญชีเจ้าหน้าที่ที่เข้าสู่ระบบอัตโนมัติ
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ตำแหน่ง
                  </label>
                  <input
                    type="text"
                    value={requesterPosition}
                    onChange={(e) => setRequesterPosition(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สำนัก
                  </label>
                  <input
                    type="text"
                    value={requesterOffice}
                    onChange={(e) => setRequesterOffice(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  มีคำสั่งอยู่เวรในวันที่ / เดือน / พ.ศ.
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={originalDay}
                    onChange={(e) => setOriginalDay(e.target.value)}
                    placeholder="วันที่"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                  <select
                    value={originalMonth}
                    onChange={(e) => setOriginalMonth(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  >
                    {THAI_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={originalYear}
                    onChange={(e) => setOriginalYear(e.target.value)}
                    placeholder="พ.ศ."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  และข้าพเจ้า จะมาปฏิบัติงานแทนในวันที่ / เดือน / พ.ศ.
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={requesterReturnDay}
                    onChange={(e) => setRequesterReturnDay(e.target.value)}
                    placeholder="วันที่ (เว้นว่างได้)"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                  <select
                    value={requesterReturnMonth}
                    onChange={(e) => setRequesterReturnMonth(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  >
                    {THAI_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={requesterReturnYear}
                    onChange={(e) => setRequesterReturnYear(e.target.value)}
                    placeholder="พ.ศ."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Right Card: Substitute */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      2. ข้อมูลผู้ยินยอมเปลี่ยนเวรแทน
                    </h3>
                    <p className="text-[11px] text-slate-400">ผู้ที่จะมาปฏิบัติหน้าที่อยู่เวรแทน</p>
                  </div>
                </div>
              </div>

              {activeStaffOptions.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    เลือกจากรายชื่อเจ้าหน้าที่ในระบบ
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleSelectSubstituteStaff(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-slate-200"
                  >
                    <option value="">-- เลือกผู้ยินยอมเปลี่ยนเวร (หรือพิมพ์ชื่อด้านล่าง) --</option>
                    {activeStaffOptions
                      .filter((s) => s.name !== requesterName.trim())
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.position || 'เจ้าหน้าที่'})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ชื่อ-นามสกุล ผู้ยินยอมเปลี่ยนเวร <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={substituteName}
                  onChange={(e) => {
                    setSubstituteName(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="ระบุชื่อ-นามสกุลผู้ที่มาอยู่เวรแทน"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ตำแหน่ง
                  </label>
                  <input
                    type="text"
                    value={substitutePosition}
                    onChange={(e) => setSubstitutePosition(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สำนัก
                  </label>
                  <input
                    type="text"
                    value={substituteOffice}
                    onChange={(e) => setSubstituteOffice(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  อยู่เวรเพื่อปฏิบัติงานแทนในวันที่ / เดือน / พ.ศ.
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={swapDay}
                    onChange={(e) => setSwapDay(e.target.value)}
                    placeholder="วันที่"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                  <select
                    value={swapMonth}
                    onChange={(e) => setSwapMonth(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  >
                    {THAI_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={swapYear}
                    onChange={(e) => setSwapYear(e.target.value)}
                    placeholder="พ.ศ."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-center text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Optional Reason & Submit */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                หมายเหตุ / เหตุผลความจำเป็นเพิ่มเติม (แสดงในประวัติและ Google Sheets, ไม่แทรกข้อความในแบบฟอร์มราชการ)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="เช่น ติดภารกิจราชการ / ลากิจส่วนตัว / ป่วย (ไม่บังคับกรอก)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                เมื่อบันทึกแล้ว สามารถดูตัวอย่างแบบฟอร์ม A4 และพิมพ์หรือบันทึกเป็น .PDF ได้ทันที
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500 active:scale-95 transition-all disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>{isSubmitting ? 'กำลังบันทึกและซิงค์...' : 'บันทึกแบบเปลี่ยนเวรปฏิบัติงาน'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: History & Print */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Summary Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-semibold text-slate-400">แบบฟอร์มทั้งหมด</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {counts.total}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">รอพิจารณา</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-amber-600 dark:text-amber-400">
                {counts.pending}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 shadow-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">อนุญาตแล้ว</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {counts.approved}
              </p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5 shadow-xs dark:border-red-900/50 dark:bg-red-950/20">
              <p className="text-[11px] font-semibold text-red-700 dark:text-red-300">ไม่อนุญาต</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-red-600 dark:text-red-400">
                {counts.rejected}
              </p>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร, ชื่อผู้ขอเปลี่ยนเวร, ผู้มาอยู่เวรแทน, เลขคำสั่ง..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-850 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'pending', label: 'รอพิจารณา' },
                  { id: 'approved', label: 'อนุญาตแล้ว' },
                  { id: 'rejected', label: 'ไม่อนุญาต' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryStatusFilter(f.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    historyStatusFilter === f.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Records List */}
          {filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <ArrowLeftRight className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                ยังไม่มีประวัติแบบเปลี่ยนเวรปฏิบัติงาน
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {!isExecutive
                  ? 'กดปุ่ม "ยื่นแบบเปลี่ยนเวร" ด้านบนเพื่อสร้างแบบฟอร์มเปลี่ยนเวรใหม่'
                  : 'เมื่อเจ้าหน้าที่ยื่นแบบเปลี่ยนเวร รายการทั้งหมดจะปรากฏที่นี่'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((rec) => {
                const printMeta = printedRecords[rec.id];
                return (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition-all hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-extrabold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {rec.swapNo}
                          </span>
                          {getStatusBadge(rec.status)}
                          {printMeta?.printed ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              title={`พิมพ์แล้วเมื่อ ${printMeta.printedAt}${printMeta.printedBy ? ` โดย ${printMeta.printedBy}` : ''} (${printMeta.printCount} ครั้ง)`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>พิมพ์แล้ว</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              <span>ยังไม่พิมพ์</span>
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">
                            เขียนวันที่ {rec.writeDay} {rec.writeMonth} พ.ศ. {rec.writeYear}
                            {rec.orderNumber ? ` · คำสั่งที่ ${rec.orderNumber}/${rec.orderYear}` : ''}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-850">
                            <p className="text-[10.5px] font-bold text-sky-600 dark:text-sky-400">
                              ผู้ขอเปลี่ยนเวร
                            </p>
                            <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                              {rec.requesterName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              ตำแหน่ง {rec.requesterPosition || 'คนงานทั่วไป'} · สำนัก {rec.requesterOffice || 'ปลัด'}
                            </p>
                            <p className="mt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              เวรเดิม: วันที่ {rec.originalDay} {rec.originalMonth} พ.ศ. {rec.originalYear}
                            </p>
                            {rec.requesterReturnDay && (
                              <p className="mt-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                มาปฏิบัติงานแทน: วันที่ {rec.requesterReturnDay} {rec.requesterReturnMonth} พ.ศ. {rec.requesterReturnYear}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/10">
                            <p className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                              ผู้ยินยอมเปลี่ยนเวรแทน
                            </p>
                            <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                              {rec.substituteName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              ตำแหน่ง {rec.substitutePosition || 'คนงานทั่วไป'} · สำนัก {rec.substituteOffice || 'ปลัด'}
                            </p>
                            <p className="mt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              อยู่เวรแทน: วันที่ {rec.swapDay} {rec.swapMonth} พ.ศ. {rec.swapYear}
                            </p>
                          </div>
                        </div>

                        {rec.reason && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold">หมายเหตุ:</span> {rec.reason}
                          </p>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPrintRecord(rec)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs active:scale-95 transition-all ${
                            printMeta?.printed
                              ? 'bg-emerald-600 hover:bg-emerald-500'
                              : 'bg-indigo-600 hover:bg-indigo-500'
                          }`}
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>
                            {printMeta?.printed
                              ? 'พิมพ์แล้ว (ดู/พิมพ์ซ้ำ .PDF)'
                              : 'ดูแบบฟอร์ม / พิมพ์ .PDF'}
                          </span>
                        </button>

                        {isAdmin && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {rec.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(rec.id, 'approved')}
                                className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>อนุญาต</span>
                              </button>
                            )}
                            {rec.status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(rec.id, 'rejected')}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>ไม่อนุญาต</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                              title="ลบรายการ"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Printable Official Form Preview Modal (A4 matching Scan2026-12-18_074645_b0ba45b2.jpg) */}
      {printRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6 backdrop-blur-sm overflow-y-auto">
          <div className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50 dark:border-slate-800 dark:bg-slate-850">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  <FileDown className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      พิมพ์ / บันทึกเป็น .PDF แบบเปลี่ยนเวรปฏิบัติงาน ({printRecord.swapNo})
                    </h3>
                    {printedRecords[printRecord.id]?.printed && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>พิมพ์แล้ว</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    รูปแบบราชการ A4 ตามแบบฟอร์ม อบต.หงษ์เจริญ · เลือกปลายทาง &ldquo;บันทึกเป็น PDF (Save as PDF)&rdquo;
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {printStatus && !printBlockedHint && (
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {printStatus}
                  </span>
                )}
                <a
                  href={buildShiftSwapPrintTabUrl(printRecord)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    onMarkPrinted?.(
                      [printRecord.id],
                      `${printRecord.swapNo} · ${printRecord.requesterName} → ${printRecord.substituteName}`
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-xs active:scale-95 transition-all ${
                    printBlockedHint
                      ? 'border-indigo-500 bg-indigo-600 text-white hover:bg-indigo-500'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>เปิดหน้าพิมพ์ (แท็บใหม่)</span>
                </a>
                <button
                  type="button"
                  onClick={() => handlePrintDirect(printRecord)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm active:scale-95 transition-all ${
                    printedRecords[printRecord.id]?.printed
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-indigo-600 hover:bg-indigo-500'
                  }`}
                >
                  <Printer className="h-4 w-4" />
                  <span>
                    {printedRecords[printRecord.id]?.printed
                      ? 'พิมพ์อีกครั้ง / .PDF'
                      : 'พิมพ์ / บันทึกเป็น .PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintRecord(null)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {printBlockedHint && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200 bg-indigo-50 px-6 py-3 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    หน้าต่างพรีวิวนี้จำกัดคำสั่งพิมพ์โดยตรง ระบบเปิดหน้าพิมพ์ในแท็บใหม่ให้แล้ว (หากแท็บไม่เปิดอัตโนมัติ ให้กด <strong>&ldquo;เปิดหน้าพิมพ์ (แท็บใหม่)&rdquo;</strong> ด้านบนเพื่อพิมพ์ได้ทันทีโดยไม่ต้องโหลด)
                  </span>
                </div>
              </div>
            )}

            {/* Official A4 Paper Visual Preview (TH Sarabun IT๙ 16pt) */}
            <div
              className="max-h-[78vh] overflow-y-auto p-6 sm:p-10 bg-white text-slate-950"
              style={{ fontFamily: TH_SARABUN_IT9_FONT }}
            >
              <ShiftSwapA4Content record={printRecord} />
            </div>
          </div>
        </div>
      )}

      {printRecord &&
        typeof document !== 'undefined' &&
        createPortal(
          <div id="shift-swap-print-portal" className="hidden">
            <ShiftSwapA4Content record={printRecord} />
          </div>,
          document.body
        )}

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="ยืนยันการลบแบบเปลี่ยนเวร"
        message="ต้องการลบประวัติแบบเปลี่ยนเวรปฏิบัติงานรายการนี้ออกจากระบบใช่หรือไม่?"
        itemName={
          deleteTarget
            ? `${deleteTarget.swapNo} · ${deleteTarget.requesterName} → ${deleteTarget.substituteName}`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteRecord(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
