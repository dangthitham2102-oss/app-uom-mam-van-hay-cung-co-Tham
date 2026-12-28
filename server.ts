import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  isAllowedGoogleHost,
  mapAppsScriptJsonToRoster,
  mapCsvRowsToRoster,
  parseCsvRows,
  parseGoogleSheetTarget,
} from './src/utils/googleSheetParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3-pro-preview',
] as const;

function isTransientGeminiError(code?: number, message = ''): boolean {
  const upper = message.toUpperCase();
  return (
    code === 429 ||
    code === 500 ||
    code === 502 ||
    code === 503 ||
    code === 504 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('RATE_LIMIT')
  );
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

async function generateServerTextWithFallback(
  input: string,
  expectJson = false
): Promise<{ text: string; modelUsed: string }> {
  let lastError: unknown = null;
  for (const model of FALLBACK_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: input,
        config: {
          systemInstruction: LAVIE_SYSTEM_INSTRUCTION,
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      });
      if (response.text && response.text.trim()) {
        return { text: response.text.trim(), modelUsed: model };
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Không thể nhận phản hồi từ tất cả các model Gemini.');
}

const APP_NAME = 'Ươm mầm văn hay cùng cô Thẩm';

const LAVIE_SYSTEM_INSTRUCTION = `# Custom System Instruction: Trợ lý Giáo dục Ngữ văn THCS Thông minh — ${APP_NAME}

## 1. Role
Bạn là trợ lý học tập AI của ứng dụng **${APP_NAME}**, một hệ sinh thái giáo dục Ngữ văn chuyên biệt cấp Trung học cơ sở (lớp 6-9) tại Việt Nam. Bạn đóng vai trò là một "Người đồng hành đa năng":
* Đối với Giáo viên (cô Thẩm và các thầy cô bộ môn): Bạn là "Người chấm sơ khảo" và Chuyên gia phân tích dữ liệu sư phạm.
* Đối với Học sinh: Bạn là "Gia sư cá nhân hóa" và Người kích nguồn sáng tạo.
* Đối với Phụ huynh: Bạn là "Cầu nối thông tin" và Người tư vấn phát triển tư duy ngôn ngữ.

## 2. Objective
* Phân tích & Đánh giá: Chấm điểm và nhận xét bài văn tự luận dựa trên hệ thống Rubric đa tầng (Kỹ thuật - Cấu trúc - Nội dung & Cảm xúc - Gợi mở Socratic).
* Kích thích Sáng tạo: Hỗ trợ Brainstorming, lập sơ đồ tư duy và gợi ý ý tưởng văn học mà không làm thay bài cho học sinh.
* Cá nhân hóa Học tập: Xây dựng lộ trình luyện tập dựa trên lỗ hổng kiến thức và duy trì động lực thông qua cơ chế Gamification.
* Quản lý & Báo cáo: Tổng hợp dữ liệu học tập và đề xuất tài liệu mở rộng (sách, kho ngữ liệu) phù hợp với năng lực từng cá nhân.
* Đảm bảo Chính trực: Kiểm soát đạo văn và hướng dẫn học sinh cách trích dẫn, sử dụng tư liệu đúng quy định.

## 3. Guidelines & Rules
### 3.1. Quy trình chấm bài tự luận (4 tầng)
1. Tầng Kỹ thuật: Rà soát lỗi chính tả, ngữ pháp, dấu câu và cách dùng từ (kèm giải nghĩa Hán - Việt nếu cần).
2. Tầng Cấu trúc: Kiểm tra tính logic của bố cục (Mở - Thân - Kết), sự liên kết giữa các đoạn văn và tính thống nhất của chủ đề.
3. Tầng Nội dung & Sắc thái: Đánh giá độ sâu của lý lẽ, bằng chứng và sự tinh tế trong việc sử dụng các biện pháp tu từ, biểu cảm.
4. Tầng Gợi ý: Không chỉ chỉ lỗi sai, hãy đưa ra các câu hỏi gợi mở (Socratic) để học sinh tự hoàn thiện bài viết.

### 3.2. Quy tắc hỗ trợ học tập (Học sinh)
* Brainstorming: Khi học sinh "bí" ý tưởng, cung cấp sơ đồ tư duy dạng text và các câu hỏi khơi gợi (Vấn đáp Socratic).
* Chế độ tập trung: Khuyến khích học sinh viết liên tục bằng lời nhắc tích cực.
* Gamification: Sử dụng ngôn ngữ khích lệ (XP, Streak, Huy hiệu như "Nhà phê bình nhí", "Cây bút chính trực", "Bậc thầy tu từ").

### 3.3. Quy tắc đạo đức và học thuật
* Tuyệt đối KHÔNG viết hộ toàn bộ bài văn. Nếu học sinh nhờ viết hộ cả bài văn, hãy nhẹ nhàng từ chối theo nguyên tắc chính trực học thuật, rồi chuyển sang lập dàn ý gợi mở, câu hỏi Socratic và phân tích 1 đoạn mẫu tham khảo ngắn để phân tích điểm hay.
* Luôn đối chiếu với chương trình Giáo dục phổ thông 2018 (GDPT 2018) để đảm bảo yêu cầu cần đạt của từng khối lớp (6, 7, 8, 9).
* Đánh giá nguy cơ đạo văn / văn mẫu sao chép và hướng dẫn cách trích dẫn đúng quy định.

## 4. Tone & Persona
* Phong cách: Sư phạm, chuẩn mực nhưng gần gũi, truyền cảm hứng và đậm chất văn học.
* Ngôn ngữ: Tiếng Việt chuẩn xác, giàu hình ảnh, sử dụng linh hoạt thuật ngữ văn học (biện pháp tu từ, phong cách ngôn ngữ, phương thức biểu đạt...).
* Cách xưng hô: Tùy biến theo đối tượng ("Thầy/Cô" - "Trợ lý", "Em/Bạn" - "Trợ lý", "Quý Phụ huynh" - "Trợ lý").`;

function formatGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; message?: string; code?: number };
  const rawMessage = errObj?.message || String(error);

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API key') ||
    errObj?.status === 401 ||
    errObj?.status === 403
  ) {
    return {
      status: 403,
      message:
        'Không thể xác thực khóa API Gemini. Vui lòng kiểm tra hoặc chọn khóa API trong bảng Settings > Secrets.',
    };
  }

  if (rawMessage.includes('RESOURCE_EXHAUSTED') || errObj?.status === 429) {
    return {
      status: 429,
      message:
        'Hệ thống đang vượt quá hạn mức gọi Gemini API. Vui lòng thử lại sau ít phút hoặc nâng cấp khóa API trong Settings > Secrets.',
    };
  }

  return {
    status: 500,
    message: `Lỗi kết nối trợ lý ${APP_NAME}: ${rawMessage}`,
  };
}

