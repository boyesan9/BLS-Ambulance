import {
  GoogleDriveLinks,
  InspectionRecord,
  VehicleDamageItem,
  FuelLogRecord,
  MasterDatabasePayload,
  AmbulanceVehicle,
} from '../types';
import {
  callAppsScriptBridge,
  getActiveAppsScriptUrl,
  getActiveDriveFolderId,
  getActiveImageDriveFolderId,
} from './googleBridge';
import {
  DEFAULT_IMAGE_DRIVE_FOLDER_URL,
  normalizePlateNumber,
  toDisplayableDriveImageUrl,
} from './storage';

const driveFolderCache = new Map<string, { folderId: string; folderUrl: string }>();
const masterDbFileIdCache = new Map<string, string>();

// Convert base64 data URL to Blob
export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const isBase64 = parts[0].includes(';base64');
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  if (isBase64) {
    const byteString = atob(parts[1]);
    const arrayBuffer = new ArrayBuffer(byteString.length);
    const uint8Array = new Uint8Array(arrayBuffer);
    for (let i = 0; i < byteString.length; i++) {
      uint8Array[i] = byteString.charCodeAt(i);
    }
    return {
      blob: new Blob([uint8Array], { type: mimeType }),
      mimeType,
    };
  } else {
    const decoded = decodeURIComponent(parts[1]);
    return {
      blob: new Blob([decoded], { type: mimeType }),
      mimeType,
    };
  }
}

export function formatGoogleApiError(
  rawMessage: string,
  serviceLabel = 'Google API'
): { message: string; activationUrl?: string; isApiDisabled: boolean } {
  const normalized = (rawMessage || '').trim();
  const lower = normalized.toLowerCase();

  if (
    lower === 'failed to fetch' ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('err_network')
  ) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        isApiDisabled: false,
        message: `ไม่สามารถเชื่อมต่ออินเทอร์เน็ตเพื่อซิงค์ ${serviceLabel} ได้ (อุปกรณ์ออฟไลน์)`,
      };
    }
    return {
      isApiDisabled: false,
      message: `เชื่อมต่อ ${serviceLabel} ไม่สำเร็จ (Failed to fetch) — กรุณาตรวจสอบอินเทอร์เน็ต, การตั้งค่า Apps Script (/exec แบบ "ทุกคน / Anyone") หรือกด "ทดสอบ" ในเมนูเชื่อมต่อ Google Sheets`,
    };
  }

  const urlMatch = normalized.match(/https:\/\/console\.(?:developers|cloud)\.google\.com\/apis\/api\/[^\s)]+/);
  const projectMatch = normalized.match(/project\s+(\d+)/i);
  const isDisabled =
    normalized.includes('has not been used in project') ||
    normalized.includes('it is disabled') ||
    normalized.includes('SERVICE_DISABLED');

  if (isDisabled) {
    const projectInfo = projectMatch ? ` (โปรเจกต์ ${projectMatch[1]})` : '';
    return {
      isApiDisabled: true,
      activationUrl: urlMatch?.[0],
      message: `ยังไม่ได้เปิดใช้งาน ${serviceLabel}${projectInfo} ใน Google Cloud Console — กรุณาเปิดลิงก์เพื่อกด Enable API แล้วรอ 1-2 นาทีแล้วลองใหม่`,
    };
  }

  return {
    isApiDisabled: false,
    activationUrl: urlMatch?.[0],
    message: normalized,
  };
}

