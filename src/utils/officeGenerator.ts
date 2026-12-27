import type {
  GeneratedExam,
  GeneratedSlideDeck,
  GradeLevel,
  GradedSubmission,
  ProgressReportResult,
} from '../types/lavie';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

// Precompute CRC-32 table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  path: string;
  content: string | Uint8Array;
}

/**
 * Pure TypeScript ZIP builder (STORE method, UTF-8 filenames) — 100% compliant with OOXML (.docx / .pptx).
 */
function createZipBlob(entries: ZipEntryInput[], mimeType: string): Blob {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.path);
    const dataBytes =
      typeof entry.content === 'string'
        ? textEncoder.encode(entry.content)
        : entry.content;
    const checksum = crc32(dataBytes);
    const size = dataBytes.length;

    // Local File Header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method 0 (STORE)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central Directory Header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], { type: mimeType });
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function triggerBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ============================================================
// 1. DOCX READER (Read uploaded .docx student essays in browser)
// ============================================================

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt hiện tại chưa hỗ trợ giải nén file .docx trực tiếp.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(data));
  await writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

export async function extractTextFromDocxFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Tệp không đúng định dạng Word (.docx) chuẩn.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  let documentXmlBytes: Uint8Array | null = null;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = textDecoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));

    if (fileName === 'word/document.xml') {
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        documentXmlBytes = rawSlice;
      } else if (compressionMethod === 8) {
        documentXmlBytes = await inflateRaw(rawSlice);
      } else {
        throw new Error(`Không hỗ trợ phương thức nén ZIP (${compressionMethod}) trong file .docx.`);
      }
      break;
    }

    cdOffset += 46 + nameLen + extraLen + commentLen;
  }

  if (!documentXmlBytes) {
    throw new Error('Không tìm thấy nội dung văn bản (word/document.xml) trong file .docx.');
  }

  const xmlStr = textDecoder.decode(documentXmlBytes);
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
  const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));

  const lines = paragraphs
    .map((p) => {
      const runs = Array.from(p.getElementsByTagName('w:t'));
      return runs.map((t) => t.textContent || '').join('');
    })
    .filter((line) => line.trim().length > 0);

  return lines.join('\n\n').trim();
}

// ============================================================
// 2. DOCX GENERATOR (Word documents for Grading, Parents, Exams)
// ============================================================

type DocxBlock =
  | { type: 'title'; text: string }
  | { type: 'subtitle'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'p'; text: string; boldPrefix?: string; italic?: boolean }
  | { type: 'bullet'; text: string; boldPrefix?: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

function renderDocxBlock(block: DocxBlock): string {
  if (block.type === 'title') {
    return `<w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="80"/></w:pPr>
      <w:r><w:rPr><w:b/><w:color w:val="1E3A8A"/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(block.text)}</w:t></w:r>
    </w:p>`;
  }

  if (block.type === 'subtitle') {
    return `<w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="200"/></w:pPr>
      <w:r><w:rPr><w:i/><w:color w:val="475569"/><w:sz w:val="22"/></w:rPr><w:t>${escapeXml(block.text)}</w:t></w:r>
    </w:p>`;
  }

  if (block.type === 'h2') {
    return `<w:p>
      <w:pPr>
        <w:spacing w:before="220" w:after="100"/>
        <w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr>
      </w:pPr>
      <w:r><w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="26"/></w:rPr><w:t>${escapeXml(block.text)}</w:t></w:r>
    </w:p>`;
  }

  if (block.type === 'bullet') {
    return `<w:p>
      <w:pPr><w:ind w:left="360"/><w:spacing w:before="40" w:after="60"/></w:pPr>
      <w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">• </w:t></w:r>
      ${
        block.boldPrefix
          ? `<w:r><w:rPr><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(block.boldPrefix)} </w:t></w:r>`
          : ''
      }
      <w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(block.text)}</w:t></w:r>
    </w:p>`;
  }

  if (block.type === 'table') {
    const colCount = Math.max(1, block.headers.length);
    const colWidth = Math.floor(9360 / colCount);
    const makeRow = (cells: string[], isHeader: boolean) => `<w:tr>
      ${cells
        .map(
          (cell) => `<w:tc>
        <w:tcPr>
          <w:tcW w:w="${colWidth}" w:type="dxa"/>
          ${isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="EFF6FF"/>' : ''}
          <w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>
        </w:tcPr>
        <w:p>
          <w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr>
          <w:r><w:rPr>${isHeader ? '<w:b/><w:color w:val="1E3A8A"/>' : ''}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${escapeXml(cell)}</w:t></w:r>
        </w:p>
      </w:tc>`
        )
        .join('')}
    </w:tr>`;

    return `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="9360" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
      </w:tblPr>
      ${makeRow(block.headers, true)}
      ${block.rows.map((r) => makeRow(r, false)).join('')}
    </w:tbl>`;
  }

  return `<w:p>
    <w:pPr><w:spacing w:before="60" w:after="80" w:line="276" w:lineRule="auto"/></w:pPr>
    ${
      block.boldPrefix
        ? `<w:r><w:rPr><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(block.boldPrefix)} </w:t></w:r>`
        : ''
    }
    <w:r><w:rPr>${block.italic ? '<w:i/>' : ''}<w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(block.text)}</w:t></w:r>
  </w:p>`;
}