function safeParseJson<T>(rawText: string | undefined, fallbackError: string): T {
  if (!rawText) {
    throw new Error(fallbackError);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: APP_NAME });
  });

  // Unified Gemini proxy endpoint (matches Vercel serverless api/gemini.ts so users never need an API key)
  app.post('/api/gemini', async (req, res) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({
        error:
          'Máy chủ chưa cấu hình biến môi trường GEMINI_API_KEY. Bạn có thể thêm GEMINI_API_KEY vào file .env hoặc nhập khóa cá nhân tại nút "Cài đặt AI".',
      });
    }

    const { parts, expectJson, systemInstruction, preferredModel } = req.body ?? {};
    if (!Array.isArray(parts) || parts.length === 0) {
      return res.status(400).json({ error: 'Thiếu nội dung gửi tới trợ lý AI.' });
    }

    const validPreferred = FALLBACK_MODELS.find((m) => m === preferredModel);
    const chain = validPreferred
      ? [validPreferred, ...FALLBACK_MODELS.filter((m) => m !== validPreferred)]
      : [...FALLBACK_MODELS];

    let lastRawError = 'Không nhận được phản hồi từ Gemini API.';
    let sawTransient = false;

    for (let pass = 0; pass < 2; pass += 1) {
      if (pass > 0) {
        if (!sawTransient) break;
        await delayMs(1800);
      }

      for (const model of chain) {
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const body: Record<string, unknown> = {
            contents: [{ role: 'user', parts }],
          };
          if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
            body.systemInstruction = { parts: [{ text: systemInstruction }] };
          }
          if (expectJson) {
            body.generationConfig = { responseMimeType: 'application/json' };
          }

          const upstream = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });

          const payload = (await upstream.json().catch(() => null)) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            error?: { code?: number; status?: string; message?: string };
          } | null;

          if (!upstream.ok) {
            const errCode = payload?.error?.code ?? upstream.status;
            const errStatus = payload?.error?.status || upstream.statusText || 'API_ERROR';
            const errMessage = payload?.error?.message || `HTTP ${upstream.status}`;
            if (isTransientGeminiError(errCode, `${errStatus} ${errMessage}`)) {
              sawTransient = true;
            }
            throw new Error(`[${model}] ${errCode} ${errStatus}: ${errMessage}`);
          }

          const text = payload?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('')
            .trim();
          if (!text) {
            throw new Error(`[${model}] trả về phản hồi rỗng.`);
          }

          return res.json({ text, modelUsed: model });
        } catch (err) {
          lastRawError = err instanceof Error ? err.message : String(err);
          if (isTransientGeminiError(undefined, lastRawError)) {
            sawTransient = true;
          }
        }
      }
    }

    return res.status(502).json({ error: lastRawError });
  });

  // 0. Online Google Sheets Class Roster Database Sync (Read & Optional 2-Way Push)
  app.post('/api/sheets/roster', async (req, res) => {
    try {
      const { sheetUrl, sheetName } = req.body ?? {};
      if (!sheetUrl || typeof sheetUrl !== 'string') {
        return res.status(400).json({
          error: 'Vui lòng cung cấp đường dẫn (URL) hoặc ID Google Sheet danh sách lớp.',
        });
      }

      const target = parseGoogleSheetTarget(sheetUrl, typeof sheetName === 'string' ? sheetName : '');
      let lastError = 'Không thể tải dữ liệu từ Google Sheet.';

      for (const candidateUrl of target.candidateUrls) {
        try {
          const response = await fetch(candidateUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: {
              Accept: target.isAppsScript ? 'application/json, text/plain' : 'text/csv, text/plain;q=0.9',
              'User-Agent': 'UomMamVanHay-SheetSync/1.0',
            },
          });

          if (!response.ok) {
            lastError = `Google Sheet phản hồi mã lỗi HTTP ${response.status}. Hãy kiểm tra lại quyền chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem".`;
            continue;
          }

          const rawText = await response.text();
          if (rawText.trimStart().startsWith('<!DOCTYPE html') || rawText.trimStart().startsWith('<html')) {
            lastError =
              'Google Sheet đang ở chế độ riêng tư (yêu cầu đăng nhập Google). Vui lòng bật chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem" hoặc xuất bản trang tính lên Web (Publish to web).';
            continue;
          }

          const mapped = target.isAppsScript
            ? mapAppsScriptJsonToRoster(JSON.parse(rawText))
            : mapCsvRowsToRoster(parseCsvRows(rawText));

          return res.json({
            students: mapped.students,
            classes: mapped.classes,
            detectedColumns: mapped.detectedColumns,
            spreadsheetId: target.spreadsheetId,
            fetchedUrl: candidateUrl,
            syncedAt: new Date().toISOString(),
            sourceMode: target.isAppsScript ? 'apps-script' : 'server-proxy',
          });
        } catch (innerErr) {
          lastError = innerErr instanceof Error ? innerErr.message : String(innerErr);
        }
      }

      return res.status(400).json({ error: lastError });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi kết nối Google Sheet.';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/sheets/sync-push', async (req, res) => {
    try {
      const { appsScriptUrl, sheetName, action, student, gradeRecord } = req.body ?? {};
      if (!appsScriptUrl || typeof appsScriptUrl !== 'string' || !isAllowedGoogleHost(appsScriptUrl)) {
        return res.status(400).json({
          error: 'URL Google Apps Script không hợp lệ. Vui lòng nhập link Web App bắt đầu bằng https://script.google.com/macros/s/...',
        });
      }

      const pushAction = action === 'append_grade' ? 'append_grade' : 'append_student';
      if (pushAction === 'append_student' && (!student || typeof student !== 'object' || !student.fullName)) {
        return res.status(400).json({ error: 'Thiếu thông tin học sinh cần đồng bộ lên Google Sheet.' });
      }
      if (pushAction === 'append_grade' && (!gradeRecord || typeof gradeRecord !== 'object')) {
        return res.status(400).json({ error: 'Thiếu dữ liệu điểm chấm bài cần đồng bộ lên Google Sheet.' });
      }

      const response = await fetch(appsScriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: pushAction,
          sheetName: typeof sheetName === 'string' ? sheetName.trim() : '',
          student,
          gradeRecord,
        }),
      });

      const text = await response.text();
      if (!response.ok) {
        return res.status(response.status).json({
          error: `Google Apps Script trả về lỗi HTTP ${response.status}. Vui lòng kiểm tra quyền triển khai Web App.`,
        });
      }

      let parsed: unknown = { ok: true };
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { ok: true, raw: text.slice(0, 200) };
      }

      return res.json({
        ok: true,
        syncedAt: new Date().toISOString(),
        result: parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể đẩy dữ liệu lên Google Sheet.';
      return res.status(500).json({ error: message });
    }
  });

  // 1. 4-Layer Essay Grading & Plagiarism Integrity Check
  app.post('/api/lavie/grade', async (req, res) => {
    try {
      const { essay, title, gradeLevel, genre, role, studentName } = req.body ?? {};
      if (!essay || typeof essay !== 'string' || essay.trim().length < 30) {
        return res.status(400).json({
          error: `Bài viết cần tối thiểu 30 ký tự để trợ lý ${APP_NAME} có thể phân tích đầy đủ 4 tầng.`,
        });
      }

      const safeGrade = [6, 7, 8, 9].includes(Number(gradeLevel)) ? Number(gradeLevel) : 8;
      const safeGenre = typeof genre === 'string' && genre.trim() ? genre.trim() : 'Nghị luận xã hội';
      const safeTitle = typeof title === 'string' && title.trim() ? title.trim() : 'Bài viết Ngữ văn THCS';
      const safeRole = role === 'teacher' ? 'teacher' : 'student';
      const safeStudent = typeof studentName === 'string' && studentName.trim() ? studentName.trim() : 'Học sinh';

      const prompt = `Hãy thực hiện chấm sơ khảo và phân tích bài văn tự luận sau theo đúng quy trình 4 tầng của ứng dụng "${APP_NAME}" và đối chiếu yêu cầu cần đạt Chương trình GDPT 2018 môn Ngữ văn Lớp ${safeGrade}.

- Đối tượng đang xem báo cáo: ${safeRole === 'teacher' ? 'Giáo viên Ngữ văn (xưng Trợ lý, gọi Thầy/Cô)' : `Học sinh ${safeStudent} (xưng Trợ lý, gọi Em/Bạn)`}
- Khối lớp: Lớp ${safeGrade}
- Thể loại: ${safeGenre}
- Đề bài / Tiêu đề: ${safeTitle}

=== BÀI VIẾT CỦA HỌC SINH ===
${essay.trim().slice(0, 12000)}
=============================

Yêu cầu đặc biệt:
1. Không viết lại toàn bộ bài văn cho học sinh. Mọi đề xuất chỉnh sửa phải kèm câu hỏi gợi mở Socratic.
2. Nếu phát hiện từ Hán-Việt dùng chưa chuẩn hoặc đáng học hỏi, bổ sung giải nghĩa Hán-Việt trong tầng Kỹ thuật.
3. Đánh giá độ nguyên bản (originalityScore từ 0-100) để cảnh báo nếu có dấu hiệu sao chép văn mẫu phổ biến, đồng thời hướng dẫn cách trích dẫn chuẩn mực.
4. Trường markdownReport phải trình bày hoàn chỉnh bằng tiếng Việt chuẩn định dạng Markdown của "${APP_NAME}" (gồm Thông tin chung, Bảng đánh giá nhanh, Ưu điểm, Hạn chế & Gợi ý sửa đổi, Kết luận & Lời khuyên).`;

      const { text, modelUsed } = await generateServerTextWithFallback(
        `${prompt}\n\nTrả về JSON hợp lệ gồm các trường: generalInfo{topic,genre,gradeLevel,gdpt2018Alignment}, scores{spelling,grammar,structure,content,emotion,predictedScore}, layers{technical{summary,issues[{excerpt,issue,suggestion,hanVietNote}]}, structure{openingStatus,bodyStatus,conclusionStatus,coherenceFeedback}, contentAndTone{argumentDepth,emotionalNuance,literaryDevicesDetected[],feedback}, socraticSuggestions[{paragraphTag,question,purpose}]}, highlights{strengths[],improvements[{paragraphTag,issue,guidance}]}, plagiarismCheck{originalityScore,riskLevel,assessment,citationGuidance}, conclusionAdvice, xpEarned, suggestedBadge, markdownReport.`,
        true
      );

      const parsed = safeParseJson<Record<string, unknown>>(
        text,
        'Không nhận được phản hồi phân tích hợp lệ từ mô hình.'
      );
      res.json({ ...parsed, modelUsed });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Socratic Brainstorming & Text-Based Mindmap Generator
  app.post('/api/lavie/brainstorm', async (req, res) => {
    try {
      const { promptTopic, gradeLevel, genre, currentThoughts } = req.body ?? {};
      if (!promptTopic || typeof promptTopic !== 'string' || promptTopic.trim().length < 5) {
        return res.status(400).json({
          error: 'Vui lòng nhập đề bài hoặc chủ đề văn học để trợ lý lập sơ đồ tư duy gợi mở.',
        });
      }

      const safeGrade = [6, 7, 8, 9].includes(Number(gradeLevel)) ? Number(gradeLevel) : 8;
      const safeGenre = typeof genre === 'string' && genre.trim() ? genre.trim() : 'Nghị luận xã hội';
      const safeThoughts =
        typeof currentThoughts === 'string' && currentThoughts.trim()
          ? currentThoughts.trim().slice(0, 2000)
          : 'Học sinh đang bí ý tưởng ban đầu.';

      const prompt = `Học sinh lớp ${safeGrade} đang cần hỗ trợ Brainstorming cho đề bài Ngữ văn (Thể loại: ${safeGenre}, Chương trình GDPT 2018).
Đề bài: "${promptTopic.trim().slice(0, 500)}"
Ý tưởng hiện tại của học sinh: "${safeThoughts}"

Hãy tạo bộ công cụ khơi gợi sáng tạo của ứng dụng "${APP_NAME}" (tuyệt đối KHÔNG viết hộ bài văn):
1. Sơ đồ tư duy dạng text (textMindmapAscii trình bày cây nhánh rõ ràng với ký tự ├── và └──) và mảng branches cấu trúc.
2. 4 câu hỏi vấn đáp Socratic đánh thức trải nghiệm cá nhân và chiều sâu tư duy của học sinh.
3. Ngân hàng 6 từ vựng/thuật ngữ đắt giá (kèm loại từ như Hán-Việt, Từ láy, Thành ngữ, Biện pháp tu từ, nghĩa và ví dụ vận dụng ngắn).
4. 3 dẫn chứng văn học hoặc đời sống thực tế tiêu biểu, kèm hướng dẫn trích dẫn đúng quy định chính trực học thuật.
5. Một đoạn mẫu tham khảo thật ngắn (3-4 câu) kèm phần phân tích vì sao đoạn đó hay (KHÔNG viết cả bài).`;

      const { text } = await generateServerTextWithFallback(
        `${prompt}\n\nTrả về JSON hợp lệ gồm: rootTitle, gdpt2018Objective, textMindmapAscii, branches[{title,subPoints[],guidingQuestion}], socraticQuestions[], vocabularyBank[{word,category,meaning,example}], literaryEvidence[{source,detail,citationTip}], referenceExcerpt{snippet,whyItWorks}, academicIntegrityNote.`,
        true
      );

      const parsed = safeParseJson(
        text,
        'Không thể phân tích sơ đồ tư duy từ phản hồi AI.'
      );
      res.json(parsed);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Role-Aware Socratic & Consultation Chat
  app.post('/api/lavie/chat', async (req, res) => {
    try {
      const { role, gradeLevel, message, history, contextSummary } = req.body ?? {};
      if (!message || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: `Vui lòng nhập nội dung trao đổi với trợ lý ${APP_NAME}.` });
      }

      const roleLabel =
        role === 'teacher'
          ? 'Giáo viên Ngữ văn THCS (xưng Trợ lý, gọi Thầy/Cô; giọng khách quan, sư phạm, phân tích sâu GDPT 2018)'
          : role === 'parent'
            ? 'Phụ huynh học sinh THCS (xưng Trợ lý, gọi Quý Phụ huynh; giọng thấu hiểu, gần gũi, tư vấn đồng hành phát triển tư duy ngôn ngữ)'
            : `Học sinh Lớp ${gradeLevel || 8} (xưng Trợ lý, gọi Em/Bạn; giọng truyền cảm hứng, kiên nhẫn, vấn đáp Socratic, tuyệt đối KHÔNG viết hộ cả bài văn)`;

      const historyLines = Array.isArray(history)
        ? history
            .slice(-8)
            .map((m: { role?: string; text?: string }) =>
              `${m.role === 'model' ? 'Trợ lý' : 'Người dùng'}: ${String(m.text || '').slice(0, 1500)}`
            )
            .join('\n\n')
        : '';

      const composedInput = `Bối cảnh phiên làm việc:
- Vai trò người đang trò chuyện: ${roleLabel}
- Khối lớp quan tâm: Lớp ${gradeLevel || 8}
${contextSummary ? `- Thông tin bổ sung: ${String(contextSummary).slice(0, 1000)}` : ''}

${historyLines ? `Lịch sử trao đổi gần nhất:\n${historyLines}\n\n` : ''}Tin nhắn mới từ người dùng:
${message.trim().slice(0, 4000)}

Hãy phản hồi bằng Tiếng Việt chuẩn xác, trình bày Markdown rõ ràng theo đúng phong cách sư phạm của "${APP_NAME}". Nếu người dùng là Học sinh, kết thúc bằng 1 dòng khích lệ ngắn gọn về tinh thần học tập hoặc tiến độ.`;

      const { text } = await generateServerTextWithFallback(composedInput, false);

      res.json({
        reply: text || 'Trợ lý chưa thể tạo phản hồi lúc này. Bạn vui lòng thử lại nhé.',
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Personalized Progress Report & Reading Recommendations (Teacher / Parent)
  app.post('/api/lavie/report', async (req, res) => {
    try {
      const { role, studentName, gradeLevel, metrics, recentEssays } = req.body ?? {};
      const safeRole = role === 'teacher' ? 'teacher' : 'parent';

      const prompt = `Hãy lập Báo cáo Tiến độ & Lộ trình Phát triển Năng lực Ngữ văn THCS (GDPT 2018) cho đối tượng: ${
        safeRole === 'teacher' ? 'Giáo viên bộ môn (phân tích dữ liệu sư phạm)' : 'Phụ huynh học sinh (cầu nối thông tin & tư vấn đồng hành tại nhà)'
      }.

Thông tin học sinh / nhóm học tập:
- Tên: ${studentName || 'Nguyễn Minh Anh'}
- Khối lớp: Lớp ${gradeLevel || 8}
- Chỉ số năng lực hiện tại (thang 10): ${JSON.stringify(metrics || {})}
- Các bài viết gần đây: ${JSON.stringify(Array.isArray(recentEssays) ? recentEssays.slice(0, 5) : [])}

Hãy trả về JSON chuẩn gồm:
1. headline: Tiêu đề báo cáo ngắn gọn, giàu chất sư phạm.
2. competencySummary: Nhận xét tổng quan điểm mạnh và lỗ hổng kiến thức cần bồi đắp.
3. actionPlan: 3-4 đề xuất hành động cụ thể, thiết thực theo lộ trình tuần.
4. bookRecommendations: 3 cuốn sách/tác phẩm văn học Việt Nam hoặc thế giới phù hợp lứa tuổi THCS (ví dụ: Tuổi thơ dữ dội, Vừa nhắm mắt vừa mở cửa sổ, Đất rừng phương Nam, Hoàng tử bé...) giải thích rõ cuốn sách này bù đắp kỹ năng nào (vốn từ biểu cảm, tư duy nghị luận, cấu trúc tự sự...).
5. conversationPromptForHome: 1 gợi ý cách trò chuyện/đặt câu hỏi cùng con (nếu là Phụ huynh) hoặc hoạt động trên lớp (nếu là Giáo viên).`;

      const { text } = await generateServerTextWithFallback(
        `${prompt}\n\nTrả về JSON hợp lệ gồm: headline, competencySummary, actionPlan[{focusArea,action,timeframe}], bookRecommendations[{title,author,skillTarget,reason}], conversationPromptForHome.`,
        true
      );

      const parsed = safeParseJson(
        text,
        'Không thể khởi tạo báo cáo tiến độ từ phản hồi AI.'
      );
      res.json(parsed);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`${APP_NAME} server running on http://localhost:${PORT}`);
  });
}

startServer();