// Find or create inspection media subfolder inside the ImageBLS Google Drive folder
export async function getOrCreateInspectionFolder(
  accessToken: string,
  folderName = 'BLS_Ambulance_Inspections_Media',
  parentFolderId = getActiveImageDriveFolderId()
): Promise<{ folderId: string; folderUrl: string }> {
  if (!accessToken) {
    return {
      folderId: parentFolderId,
      folderUrl: parentFolderId
        ? `https://drive.google.com/drive/folders/${parentFolderId}`
        : DEFAULT_IMAGE_DRIVE_FOLDER_URL,
    };
  }

  const cacheKey = `${parentFolderId || 'root'}::${folderName}`;
  const cachedFolder = driveFolderCache.get(cacheKey);
  if (cachedFolder) {
    return cachedFolder;
  }

  // Search for existing folder inside configured parent folder first
  const parentClause = parentFolderId ? ` and '${parentFolderId}' in parents` : '';
  const query = `name = '${folderName}'${parentClause} and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchRes.ok) {
    const data = await searchRes.json();
    if (data.files && data.files.length > 0) {
      const resolved = {
        folderId: data.files[0].id,
        folderUrl: data.files[0].webViewLink || `https://drive.google.com/drive/folders/${data.files[0].id}`,
      };
      driveFolderCache.set(cacheKey, resolved);
      return resolved;
    }
  } else if (searchRes.status === 401 || searchRes.status === 403) {
    const err = await searchRes.json().catch(() => ({}));
    throw new Error(err.error?.message || `ไม่สามารถเข้าถึง Google Drive ได้ (${searchRes.status})`);
  }

  // Create new folder inside configured parent folder
  const bodyPayload: Record<string, any> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId) {
    bodyPayload.parents = [parentFolderId];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || 'ไม่สามารถสร้างโฟลเดอร์ใน Google Drive ได้');
  }

  const folderData = await createRes.json();
  const created = {
    folderId: folderData.id,
    folderUrl: folderData.webViewLink || `https://drive.google.com/drive/folders/${folderData.id}`,
  };
  driveFolderCache.set(cacheKey, created);
  return created;
}

