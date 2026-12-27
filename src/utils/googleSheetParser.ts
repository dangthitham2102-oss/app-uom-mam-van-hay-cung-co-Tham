import type { ClassRosterStudent, GradeLevel } from '../types/lavie';

export interface ParsedSheetTarget {
  spreadsheetId?: string;
  gid?: string;
  isAppsScript: boolean;
  candidateUrls: string[];
  displayLabel: string;
}

const ALLOWED_SHEET_HOSTS = new Set([
  'docs.google.com',
  'sheets.googleapis.com',
  'script.google.com',
  'script.googleusercontent.com',
]);

export function isAllowedGoogleHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_SHEET_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeVietnameseKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferGradeLevel(gradeRaw?: string, className?: string): GradeLevel {
  const candidates = [gradeRaw || '', className || ''];
  for (const text of candidates) {
    const match = text.match(/(?:^|\D)([6-9])(?:\D|$)/);
    if (match) {
      return Number(match[1]) as GradeLevel;
    }
    const leading = text.trim().match(/^([6-9])/);
    if (leading) {
      return Number(leading[1]) as GradeLevel;
    }
  }
  return 8;
}

export function parseGoogleSheetTarget(
  rawInput: string,
  sheetName?: string
): ParsedSheetTarget {
  const trimmed = rawInput.trim();
  const cleanSheetName = (sheetName || '').trim();

  if (!trimmed) {
    throw new Error('Vui lòng nhập đường dẫn (URL) hoặc ID của Google Sheet.');
  }

  // Case 1: Raw Google Spreadsheet ID (no http/https)
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed) && !trimmed.includes('/')) {
    const gvizBase = `https://docs.google.com/spreadsheets/d/${trimmed}/gviz/tq?tqx=out:csv`;
    const candidateUrls = cleanSheetName
      ? [`${gvizBase}&sheet=${encodeURIComponent(cleanSheetName)}`]
      : [
          gvizBase,
          `https://docs.google.com/spreadsheets/d/${trimmed}/export?format=csv`,
        ];

    return {
      spreadsheetId: trimmed,
      isAppsScript: false,
      candidateUrls,
      displayLabel: `Google Sheet (${trimmed.slice(0, 10)}...)`,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error(
      'Đường dẫn Google Sheet không hợp lệ. Vui lòng dán trọn vẹn link bắt đầu bằng https://docs.google.com/spreadsheets/...'
    );
  }

  if (!isAllowedGoogleHost(parsedUrl.toString())) {
    throw new Error(
      'Chỉ hỗ trợ kết nối đường dẫn thuộc Google Sheets (docs.google.com) hoặc Google Apps Script (script.google.com).'
    );
  }

  // Case 2: Google Apps Script Web App URL
  if (
    parsedUrl.hostname.toLowerCase() === 'script.google.com' ||
    parsedUrl.hostname.toLowerCase() === 'script.googleusercontent.com'
  ) {
    const urlObj = new URL(parsedUrl.toString());
    if (cleanSheetName && !urlObj.searchParams.has('sheet')) {
      urlObj.searchParams.set('sheet', cleanSheetName);
    }
    return {
      isAppsScript: true,
      candidateUrls: [urlObj.toString()],
      displayLabel: 'Google Apps Script Web App',
    };
  }

  // Extract gid from query (?gid=...) or hash (#gid=...)
  const queryGid = parsedUrl.searchParams.get('gid') || undefined;
  const hashGidMatch = parsedUrl.hash.match(/gid=(\d+)/i);
  const gid = queryGid || (hashGidMatch ? hashGidMatch[1] : undefined);

  // Case 3: Published Google Sheet (/spreadsheets/d/e/2PACX-.../pub...)
  const publishedMatch = parsedUrl.pathname.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/);
  if (publishedMatch) {
    const pubId = publishedMatch[1];
    const pubUrl = new URL(`https://docs.google.com/spreadsheets/d/e/${pubId}/pub`);
    pubUrl.searchParams.set('output', 'csv');
    if (gid) {
      pubUrl.searchParams.set('gid', gid);
      pubUrl.searchParams.set('single', 'true');
    }
    return {
      spreadsheetId: pubId,
      gid,
      isAppsScript: false,
      candidateUrls: [pubUrl.toString()],
      displayLabel: 'Google Sheet (Đã xuất bản Web)',
    };
  }

  // Case 4: Standard Google Sheet URL (/spreadsheets/d/{ID}/...)
  const standardMatch = parsedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (standardMatch) {
    const spreadsheetId = standardMatch[1];
    const gvizUrl = new URL(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq`
    );
    gvizUrl.searchParams.set('tqx', 'out:csv');

    const exportUrl = new URL(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export`
    );
    exportUrl.searchParams.set('format', 'csv');

    const candidateUrls: string[] = [];

    if (cleanSheetName) {
      gvizUrl.searchParams.set('sheet', cleanSheetName);
      candidateUrls.push(gvizUrl.toString());
    } else if (gid) {
      gvizUrl.searchParams.set('gid', gid);
      exportUrl.searchParams.set('gid', gid);
      candidateUrls.push(gvizUrl.toString(), exportUrl.toString());
    } else {
      candidateUrls.push(gvizUrl.toString(), exportUrl.toString());
    }

    return {
      spreadsheetId,
      gid,
      isAppsScript: false,
      candidateUrls,
      displayLabel: `Google Sheet (${spreadsheetId.slice(0, 10)}...)`,
    };
  }

  // Case 5: Direct CSV link on docs.google.com
  if (
    parsedUrl.searchParams.get('output') === 'csv' ||
    parsedUrl.searchParams.get('format') === 'csv' ||
    parsedUrl.searchParams.get('tqx')?.includes('csv')
  ) {
    return {
      gid,
      isAppsScript: false,
      candidateUrls: [parsedUrl.toString()],
      displayLabel: 'Google Sheet CSV',
    };
  }

  throw new Error(
    'Không nhận diện được mã bảng tính trong đường dẫn. Vui lòng sao chép link đầy đủ từ thanh địa chỉ Google Sheets.'
  );
}

