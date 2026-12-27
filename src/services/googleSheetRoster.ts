import type {
  ClassRosterStudent,
  GradedSubmission,
  HomeworkAssignment,
  SheetSyncResponse,
} from '../types/lavie';
import {
  mapAppsScriptJsonToRoster,
  mapCsvRowsToRoster,
  parseCsvRows,
  parseGoogleSheetTarget,
} from '../utils/googleSheetParser';

async function syncSingleTabViaBrowserDirect(
  sheetUrl: string,
  sheetName: string
): Promise<SheetSyncResponse> {
  const target = parseGoogleSheetTarget(sheetUrl, sheetName);
  let lastError =
    'Không thể tải trực tiếp từ Google Sheet. Hãy đảm bảo bảng tính đã bật chia sẻ công khai ("Bất kỳ ai có đường liên kết đều có thể xem").';

  for (const candidateUrl of target.candidateUrls) {
    try {
      const response = await fetch(candidateUrl, { method: 'GET' });
      if (!response.ok) {
        lastError = `Google Sheet phản hồi mã lỗi ${response.status}. Vui lòng kiểm tra quyền chia sẻ công khai.`;
        continue;
      }

      const rawText = await response.text();
      if (
        rawText.trimStart().startsWith('<!DOCTYPE html') ||
        rawText.trimStart().startsWith('<html')
      ) {
        lastError =
          'Google Sheet đang ở chế độ riêng tư. Hãy chọn Chia sẻ → "Bất kỳ ai có đường liên kết đều có thể xem" hoặc Xuất bản lên Web (Publish to web).';
        continue;
      }

      const mapped = target.isAppsScript
        ? mapAppsScriptJsonToRoster(JSON.parse(rawText))
        : mapCsvRowsToRoster(parseCsvRows(rawText), sheetName || '8A2');

      return {
        students: mapped.students,
        classes: mapped.classes,
        detectedColumns: mapped.detectedColumns,
        spreadsheetId: target.spreadsheetId,
        fetchedUrl: candidateUrl,
        syncedAt: new Date().toISOString(),
        sourceMode: target.isAppsScript ? 'apps-script' : 'browser-direct',
      };
    } catch (err) {
      lastError =
        err instanceof Error
          ? err.message
          : 'Lỗi kết nối trình duyệt tới Google Sheet.';
    }
  }

  throw new Error(lastError);
}

async function fetchSingleTab(
  sheetUrl: string,
  sheetName: string
): Promise<SheetSyncResponse> {
  parseGoogleSheetTarget(sheetUrl, sheetName);

  try {
    const response = await fetch('/api/sheets/roster', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sheetUrl: sheetUrl.trim(), sheetName: sheetName.trim() }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (response.status === 404 || !contentType.includes('application/json')) {
      return syncSingleTabViaBrowserDirect(sheetUrl, sheetName);
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || `Đồng bộ thất bại (mã ${response.status}).`);
    }

    const typed = data as SheetSyncResponse;
    if (sheetName.trim()) {
      typed.students = typed.students.map((s) => ({
        ...s,
        id: `${sheetName.trim()}-${s.id}`,
      }));
    }
    return typed;
  } catch (err) {
    if (err instanceof TypeError) {
      return syncSingleTabViaBrowserDirect(sheetUrl, sheetName);
    }
    throw err;
  }
}

/**
 * Syncs class roster from an online Google Sheet.
 * Supports single tab OR comma-separated multi-tab names (e.g. "6A1, 7A3, 8A2, 9A1").
 */
export async function fetchRosterFromGoogleSheet(
  sheetUrl: string,
  sheetNameInput = ''
): Promise<SheetSyncResponse> {
  const tabNames = sheetNameInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tabNames.length <= 1) {
    return fetchSingleTab(sheetUrl, tabNames[0] || '');
  }

  // Multi-tab merge
  const results = await Promise.all(
    tabNames.map((tab) => fetchSingleTab(sheetUrl, tab))
  );

  const mergedStudents: ClassRosterStudent[] = [];
  const columnSet = new Set<string>();
  for (const res of results) {
    mergedStudents.push(...res.students);
    res.detectedColumns.forEach((c) => columnSet.add(c));
  }

  const classes = Array.from(new Set(mergedStudents.map((s) => s.className))).sort(
    (a, b) => a.localeCompare(b, 'vi')
  );

  return {
    students: mergedStudents,
    classes,
    detectedColumns: Array.from(columnSet),
    spreadsheetId: results[0]?.spreadsheetId,
    fetchedUrl: results[0]?.fetchedUrl || sheetUrl,
    syncedAt: new Date().toISOString(),
    sourceMode: results[0]?.sourceMode || 'browser-direct',
  };
}