// Upload a single file to Google Drive using multipart upload (or Apps Script Bridge when no OAuth token)
export async function uploadFileToDrive(
  accessToken: string,
  fileName: string,
  dataUrl: string,
  folderId?: string,
  appsScriptSubfolderName?: string
): Promise<{ fileId: string; webViewLink: string; folderId?: string; folderUrl?: string }> {
  if (!accessToken && getActiveAppsScriptUrl()) {
    const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const imageRootId = folderId || getActiveImageDriveFolderId();
    const res = await callAppsScriptBridge<{
      ok: boolean;
      fileId: string;
      webViewLink: string;
      folderId?: string;
      folderUrl?: string;
    }>('uploadFile', {
      driveFolderId: imageRootId,
      imageDriveFolderId: imageRootId,
      folderName: appsScriptSubfolderName || '',
      fileName,
      mimeType,
      base64Data,
    });
    return {
      fileId: res.fileId,
      webViewLink: res.webViewLink,
      folderId: res.folderId,
      folderUrl: res.folderUrl,
    };
  }

  const { blob, mimeType } = dataUrlToBlob(dataUrl);

  const metadata: Record<string, any> = {
    name: fileName,
    mimeType,
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadataBlob = new Blob([
    delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      `Content-Type: ${mimeType}\r\n\r\n`,
  ]);

  const body = new Blob([metadataBlob, blob, new Blob([closeDelimiter])]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!uploadRes.ok) {
    const err = await uploadRes.json().catch(() => ({}));
    throw new Error(err.error?.message || `เกิดข้อผิดพลาดในการอัปโหลดไฟล์ ${fileName} ไปยัง Google Drive`);
  }

  const result = await uploadRes.json();

  // Fire-and-forget public read permission so historical inspection photos display on any device without blocking upload latency
  fetch(`https://www.googleapis.com/drive/v3/files/${result.id}/permissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  }).catch((permErr) => {
    console.warn('Could not set anyone reader permission on Drive file:', permErr);
  });

  return {
    fileId: result.id,
    webViewLink: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`,
  };
}

// Upload all media (4-side photos and attached document) for an inspection record
export async function uploadInspectionMediaToDrive(
  accessToken: string,
  record: InspectionRecord
): Promise<GoogleDriveLinks> {
  const { folderId, folderUrl } = await getOrCreateInspectionFolder(accessToken);
  const links: GoogleDriveLinks = {
    ...(record.driveLinks || {}),
    folderId: record.driveLinks?.folderId || folderId,
    folderUrl: record.driveLinks?.folderUrl || folderUrl,
  };

  const safeCode = record.vehicleCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = record.id.slice(-6);

  // Upload all 4 side photos and optional document attachment IN PARALLEL for maximum speed
  const photoKeys: Array<keyof typeof record.photos> = ['front', 'rear', 'left', 'right'];
  let attemptedUploads = 0;
  let succeededUploads = 0;
  let lastError: any = null;

  const uploadTasks: Promise<void>[] = [];

  for (const key of photoKeys) {
    const photoDataUrl = record.photos[key];
    if (
      photoDataUrl &&
      photoDataUrl.startsWith('data:') &&
      !photoDataUrl.startsWith('data:image/svg+xml')
    ) {
      attemptedUploads += 1;
      const fileName = `${safeCode}_${key.toUpperCase()}_${safeId}.jpg`;
      uploadTasks.push(
        uploadFileToDrive(
          accessToken,
          fileName,
          photoDataUrl,
          folderId,
          'BLS_Ambulance_Inspections_Media'
        )
          .then((uploaded) => {
            succeededUploads += 1;
            if (uploaded.folderUrl) links.folderUrl = uploaded.folderUrl;
            if (uploaded.folderId) links.folderId = uploaded.folderId;
            if (key === 'front') links.frontPhotoUrl = uploaded.webViewLink;
            if (key === 'rear') links.rearPhotoUrl = uploaded.webViewLink;
            if (key === 'left') links.leftPhotoUrl = uploaded.webViewLink;
            if (key === 'right') links.rightPhotoUrl = uploaded.webViewLink;
          })
          .catch((e) => {
            lastError = e;
            console.warn(`Failed to upload ${key} photo to Google Drive`, e);
          })
      );
    }
  }

  if (
    record.documentAttachment &&
    record.documentAttachment.dataUrl &&
    record.documentAttachment.dataUrl.startsWith('data:')
  ) {
    const docName = `${safeCode}_DOC_${record.documentAttachment.name}`;
    uploadTasks.push(
      uploadFileToDrive(
        accessToken,
        docName,
        record.documentAttachment.dataUrl,
        folderId,
        'BLS_Ambulance_Inspections_Media'
      )
        .then((uploadedDoc) => {
          if (uploadedDoc.folderUrl) links.folderUrl = uploadedDoc.folderUrl;
          if (uploadedDoc.folderId) links.folderId = uploadedDoc.folderId;
          links.documentUrl = uploadedDoc.webViewLink;
        })
        .catch((e) => {
          console.warn('Failed to upload document attachment to Google Drive', e);
        })
    );
  }

  if (uploadTasks.length > 0) {
    await Promise.all(uploadTasks);
  }

  if (attemptedUploads > 0 && succeededUploads === 0 && lastError) {
    throw lastError;
  }

  return links;
}

// Upload damage photos (main and additional) to Google Drive IN PARALLEL
export async function uploadDamagePhotosToDrive(
  accessToken: string,
  item: VehicleDamageItem
): Promise<{ drivePhotoUrl?: string; driveAdditionalPhotoUrls: string[]; driveFolderUrl: string }> {
  const { folderId, folderUrl } = await getOrCreateInspectionFolder(accessToken, 'BLS_Vehicle_Damage_Media');
  const safeCode = (item.vehicleCode || 'BLS').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safePos = (item.positionArea || 'POS').replace(/[\\/:*?"<>|]/g, '_');
  const safeId = item.id.slice(-6);

  let drivePhotoUrl: string | undefined;
  let uploadError: any = null;
  let resolvedFolderUrl = folderUrl;

  const additionalSlots: Array<string | undefined> = new Array(item.additionalPhotos?.length || 0);
  const uploadTasks: Promise<void>[] = [];

  // 1. Main photo task
  if (item.photoUrl && item.photoUrl.startsWith('data:')) {
    const fileName = `${safeCode}_DAMAGE_${safePos}_${safeId}_MAIN.jpg`;
    uploadTasks.push(
      uploadFileToDrive(
        accessToken,
        fileName,
        item.photoUrl,
        folderId,
        'BLS_Vehicle_Damage_Media'
      )
        .then((uploaded) => {
          drivePhotoUrl = uploaded.webViewLink;
          if (uploaded.folderUrl) resolvedFolderUrl = uploaded.folderUrl;
        })
        .catch((e: any) => {
          console.warn('Failed to upload main damage photo to Google Drive:', e);
          uploadError = e;
        })
    );
  }

  // 2. Additional photos tasks
  if (item.additionalPhotos && item.additionalPhotos.length > 0) {
    item.additionalPhotos.forEach((pUrl, i) => {
      if (pUrl && pUrl.startsWith('data:')) {
        const fileName = `${safeCode}_DAMAGE_${safePos}_${safeId}_SUB${i + 1}.jpg`;
        uploadTasks.push(
          uploadFileToDrive(
            accessToken,
            fileName,
            pUrl,
            folderId,
            'BLS_Vehicle_Damage_Media'
          )
            .then((uploaded) => {
              additionalSlots[i] = uploaded.webViewLink;
              if (uploaded.folderUrl) resolvedFolderUrl = uploaded.folderUrl;
            })
            .catch((e: any) => {
              console.warn(`Failed to upload sub-damage photo ${i + 1} to Google Drive:`, e);
              if (!uploadError) uploadError = e;
            })
        );
      }
    });
  }

  if (uploadTasks.length > 0) {
    await Promise.all(uploadTasks);
  }

  const driveAdditionalPhotoUrls = additionalSlots.filter((u): u is string => Boolean(u));

  if (!drivePhotoUrl && uploadError) {
    throw new Error(`ไม่สามารถอัปโหลดภาพรอยตัวรถไปยัง Google Drive ได้: ${uploadError.message || uploadError}`);
  }

  return {
    drivePhotoUrl,
    driveAdditionalPhotoUrls,
    driveFolderUrl: resolvedFolderUrl,
  };
}

// Upload fuel log receipt / slip to Google Drive
export async function uploadFuelReceiptToDrive(
  accessToken: string,
  log: FuelLogRecord
): Promise<{ receiptDriveUrl?: string; driveFolderUrl: string }> {
  const { folderId, folderUrl } = await getOrCreateInspectionFolder(accessToken, 'BLS_Fuel_Receipts_Media');
  const safeCode = (log.vehicleCode || 'BLS').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = log.id.slice(-6);

  let receiptDriveUrl: string | undefined;
  let resolvedFolderUrl = folderUrl;
  if (log.receiptPhotoUrl && log.receiptPhotoUrl.startsWith('data:')) {
    const fileName = `${safeCode}_FUEL_RECEIPT_${safeId}.jpg`;
    try {
      const uploaded = await uploadFileToDrive(
        accessToken,
        fileName,
        log.receiptPhotoUrl,
        folderId,
        'BLS_Fuel_Receipts_Media'
      );
      receiptDriveUrl = uploaded.webViewLink;
      if (uploaded.folderUrl) resolvedFolderUrl = uploaded.folderUrl;
    } catch (e: any) {
      console.warn('Failed to upload fuel slip to Google Drive:', e);
      throw new Error(`ไม่สามารถอัปโหลดสลิปค่าน้ำมันไปยัง Google Drive ได้: ${e.message || e}`);
    }
  }

  return {
    receiptDriveUrl,
    driveFolderUrl: resolvedFolderUrl,
  };
}

// Upload Fleet Vehicle Photo to Google Drive
export async function uploadVehiclePhotoToDrive(
  accessToken: string,
  vehicle: AmbulanceVehicle
): Promise<{ drivePhotoUrl?: string; driveFolderUrl: string }> {
  const { folderId, folderUrl } = await getOrCreateInspectionFolder(accessToken, 'BLS_Fleet_Vehicles_Media');
  const safeCode = (vehicle.code || 'BLS').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = vehicle.id.slice(-6);

  let drivePhotoUrl: string | undefined;
  let resolvedFolderUrl = folderUrl;
  if (
    vehicle.imageUrl &&
    vehicle.imageUrl.startsWith('data:image/') &&
    !vehicle.imageUrl.startsWith('data:image/svg+xml')
  ) {
    const fileName = `${safeCode}_VEHICLE_${safeId}.jpg`;
    try {
      const uploaded = await uploadFileToDrive(
        accessToken,
        fileName,
        vehicle.imageUrl,
        folderId,
        'BLS_Fleet_Vehicles_Media'
      );
      drivePhotoUrl = uploaded.webViewLink;
      if (uploaded.folderUrl) resolvedFolderUrl = uploaded.folderUrl;
    } catch (e: any) {
      console.warn('Failed to upload vehicle photo to Google Drive:', e);
      throw new Error(`ไม่สามารถอัปโหลดรูปรถไปยัง Google Drive ได้: ${e.message || e}`);
    }
  }

  return {
    drivePhotoUrl,
    driveFolderUrl: resolvedFolderUrl,
  };
}

/**
 * Searches Google Drive for an existing BLS inspection spreadsheet created by the app.
 * Enables auto-sync when opening on any new machine or device.
 */
export async function findExistingInspectionSpreadsheet(
  accessToken: string,
  spreadsheetTitle = 'ระบบตรวจสภาพรถกู้ชีพ BLS - บันทึกส่วนกลาง'
): Promise<{ spreadsheetId: string; spreadsheetUrl: string } | null> {
  try {
    const query = `name = '${spreadsheetTitle}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&fields=files(id,name,webViewLink)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (searchRes.ok) {
      const data = await searchRes.json();
      if (data.files && data.files.length > 0) {
        return {
          spreadsheetId: data.files[0].id,
          spreadsheetUrl: data.files[0].webViewLink || `https://docs.google.com/spreadsheets/d/${data.files[0].id}/edit`,
        };
      }
    }
  } catch (err) {
    console.warn('Error searching for existing spreadsheet in Drive:', err);
  }
  return null;
}