function detectDelimiter(sampleLine: string): ',' | ';' {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < sampleLine.length; i += 1) {
    const ch = sampleLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commaCount += 1;
      if (ch === ';') semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ';' : ',';
}

export function parseCsvRows(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return [];

  const firstNewline = cleaned.indexOf('\n');
  const firstLine = firstNewline >= 0 ? cleaned.slice(0, firstNewline) : cleaned;
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

interface ColumnMap {
  studentCode: number;
  fullName: number;
  lastName: number;
  firstName: number;
  className: number;
  gradeLevel: number;
  parentName: number;
  parentPhone: number;
  email: number;
  notes: number;
  averageScore: number;
  status: number;
}

function matchColumnMap(headers: string[]): ColumnMap {
  const normalized = headers.map((h) => normalizeVietnameseKey(h));

  const findIndex = (exactList: string[], containsList: string[] = []): number => {
    for (const key of exactList) {
      const idx = normalized.findIndex((h) => h === key);
      if (idx !== -1) return idx;
    }
    for (const key of containsList) {
      const idx = normalized.findIndex((h) => h.includes(key));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const fullName = findIndex(
    ['ho va ten', 'ho ten', 'ten hoc sinh', 'ho va ten hoc sinh', 'hoc sinh', 'full name', 'student name', 'name'],
    ['ho va ten', 'ho ten', 'ten hoc sinh', 'full name', 'student name']
  );

  // Support split columns common in Vietnamese SMAS/vnEdu sheets: "Họ đệm" + "Tên"
  const lastName =
    fullName === -1
      ? findIndex(['ho dem', 'ho va ten dem', 'ho', 'last name', 'surname'], ['ho dem'])
      : -1;
  const firstName =
    fullName === -1
      ? findIndex(['ten', 'first name', 'given name'])
      : -1;

  return {
    studentCode: findIndex(
      ['ma hs', 'ma hoc sinh', 'mahs', 'id', 'student id', 'ma so', 'stt', 'so thu tu'],
      ['ma hs', 'ma hoc sinh', 'student id']
    ),
    fullName,
    lastName,
    firstName,
    className: findIndex(
      ['lop', 'lop hoc', 'ten lop', 'class', 'class name', 'chi doi'],
      ['lop hoc', 'ten lop', 'class']
    ),
    gradeLevel: findIndex(
      ['khoi', 'khoi lop', 'grade', 'grade level'],
      ['khoi']
    ),
    parentName: findIndex(
      ['phu huynh', 'ten phu huynh', 'ho ten phu huynh', 'cha me', 'bo me', 'parent', 'parent name'],
      ['phu huynh', 'parent']
    ),
    parentPhone: findIndex(
      ['sdt', 'sdt phu huynh', 'so dien thoai', 'dien thoai', 'zalo', 'phone', 'lien he', 'contact'],
      ['dien thoai', 'sdt', 'phone', 'zalo']
    ),
    email: findIndex(['email', 'gmail', 'mail', 'email phu huynh'], ['email', 'mail']),
    notes: findIndex(
      ['ghi chu', 'nhan xet', 'hoc luc', 'nang luc', 'dac diem', 'note', 'notes'],
      ['ghi chu', 'nhan xet', 'note']
    ),
    averageScore: findIndex(
      ['diem', 'diem tb', 'diem trung binh', 'diem van', 'score', 'average', 'gpa'],
      ['diem', 'score']
    ),
    status: findIndex(
      ['trang thai', 'tinh trang', 'status'],
      ['trang thai', 'status']
    ),
  };
}

function findHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 5);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i += 1) {
    const map = matchColumnMap(rows[i]);
    let score = 0;
    if (map.fullName !== -1 || (map.lastName !== -1 && map.firstName !== -1)) score += 4;
    if (map.className !== -1) score += 2;
    if (map.gradeLevel !== -1) score += 1;
    if (map.studentCode !== -1) score += 1;
    if (map.parentName !== -1 || map.parentPhone !== -1) score += 1;
    if (map.notes !== -1) score += 1;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function mapCsvRowsToRoster(
  rows: string[][],
  defaultClassName = '8A2'
): {
  students: ClassRosterStudent[];
  classes: string[];
  detectedColumns: string[];
} {
  if (rows.length < 2) {
    throw new Error(
      'Bảng tính chưa có đủ dữ liệu (cần ít nhất 1 dòng tiêu đề cột và 1 dòng học sinh).'
    );
  }

  const headerIdx = findHeaderRowIndex(rows);
  const headers = rows[headerIdx].map((h) => h.trim());
  const colMap = matchColumnMap(headers);

  const hasNameCol =
    colMap.fullName !== -1 || colMap.firstName !== -1 || colMap.lastName !== -1;

  if (!hasNameCol) {
    throw new Error(
      `Không tìm thấy cột tên học sinh (ví dụ: "Họ và tên", "Họ tên", "Tên học sinh"). Các cột hiện thấy: ${headers
        .filter(Boolean)
        .join(', ')}`
    );
  }

  const students: ClassRosterStudent[] = [];

  for (let r = headerIdx + 1; r < rows.length; r += 1) {
    const row = rows[r];
    const readCell = (idx: number) => (idx >= 0 && idx < row.length ? row[idx].trim() : '');

    let fullName = '';
    if (colMap.fullName !== -1) {
      fullName = readCell(colMap.fullName);
    } else {
      const last = readCell(colMap.lastName);
      const first = readCell(colMap.firstName);
      fullName = `${last} ${first}`.trim();
    }

    if (!fullName) continue;

    const rawClass = readCell(colMap.className) || defaultClassName;
    const rawGrade = readCell(colMap.gradeLevel);
    const gradeLevel = inferGradeLevel(rawGrade, rawClass);

    const rawCode = readCell(colMap.studentCode);
    const studentCode =
      rawCode || `HS${String(students.length + 1).padStart(3, '0')}`;

    const rawScore = readCell(colMap.averageScore).replace(',', '.');
    const parsedScore = rawScore ? Number.parseFloat(rawScore) : Number.NaN;
    const averageScore =
      Number.isFinite(parsedScore) && parsedScore >= 0 && parsedScore <= 10
        ? parsedScore
        : undefined;

    students.push({
      id: `gs-${r + 1}-${normalizeVietnameseKey(fullName).replace(/\s+/g, '-') || r}`,
      studentCode,
      fullName,
      className: rawClass,
      gradeLevel,
      parentName: readCell(colMap.parentName) || undefined,
      parentPhone: readCell(colMap.parentPhone) || undefined,
      email: readCell(colMap.email) || undefined,
      notes: readCell(colMap.notes) || undefined,
      averageScore,
      status: readCell(colMap.status) || undefined,
      source: 'google-sheet',
      rowIndex: r + 1,
    });
  }

  if (students.length === 0) {
    throw new Error(
      'Đã đọc được dòng tiêu đề nhưng không tìm thấy học sinh nào hợp lệ trong Google Sheet.'
    );
  }

  const classes = Array.from(new Set(students.map((s) => s.className))).sort((a, b) =>
    a.localeCompare(b, 'vi')
  );

  return {
    students,
    classes,
    detectedColumns: headers.filter(Boolean),
  };
}

export function mapAppsScriptJsonToRoster(
  payload: unknown
): {
  students: ClassRosterStudent[];
  classes: string[];
  detectedColumns: string[];
} {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { students?: unknown[] }).students)
      ? (payload as { students: unknown[] }).students
      : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown[] }).data)
        ? (payload as { data: unknown[] }).data
        : null;

  if (!list || list.length === 0) {
    throw new Error('Google Apps Script không trả về mảng danh sách học sinh hợp lệ.');
  }

  const firstObj = list.find((item) => item && typeof item === 'object') as
    | Record<string, unknown>
    | undefined;
  if (!firstObj) {
    throw new Error('Dữ liệu trả về từ Google Apps Script không đúng định dạng đối tượng.');
  }

  const headers = Object.keys(firstObj);
  const rows: string[][] = [
    headers,
    ...list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((obj) => headers.map((k) => (obj[k] == null ? '' : String(obj[k]).trim()))),
  ];

  return mapCsvRowsToRoster(rows);
}