function buildDocxBlob(blocks: DocxBlock[]): Blob {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="24"/>
        <w:color w:val="0F172A"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${blocks.map(renderDocxBlock).join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return createZipBlob(
    [
      { path: '[Content_Types].xml', content: contentTypes },
      { path: '_rels/.rels', content: rootRels },
      { path: 'word/_rels/document.xml.rels', content: docRels },
      { path: 'word/styles.xml', content: stylesXml },
      { path: 'word/document.xml', content: documentXml },
    ],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

export function generateGradingReportDocx(submission: GradedSubmission): Blob {
  const { result } = submission;
  const blocks: DocxBlock[] = [
    { type: 'title', text: 'PHIẾU CHẤM BÀI TỰ LUẬN 4 TẦNG — NGỮ VĂN THCS' },
    { type: 'subtitle', text: 'Ươm mầm văn hay cùng cô Thẩm · Chương trình GDPT 2018' },
    {
      type: 'table',
      headers: ['Học sinh', 'Lớp / Khối', 'Thể loại', 'Điểm dự đoán', 'Nguyên bản'],
      rows: [
        [
          submission.studentName,
          `${submission.className} (Khối ${submission.gradeLevel})`,
          submission.genre,
          `${result.scores.predictedScore.toFixed(1)} / 10`,
          `${result.plagiarismCheck.originalityScore}%`,
        ],
      ],
    },
    { type: 'p', boldPrefix: 'Đề bài:', text: submission.title },
    { type: 'p', boldPrefix: 'Ngày nộp:', text: `${submission.submittedAt} (${submission.wordCount} từ)` },
    { type: 'p', boldPrefix: 'Đối chiếu GDPT 2018:', text: result.generalInfo.gdpt2018Alignment },

    { type: 'h2', text: '1. Bảng Điểm Rubric 5 Tiêu Chí' },
    {
      type: 'table',
      headers: ['Chính tả', 'Ngữ pháp', 'Cấu trúc', 'Nội dung', 'Cảm xúc'],
      rows: [
        [
          `${result.scores.spelling.toFixed(1)}/10`,
          `${result.scores.grammar.toFixed(1)}/10`,
          `${result.scores.structure.toFixed(1)}/10`,
          `${result.scores.content.toFixed(1)}/10`,
          `${result.scores.emotion.toFixed(1)}/10`,
        ],
      ],
    },

    { type: 'h2', text: '2. Phân Tích Chuyên Sâu 4 Tầng' },
    { type: 'p', boldPrefix: 'Tầng 1 — Kỹ thuật & Từ Hán–Việt:', text: result.layers.technical.summary },
    ...result.layers.technical.issues.map(
      (i): DocxBlock => ({
        type: 'bullet',
        boldPrefix: `“${i.excerpt}”:`,
        text: `${i.issue} → ${i.suggestion}${i.hanVietNote ? ` (Hán–Việt: ${i.hanVietNote})` : ''}`,
      })
    ),
    { type: 'p', boldPrefix: 'Tầng 2 — Cấu trúc:', text: `Mở bài: ${result.layers.structure.openingStatus} | Thân bài: ${result.layers.structure.bodyStatus} | Kết bài: ${result.layers.structure.conclusionStatus}. ${result.layers.structure.coherenceFeedback}` },
    { type: 'p', boldPrefix: 'Tầng 3 — Nội dung & Sắc thái:', text: `${result.layers.contentAndTone.argumentDepth} ${result.layers.contentAndTone.emotionalNuance}` },
    {
      type: 'p',
      boldPrefix: 'Biện pháp tu từ ghi nhận:',
      text: result.layers.contentAndTone.literaryDevicesDetected.join(', ') || 'Cần bổ sung thêm biện pháp tu từ.',
    },

    { type: 'h2', text: '3. Câu Hỏi Gợi Mở Socratic (Tự hoàn thiện bài)' },
    ...result.layers.socraticSuggestions.map(
      (s): DocxBlock => ({
        type: 'bullet',
        boldPrefix: `[${s.paragraphTag}]`,
        text: `${s.question} (${s.purpose})`,
      })
    ),

    { type: 'h2', text: '4. Kết Luận & Lời Phê Giáo Viên' },
    { type: 'p', boldPrefix: 'Nhận xét sơ khảo:', text: result.conclusionAdvice },
    {
      type: 'p',
      boldPrefix: 'Lời phê của cô Thẩm:',
      text: submission.teacherNote || '(Chưa ghi lời phê bổ sung)',
      italic: !submission.teacherNote,
    },
    { type: 'p', text: 'Chữ ký Giáo viên bộ môn: ______________________     Chữ ký Phụ huynh: ______________________' },
  ];

  return buildDocxBlob(blocks);
}

export function generateParentReportDocx(params: {
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  parentName?: string;
  submissions: GradedSubmission[];
  aiReport: ProgressReportResult | null;
}): Blob {
  const { studentName, className, gradeLevel, parentName, submissions, aiReport } = params;
  const avg =
    submissions.length > 0
      ? (
          submissions.reduce((s, x) => s + x.result.scores.predictedScore, 0) /
          submissions.length
        ).toFixed(1)
      : '—';

  const blocks: DocxBlock[] = [
    { type: 'title', text: 'THƯ TRAO ĐỔI TIẾN ĐỘ HỌC TẬP NGỮ VĂN THCS' },
    { type: 'subtitle', text: 'Ươm mầm văn hay cùng cô Thẩm · Cầu nối Gia đình – Nhà trường' },
    {
      type: 'p',
      boldPrefix: 'Kính gửi:',
      text: parentName ? `Quý Phụ huynh ${parentName} (phụ huynh em ${studentName})` : `Quý Phụ huynh em ${studentName}`,
    },
    {
      type: 'p',
      boldPrefix: 'Thông tin học sinh:',
      text: `${studentName} · Lớp ${className} (Khối ${gradeLevel}) · Điểm trung bình gần đây: ${avg}/10 (${submissions.length} bài viết).`,
    },
  ];

  if (aiReport) {
    blocks.push(
      { type: 'h2', text: aiReport.headline },
      { type: 'p', text: aiReport.competencySummary },
      { type: 'h2', text: 'Lộ trình đồng hành tại nhà' },
      ...aiReport.actionPlan.map(
        (p): DocxBlock => ({
          type: 'bullet',
          boldPrefix: `[${p.focusArea} · ${p.timeframe}]`,
          text: p.action,
        })
      ),
      { type: 'h2', text: 'Tủ sách đề xuất cho con' },
      ...aiReport.bookRecommendations.map(
        (b): DocxBlock => ({
          type: 'bullet',
          boldPrefix: `${b.title} (${b.author}):`,
          text: `${b.reason} — Bồi đắp: ${b.skillTarget}`,
        })
      ),
      { type: 'p', boldPrefix: 'Gợi ý trò chuyện cuối tuần:', text: aiReport.conversationPromptForHome, italic: true }
    );
  }

  blocks.push({ type: 'h2', text: 'Nhật ký các bài viết gần đây' });
  for (const sub of submissions.slice(0, 5)) {
    blocks.push({
      type: 'bullet',
      boldPrefix: `${sub.title} (${sub.result.scores.predictedScore.toFixed(1)}/10):`,
      text: `${sub.teacherNote || sub.result.conclusionAdvice}`,
    });
  }

  return buildDocxBlob(blocks);
}

export function generateExamDocx(exam: GeneratedExam): Blob {
  const blocks: DocxBlock[] = [
    { type: 'title', text: exam.title.toUpperCase() },
    {
      type: 'subtitle',
      text: `Môn Ngữ văn Lớp ${exam.gradeLevel} (GDPT 2018) · Thời gian làm bài: ${exam.durationMinutes} phút · Ươm mầm văn hay cùng cô Thẩm`,
    },
    { type: 'p', boldPrefix: 'Ma trận & Mục tiêu:', text: exam.gdpt2018MatrixNote, italic: true },
    { type: 'h2', text: 'PHẦN I. ĐỌC HIỂU (4,0 điểm)' },
    { type: 'p', boldPrefix: 'Đọc văn bản sau:', text: `${exam.readingPassage.title} (${exam.readingPassage.source})` },
    ...exam.readingPassage.content.split(/\n+/).map((line): DocxBlock => ({ type: 'p', text: line })),
    ...exam.readingQuestions.map(
      (q): DocxBlock => ({
        type: 'p',
        boldPrefix: `Câu ${q.questionNumber} (${q.points.toFixed(1)} điểm — ${q.level}):`,
        text: q.question,
      })
    ),
    { type: 'h2', text: `PHẦN II. VIẾT (${exam.writingPrompt.points.toFixed(1)} điểm)` },
    { type: 'p', text: exam.writingPrompt.prompt },
    { type: 'h2', text: 'HƯỚNG DẪN CHẤM & BIỂU ĐIỂM (DÀNH CHO GIÁO VIÊN)' },
    ...exam.readingQuestions.map(
      (q): DocxBlock => ({
        type: 'bullet',
        boldPrefix: `Câu ${q.questionNumber} (${q.points.toFixed(1)}đ):`,
        text: q.answerGuide,
      })
    ),
    { type: 'p', boldPrefix: 'Hướng dẫn chấm phần Viết:', text: '' },
    ...exam.writingPrompt.rubricOutline.map(
      (r): DocxBlock => ({ type: 'bullet', text: r })
    ),
  ];

  return buildDocxBlob(blocks);
}

// ============================================================
// 3. PPTX GENERATOR (16:9 PowerPoint presentation for lessons)
// ============================================================

function buildPptxSlideXml(params: {
  slideNumber: number;
  totalSlides: number;
  title: string;
  subtitle?: string;
  bullets: string[];
  socraticQuestion?: string;
  isCover?: boolean;
}): string {
  const { slideNumber, totalSlides, title, subtitle, bullets, socraticQuestion, isCover } = params;

  const bulletParagraphs = bullets
    .slice(0, 6)
    .map(
      (line) => `<a:p>
        <a:pPr marL="285750" indent="-228600" algn="l"><a:spcBef><a:spcPts val="1000"/></a:spcBef><a:buChar char="•"/></a:pPr>
        <a:r><a:rPr lang="vi-VN" sz="2000" dirty="0"><a:solidFill><a:srgbClr val="1E293B"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r>
      </a:p>`
    )
    .join('');

  if (isCover) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="AccentBar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="914400" y="1371600"/><a:ext cx="1400000" cy="91440"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="3B82F6"/></a:solidFill>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="CoverTitle"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="1700000"/><a:ext cx="10363200" cy="2200000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="vi-VN" sz="4000" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Georgia"/></a:rPr><a:t>${escapeXml(title)}</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="CoverSubtitle"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="4050000"/><a:ext cx="10363200" cy="1400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="vi-VN" sz="2000"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(subtitle || '')}</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="F8FAFC"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="TopBanner"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="1280000"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="1E3A8A"/></a:solidFill>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="SlideTitle"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="685800" y="220000"/><a:ext cx="10800000" cy="840000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="vi-VN" sz="2800" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Georgia"/></a:rPr><a:t>${escapeXml(title)}</a:t></a:r></a:p>
          ${subtitle ? `<a:p><a:r><a:rPr lang="vi-VN" sz="1500"><a:solidFill><a:srgbClr val="DBEAFE"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(subtitle)}</a:t></a:r></a:p>` : ''}
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="BulletsBody"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="685800" y="1550000"/><a:ext cx="10800000" cy="${socraticQuestion ? '3500000' : '4600000'}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          ${bulletParagraphs}
        </p:txBody>
      </p:sp>
      ${
        socraticQuestion
          ? `<p:sp>
        <p:nvSpPr><p:cNvPr id="5" name="SocraticBox"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="685800" y="5200000"/><a:ext cx="10800000" cy="1000000"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="EFF6FF"/></a:solidFill>
          <a:ln w="12700"><a:solidFill><a:srgbClr val="93C5FD"/></a:solidFill></a:ln>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" lIns="180000" rIns="180000" tIns="120000" bIns="120000"/>
          <a:lstStyle/>
          <a:p>
            <a:r><a:rPr lang="vi-VN" sz="1600" b="1"><a:solidFill><a:srgbClr val="1D4ED8"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t xml:space="preserve">Câu hỏi gợi mở Socratic: </a:t></a:r>
            <a:r><a:rPr lang="vi-VN" sz="1600" i="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(socraticQuestion)}</a:t></a:r>
          </a:p>
        </p:txBody>
      </p:sp>`
          : ''
      }
      <p:sp>
        <p:nvSpPr><p:cNvPr id="6" name="Footer"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="685800" y="6350000"/><a:ext cx="10800000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="vi-VN" sz="1200"><a:solidFill><a:srgbClr val="64748B"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(`Ươm mầm văn hay cùng cô Thẩm · Slide ${slideNumber}/${totalSlides}`)}</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export function generateLecturePptx(deck: GeneratedSlideDeck): Blob {
  const allSlides = [
    {
      title: deck.deckTitle,
      subtitle: `${deck.subtitle}\nMục tiêu GDPT 2018: ${deck.gdpt2018Objective}`,
      bullets: [] as string[],
      socraticQuestion: undefined as string | undefined,
      isCover: true,
    },
    ...deck.slides.map((s) => ({
      title: `${s.slideNumber}. ${s.title}`,
      subtitle: s.subtitle,
      bullets: s.bullets,
      socraticQuestion: s.socraticQuestion,
      isCover: false,
    })),
  ];

  const totalSlides = allSlides.length;

  const slideOverrides = allSlides
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('\n  ');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const slideIdLst = allSlides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join('');

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${slideIdLst}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;

  const presRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${allSlides
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    )
    .join('\n  ')}
</Relationships>`;

  const slideMasterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

  const slideMasterRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

  const slideLayoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

  const slideLayoutRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="CoThamEditorial">
  <a:themeElements>
    <a:clrScheme name="CoThamEditorial">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E3A8A"/></a:dk2>
      <a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="1D4ED8"/></a:accent1>
      <a:accent2><a:srgbClr val="059669"/></a:accent2>
      <a:accent3><a:srgbClr val="D97706"/></a:accent3>
      <a:accent4><a:srgbClr val="7C3AED"/></a:accent4>
      <a:accent5><a:srgbClr val="0284C7"/></a:accent5>
      <a:accent6><a:srgbClr val="E11D48"/></a:accent6>
      <a:hlink><a:srgbClr val="1D4ED8"/></a:hlink>
      <a:folHlink><a:srgbClr val="4338CA"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="CoThamFonts">
      <a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Default">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

  const slideRelXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`;

  const entries: ZipEntryInput[] = [
    { path: '[Content_Types].xml', content: contentTypes },
    { path: '_rels/.rels', content: rootRels },
    { path: 'ppt/presentation.xml', content: presentationXml },
    { path: 'ppt/_rels/presentation.xml.rels', content: presRels },
    { path: 'ppt/slideMasters/slideMaster1.xml', content: slideMasterXml },
    { path: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', content: slideMasterRels },
    { path: 'ppt/slideLayouts/slideLayout1.xml', content: slideLayoutXml },
    { path: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', content: slideLayoutRels },
    { path: 'ppt/theme/theme1.xml', content: themeXml },
  ];

  allSlides.forEach((slide, idx) => {
    entries.push({
      path: `ppt/slides/slide${idx + 1}.xml`,
      content: buildPptxSlideXml({
        slideNumber: idx + 1,
        totalSlides,
        title: slide.title,
        subtitle: slide.subtitle,
        bullets: slide.bullets,
        socraticQuestion: slide.socraticQuestion,
        isCover: slide.isCover,
      }),
    });
    entries.push({
      path: `ppt/slides/_rels/slide${idx + 1}.xml.rels`,
      content: slideRelXml,
    });
  });

  return createZipBlob(
    entries,
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  );
}