export const MASTER_DB_FILENAME = 'BLS_SYSTEM_MASTER_DATABASE.json';

/**
 * Compacts already-uploaded base64 media in MasterDatabasePayload into Drive URLs
 * so the backup JSON stays tiny (~30-100 KB instead of multi-MB) and uploads 10x faster.
 */
function compactMasterDbPayloadForUpload(payload: MasterDatabasePayload): MasterDatabasePayload {
  const isLargeDataUri = (v?: string) => Boolean(v && v.startsWith('data:') && v.length > 2000);
  const preferDrive = (raw?: string, driveUrl?: string) => {
    if (isLargeDataUri(raw) && driveUrl) {
      return toDisplayableDriveImageUrl(undefined, driveUrl) || driveUrl;
    }
    return raw || (driveUrl ? toDisplayableDriveImageUrl(undefined, driveUrl) || driveUrl : '');
  };

  return {
    ...payload,
    inspections: (payload.inspections || []).map((r) => ({
      ...r,
      photos: {
        front: preferDrive(r.photos?.front, r.driveLinks?.frontPhotoUrl),
        rear: preferDrive(r.photos?.rear, r.driveLinks?.rearPhotoUrl),
        left: preferDrive(r.photos?.left, r.driveLinks?.leftPhotoUrl),
        right: preferDrive(r.photos?.right, r.driveLinks?.rightPhotoUrl),
      },
      documentAttachment: r.documentAttachment
        ? {
            ...r.documentAttachment,
            dataUrl:
              isLargeDataUri(r.documentAttachment.dataUrl) && r.driveLinks?.documentUrl
                ? r.driveLinks.documentUrl
                : r.documentAttachment.dataUrl,
          }
        : undefined,
    })),
    vehicles: (payload.vehicles || []).map((v) =>
      isLargeDataUri(v.imageUrl) && v.drivePhotoUrl
        ? {
            ...v,
            imageUrl: toDisplayableDriveImageUrl(undefined, v.drivePhotoUrl) || v.drivePhotoUrl,
          }
        : v
    ),
    damageRecords: (payload.damageRecords || []).map((d) => ({
      ...d,
      photoUrl: preferDrive(d.photoUrl, d.drivePhotoUrl),
      additionalPhotos: Array.isArray(d.additionalPhotos)
        ? d.additionalPhotos.map((p, i) => preferDrive(p, d.driveAdditionalPhotoUrls?.[i]))
        : d.additionalPhotos,
    })),
    fuelLogs: (payload.fuelLogs || []).map((f) =>
      isLargeDataUri(f.receiptPhotoUrl) && f.receiptDriveUrl
        ? {
            ...f,
            receiptPhotoUrl:
              toDisplayableDriveImageUrl(undefined, f.receiptDriveUrl) || f.receiptDriveUrl,
          }
        : f
    ),
  };
}