export function buildSampleRosterCsv(): string {
  const lines = [
    ['Mã HS', 'Họ và tên', 'Lớp', 'Khối', 'Phụ huynh', 'SĐT Phụ huynh', 'Email', 'Điểm TB', 'Ghi chú'],
    ['HS001', 'Nguyễn Minh Anh', '8A2', '8', 'Chị Trần Thu Hà', '0912345678', 'minhanh.8a2@school.edu.vn', '8.5', 'Cảm thụ văn học tốt, cần bổ sung dẫn chứng thực tế'],
    ['HS002', 'Phạm Hoàng Nam', '8A2', '8', 'Anh Phạm Văn Hùng', '0987654321', 'hoangnam.8a2@school.edu.vn', '6.8', 'Cần rèn kỹ năng tách đoạn và lập sơ đồ tư duy'],
    ['HS003', 'Đỗ Minh Khôi', '8A2', '8', 'Chị Lê Thị Lan', '0903456789', 'minhkhoi.8a2@school.edu.vn', '7.9', 'Tích cực phát biểu, diễn đạt mạch lạc'],
    ['HS004', 'Trần Gia Huy', '9A1', '9', 'Anh Trần Quốc Bảo', '0934567890', 'giahuy.9a1@school.edu.vn', '8.6', 'Phân tích nghệ thuật tốt, ôn thi vào 10'],
    ['HS005', 'Vũ Ngọc Hân', '7A3', '7', 'Chị Nguyễn Mai Phương', '0945678901', 'ngochan.7a3@school.edu.vn', '8.2', 'Giàu cảm xúc trong văn biểu cảm'],
    ['HS006', 'Lê Thảo Vy', '6A1', '6', 'Anh Lê Minh Tuấn', '0967890123', 'thaovy.6a1@school.edu.vn', '8.4', 'Kể chuyện tự sự tự nhiên, sáng tạo'],
  ];

  const escapeCsv = (val: string) =>
    /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  return '\uFEFF' + lines.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// Dán đoạn mã này vào Google Sheets -> Tiện ích mở rộng (Extensions) -> Apps Script
// Sau đó chọn Triển khai (Deploy) -> Tùy chọn triển khai mới -> Ứng dụng web (Ai cũng có quyền truy cập)

function doGet(e) {
  var sheetName = e && e.parameter && e.parameter.sheet;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ error: 'Không tìm thấy trang tính' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    return ContentService.createTextOutput(JSON.stringify({ students: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var headers = values[0].map(String);
  var rows = values.slice(1).map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  });
  return ContentService.createTextOutput(JSON.stringify({ students: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents || '{}');
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // Ghi điểm chấm bài 4 tầng & lời phê sang tab "KetQuaChamBai"
  if (body.action === 'append_grade') {
    var gradeSheet = ss.getSheetByName('KetQuaChamBai') || ss.insertSheet('KetQuaChamBai');
    if (gradeSheet.getLastRow() === 0) {
      gradeSheet.appendRow([
        'Thời gian', 'Học sinh', 'Lớp', 'Khối', 'Đề bài', 'Thể loại',
        'Điểm tổng', 'Chính tả', 'Ngữ pháp', 'Cấu trúc', 'Nội dung', 'Cảm xúc',
        'Nguyên bản (%)', 'Nhận xét AI', 'Lời phê Cô Thẩm'
      ]);
    }
    var g = body.gradeRecord || {};
    gradeSheet.appendRow([
      g.submittedAt || new Date().toLocaleString('vi-VN'),
      g.studentName || '',
      g.className || '',
      g.gradeLevel || '',
      g.title || '',
      g.genre || '',
      g.predictedScore != null ? g.predictedScore : '',
      g.spelling != null ? g.spelling : '',
      g.grammar != null ? g.grammar : '',
      g.structure != null ? g.structure : '',
      g.content != null ? g.content : '',
      g.emotion != null ? g.emotion : '',
      g.originalityScore != null ? g.originalityScore : '',
      g.conclusionAdvice || '',
      g.teacherNote || ''
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, tab: 'KetQuaChamBai' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Mặc định: thêm học sinh vào danh sách lớp
  var sheet = body.sheetName ? ss.getSheetByName(body.sheetName) : ss.getSheets()[0];
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ error: 'Không tìm thấy trang tính' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var s = body.student || {};
  sheet.appendRow([
    s.studentCode || '',
    s.fullName || '',
    s.className || '',
    s.gradeLevel || '',
    s.parentName || '',
    s.parentPhone || '',
    s.email || '',
    s.averageScore != null ? s.averageScore : '',
    s.notes || ''
  ]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