async function postAppsScriptPayload(
  appsScriptUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; syncedAt: string }> {
  if (!appsScriptUrl.trim()) {
    throw new Error('Chưa cấu hình đường dẫn Google Apps Script Web App để đồng bộ 2 chiều.');
  }

  try {
    const response = await fetch('/api/sheets/sync-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appsScriptUrl: appsScriptUrl.trim(), ...payload }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (response.status === 404 || !contentType.includes('application/json')) {
      await fetch(appsScriptUrl.trim(), {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return { ok: true, syncedAt: new Date().toISOString() };
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || `Ghi dữ liệu lên Google Sheet thất bại (mã ${response.status}).`);
    }

    return { ok: true, syncedAt: data.syncedAt || new Date().toISOString() };
  } catch (err) {
    if (err instanceof TypeError) {
      await fetch(appsScriptUrl.trim(), {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return { ok: true, syncedAt: new Date().toISOString() };
    }
    throw err;
  }
}

export function pushStudentToGoogleSheet(params: {
  appsScriptUrl: string;
  sheetName?: string;
  student: ClassRosterStudent;
}): Promise<{ ok: boolean; syncedAt: string }> {
  return postAppsScriptPayload(params.appsScriptUrl, {
    action: 'append_student',
    sheetName: (params.sheetName || '').split(',')[0]?.trim() || '',
    student: params.student,
  });
}

export function pushGradedSubmissionToGoogleSheet(params: {
  appsScriptUrl: string;
  submission: GradedSubmission;
}): Promise<{ ok: boolean; syncedAt: string }> {
  const { submission } = params;
  return postAppsScriptPayload(params.appsScriptUrl, {
    action: 'append_grade',
    gradeRecord: {
      submittedAt: submission.submittedAt,
      studentName: submission.studentName,
      className: submission.className,
      gradeLevel: submission.gradeLevel,
      title: submission.title,
      genre: submission.genre,
      predictedScore: submission.result.scores.predictedScore,
      spelling: submission.result.scores.spelling,
      grammar: submission.result.scores.grammar,
      structure: submission.result.scores.structure,
      content: submission.result.scores.content,
      emotion: submission.result.scores.emotion,
      originalityScore: submission.result.plagiarismCheck.originalityScore,
      conclusionAdvice: submission.result.conclusionAdvice,
      teacherNote: submission.teacherNote || '',
    },
  });
}

// ============================================================
// Optional Multi-Device Cloud Sync (Firebase Realtime Database REST)
// ============================================================

function normalizeFirebaseEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed.startsWith('https://')) {
    throw new Error('Đường dẫn Firebase Realtime Database phải bắt đầu bằng https://...');
  }
  return `${trimmed}/uom_mam_van_hay_state.json`;
}

export interface CloudWorkspaceSnapshot {
  submissions: GradedSubmission[];
  assignments: HomeworkAssignment[];
  updatedAt: string;
}

export async function pushWorkspaceToFirebase(
  firebaseDbUrl: string,
  snapshot: CloudWorkspaceSnapshot
): Promise<void> {
  const endpoint = normalizeFirebaseEndpoint(firebaseDbUrl);
  const res = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot),
  });
  if (!res.ok) {
    throw new Error(
      `Firebase phản hồi lỗi HTTP ${res.status}. Kiểm tra lại Rules (read/write) của Firebase Realtime Database.`
    );
  }
}

export async function pullWorkspaceFromFirebase(
  firebaseDbUrl: string
): Promise<CloudWorkspaceSnapshot | null> {
  const endpoint = normalizeFirebaseEndpoint(firebaseDbUrl);
  const res = await fetch(endpoint, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Không thể tải dữ liệu từ Firebase (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as CloudWorkspaceSnapshot | null;
  if (!data || typeof data !== 'object') return null;
  return data;
}

export function buildRosterExportCsv(
  students: ClassRosterStudent[],
  submissions: GradedSubmission[]
): string {
  const escapeCsv = (val: string) =>
    /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  const header = [
    'Mã HS',
    'Họ và tên',
    'Lớp',
    'Khối',
    'Phụ huynh',
    'SĐT Phụ huynh',
    'Email',
    'Số bài đã chấm',
    'Điểm TB chấm bài',
    'Ghi chú',
  ];

  const rows = students.map((student) => {
    const matched = submissions.filter(
      (s) =>
        s.studentName.toLowerCase().trim() === student.fullName.toLowerCase().trim()
    );
    const computedAvg =
      matched.length > 0
        ? (
            matched.reduce((acc, m) => acc + m.result.scores.predictedScore, 0) /
            matched.length
          ).toFixed(2)
        : student.averageScore != null
          ? student.averageScore.toFixed(1)
          : '';

    return [
      student.studentCode,
      student.fullName,
      student.className,
      String(student.gradeLevel),
      student.parentName || '',
      student.parentPhone || '',
      student.email || '',
      String(matched.length),
      computedAvg,
      student.notes || '',
    ];
  });

  return (
    '\uFEFF' +
    [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n')
  );
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