/**
 * Saves or updates the centralized master database snapshot on Google Drive.
 * Keeps all records (vehicles, staff, inspections, damage, fuel) safely preserved on Google Drive.
 */
export async function saveMasterDatabaseToDrive(
  accessToken: string,
  payload: MasterDatabasePayload
): Promise<{ fileId: string; modifiedTime: string }> {
  const rootFolderId = getActiveDriveFolderId();
  const slimPayload = compactMasterDbPayloadForUpload(payload);

  if (!accessToken && getActiveAppsScriptUrl()) {
    const res = await callAppsScriptBridge<{
      ok: boolean;
      fileId: string;
      modifiedTime: string;
    }>('saveMasterDb', {
      driveFolderId: rootFolderId,
      payload: slimPayload,
    });
    return {
      fileId: res.fileId,
      modifiedTime: res.modifiedTime || new Date().toISOString(),
    };
  }

  const cacheKey = rootFolderId || 'root';
  let existingFileId: string | null = masterDbFileIdCache.get(cacheKey) || null;
  if (!existingFileId) {
    const parentClause = rootFolderId ? ` and '${rootFolderId}' in parents` : '';
    const query = `name = '${MASTER_DB_FILENAME}'${parentClause} and trashed = false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (searchRes.ok) {
      const data = await searchRes.json();
      if (data.files && data.files.length > 0) {
        existingFileId = data.files[0].id;
        if (existingFileId) masterDbFileIdCache.set(cacheKey, existingFileId);
      }
    }
  }

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadata: Record<string, any> = {
    name: MASTER_DB_FILENAME,
    mimeType: 'application/json',
    description: 'ฐานข้อมูลกลางระบบตรวจสภาพรถกู้ชีพ BLS สำรองบน Google Drive',
  };
  if (!existingFileId && rootFolderId) {
    metadata.parents = [rootFolderId];
  }

  const jsonString = JSON.stringify(slimPayload);
  const multipartBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    jsonString +
    closeDelimiter;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime`;

  const method = existingFileId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    if (existingFileId && res.status === 404) {
      masterDbFileIdCache.delete(cacheKey);
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'ไม่สามารถบันทึกฐานข้อมูลลง Google Drive ได้');
  }

  const result = await res.json();
  if (result.id) {
    masterDbFileIdCache.set(cacheKey, result.id);
  }
  return {
    fileId: result.id,
    modifiedTime: result.modifiedTime || new Date().toISOString(),
  };
}

/**
 * Loads the master database snapshot directly from Google Drive.
 * Loads FIRST before Google Sheets to ensure data fidelity across all devices.
 */
export async function loadMasterDatabaseFromDrive(
  accessToken: string
): Promise<MasterDatabasePayload | null> {
  try {
    const rootFolderId = getActiveDriveFolderId();
    if (!accessToken && getActiveAppsScriptUrl()) {
      const res = await callAppsScriptBridge<{
        ok: boolean;
        payload: MasterDatabasePayload | null;
      }>('loadMasterDb', {
        driveFolderId: rootFolderId,
      });
      if (res?.payload && typeof res.payload === 'object') {
        const rawData = res.payload;
        return normalizeMasterDbPlates(rawData);
      }
      return null;
    }

    if (!accessToken) return null;

    const parentClause = rootFolderId ? ` and '${rootFolderId}' in parents` : '';
    const query = `name = '${MASTER_DB_FILENAME}'${parentClause} and trashed = false`;
    let searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    let searchData = searchRes.ok ? await searchRes.json() : null;
    if ((!searchData?.files || searchData.files.length === 0) && rootFolderId) {
      // Fallback global search if older snapshot was saved outside target folder
      const fallbackQuery = `name = '${MASTER_DB_FILENAME}' and trashed = false`;
      searchRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(fallbackQuery)}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      searchData = searchRes.ok ? await searchRes.json() : null;
    }

    if (!searchData?.files || searchData.files.length === 0) return null;

    const fileId = searchData.files[0].id;
    const downloadRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!downloadRes.ok) return null;
    const rawData = await downloadRes.json();

    if (rawData && typeof rawData === 'object') {
      return normalizeMasterDbPlates(rawData);
    }
  } catch (err) {
    console.warn('Error loading master database from Google Drive:', err);
  }
  return null;
}

function normalizeMasterDbPlates(rawData: any): MasterDatabasePayload {
  const fixPlate = <T extends { plateNumber?: string }>(item: T): T =>
    item && item.plateNumber
      ? { ...item, plateNumber: normalizePlateNumber(item.plateNumber) }
      : item;

  return {
    inspections: Array.isArray(rawData.inspections) ? rawData.inspections.map(fixPlate) : [],
    vehicles: Array.isArray(rawData.vehicles) ? rawData.vehicles.map(fixPlate) : [],
    staffList: Array.isArray(rawData.staffList) ? rawData.staffList : [],
    damageRecords: Array.isArray(rawData.damageRecords) ? rawData.damageRecords.map(fixPlate) : [],
    fuelLogs: Array.isArray(rawData.fuelLogs) ? rawData.fuelLogs.map(fixPlate) : [],
    equipmentInspections: Array.isArray(rawData.equipmentInspections)
      ? rawData.equipmentInspections.map(fixPlate)
      : [],
    equipmentRequisitions: Array.isArray(rawData.equipmentRequisitions)
      ? rawData.equipmentRequisitions.map(fixPlate)
      : [],
    shiftSwaps: Array.isArray(rawData.shiftSwaps) ? rawData.shiftSwaps : [],
    stockItems: Array.isArray(rawData.stockItems) ? rawData.stockItems : undefined,
    stockMovements: Array.isArray(rawData.stockMovements) ? rawData.stockMovements : undefined,
    printedRecords:
      rawData.printedRecords && typeof rawData.printedRecords === 'object'
        ? rawData.printedRecords
        : undefined,
    spreadsheetId: rawData.spreadsheetId,
    spreadsheetUrl: rawData.spreadsheetUrl,
    lastSyncedAt: rawData.lastSyncedAt || new Date().toLocaleString('th-TH'),
    version: rawData.version || 1,
  };
}

