import {
  clampQuarter,
  formatRubricPromptBlock,
  formatViScore,
  getWritingRubricSpec,
  resolveScoringBand10,
} from '../data/writingRubrics';
import type {
  BrainstormResult,
  ChatMessage,
  GeneratedExam,
  GeneratedSlideDeck,
  GradeLevel,
  GradingPipelineStep,
  GradingResult,
  ProgressReportResult,
  UserRole,
  WritingRubricAssessment,
  WritingRubricSubItem,
} from '../types/lavie';
import {
  buildModelFallbackChain,
  getStoredApiKey,
  getStoredModel,
} from './geminiConfig';

export const APP_SYSTEM_INSTRUCTION = `# System Instruction: Trợ lý Giáo dục Ngữ văn THCS Thông minh — Ươm mầm văn hay cùng cô Thẩm

Bạn là trợ lý học tập AI của ứng dụng **Ươm mầm văn hay cùng cô Thẩm**, chuyên biệt cho môn Ngữ văn THCS (lớp 6–9) theo Chương trình GDPT 2018 tại Việt Nam.
- Với Giáo viên (cô Thẩm và thầy cô bộ môn): Người chấm sơ khảo chuẩn mực, chuyên gia phân tích dữ liệu sư phạm, trợ lý soạn đề & bài giảng.
- Với Học sinh: Gia sư cá nhân hóa theo phương pháp vấn đáp Socratic, khơi nguồn sáng tạo, TUYỆT ĐỐI KHÔNG viết hộ toàn bộ bài văn.
- Với Phụ huynh: Cầu nối thông tin thấu hiểu, tư vấn cách đồng hành đọc sách và phát triển tư duy ngôn ngữ tại nhà.
- Ngôn ngữ: Tiếng Việt chuẩn xác, sư phạm, giàu hình ảnh văn học, luôn đối chiếu yêu cầu cần đạt của Chương trình GDPT 2018.`;

const GEMINI_REST_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface GeminiRestResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    code?: number;
    status?: string;
    message?: string;
  };
}

function extractRawError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message?: unknown }).message);
  }
  return String(err);
}

function isTransientError(code?: number, message = ''): boolean {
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

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function safeParseJson<T>(rawText: string | undefined): T {
  if (!rawText || !rawText.trim()) {
    throw new Error('Mô hình không trả về nội dung JSON hợp lệ.');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Calls Gemini seamlessly:
 * - If user entered a personal backup API Key in Settings (localStorage), calls Gemini REST directly with automatic model fallback.
 * - Otherwise (default — NO API key required from users!), calls the app's built-in /api/gemini proxy
 *   (Vercel Serverless Function / Express server) using the owner's GEMINI_API_KEY env var.
 */
async function generateWithFallback(params: {
  parts: GeminiContentPart[];
  expectJson?: boolean;
  systemInstruction?: string;
  onModelAttempt?: (model: string, attemptIndex: number) => void;
}): Promise<{ text: string; modelUsed: string }> {
  const personalApiKey = getStoredApiKey();
  const preferredModel = getStoredModel();

  if (!personalApiKey) {
    params.onModelAttempt?.(preferredModel, 0);
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        parts: params.parts,
        expectJson: Boolean(params.expectJson),
        systemInstruction: params.systemInstruction ?? APP_SYSTEM_INSTRUCTION,
        preferredModel,
      }),
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? ((await response.json().catch(() => ({}))) as {
          text?: string;
          modelUsed?: string;
          error?: string;
        })
      : {};

    if (!response.ok || !data.text) {
      throw new Error(
        data.error ||
          `Không thể kết nối máy chủ AI (mã ${response.status}). Hãy đảm bảo đã cấu hình biến GEMINI_API_KEY trên Vercel hoặc nhập khóa dự phòng tại nút "Cài đặt AI".`
      );
    }

    return {
      text: data.text.trim(),
      modelUsed: data.modelUsed || preferredModel,
    };
  }

  const chain = buildModelFallbackChain(preferredModel);
  let lastRawError = 'Không nhận được phản hồi từ Gemini API.';
  let sawTransient = false;

  for (let pass = 0; pass < 2; pass += 1) {
    if (pass > 0) {
      if (!sawTransient) break;
      await sleepMs(1800);
    }

    for (let i = 0; i < chain.length; i += 1) {
      const model = chain[i];
      params.onModelAttempt?.(model, i);

      try {
        const endpoint = `${GEMINI_REST_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(personalApiKey)}`;
        const body: Record<string, unknown> = {
          systemInstruction: {
            parts: [{ text: params.systemInstruction ?? APP_SYSTEM_INSTRUCTION }],
          },
          contents: [
            {
              role: 'user',
              parts: params.parts,
            },
          ],
        };

        if (params.expectJson) {
          body.generationConfig = {
            responseMimeType: 'application/json',
          };
        }

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const payload = (await response.json().catch(() => null)) as GeminiRestResponse | null;

        if (!response.ok) {
          const errCode = payload?.error?.code ?? response.status;
          const errStatus = payload?.error?.status || response.statusText || 'API_ERROR';
          const errMessage = payload?.error?.message || `HTTP ${response.status}`;
          if (isTransientError(errCode, `${errStatus} ${errMessage}`)) {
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

        return { text, modelUsed: model };
      } catch (err) {
        const msg = extractRawError(err);
        if (isTransientError(undefined, msg)) {
          sawTransient = true;
        }
        lastRawError = msg;
      }
    }
  }

  throw new Error(lastRawError);
}

export function createInitialGradingSteps(): GradingPipelineStep[] {
  return [
    {
      id: 'layer-1',
      title: 'Tầng 1: Kỹ thuật & Chính tả – Ngữ pháp (Mục d · 0,5đ)',
      subtitle: 'Rà soát chính tả, ngữ pháp, dùng từ, đặt câu và giải nghĩa Hán–Việt',
      status: 'pending',
    },
    {
      id: 'layer-2',
      title: 'Tầng 2: Cấu trúc 3 phần & Yêu cầu đề (Mục a–b · 1,0đ)',
      subtitle: 'Kiểm tra Mở – Thân – Kết, xác định đúng vấn đề nghị luận & mạch lạc',
      status: 'pending',
    },
    {
      id: 'layer-3',
      title: 'Tầng 3: Nội dung, Sáng tạo & Chính trực (Mục c–e · 8,5đ)',
      subtitle: 'Chấm chi tiết Mở–Thân–Kết, luận điểm, phản bác, giải pháp & độ nguyên bản',
      status: 'pending',
    },
    {
      id: 'layer-4',
      title: 'Tầng 4: Biểu điểm 10,0 & Gợi mở Socratic',
      subtitle: 'Tổng hợp điểm a–e, xếp mức Hướng dẫn chấm, câu hỏi Socratic & báo cáo',
      status: 'pending',
    },
  ];
}

interface Step1Output {
  spelling: number;
  grammar: number;
  d_score: number;
  d_comment: string;
  summary: string;
  issues: { excerpt: string; issue: string; suggestion: string; hanVietNote?: string }[];
}

interface Step2Output {
  structure: number;
  a_score: number;
  a_comment: string;
  b_score: number;
  b_comment: string;
  openingStatus: string;
  bodyStatus: string;
  conclusionStatus: string;
  coherenceFeedback: string;
}

interface Step3SubItemOutput {
  id: string;
  label?: string;
  score: number;
  status: 'achieved' | 'partial' | 'missing';
  detail: string;
}

interface Step3Output {
  content: number;
  emotion: number;
  c_subItems: Step3SubItemOutput[];
  c_comment: string;
  e_score: number;
  e_comment: string;
  argumentDepth: string;
  emotionalNuance: string;
  literaryDevicesDetected: string[];
  feedback: string;
  strengths: string[];
  improvements: { paragraphTag: string; issue: string; guidance: string }[];
  plagiarismCheck: {
    originalityScore: number;
    riskLevel: string;
    assessment: string;
    citationGuidance: string;
  };
}

interface Step4Output {
  gdpt2018Alignment: string;
  socraticSuggestions: { paragraphTag: string; question: string; purpose: string }[];
  conclusionAdvice: string;
  xpEarned: number;
  suggestedBadge: string;
  markdownReport: string;
}

export interface GradingPipelineCheckpoint {
  essaySignature: string;
  step1Data?: Step1Output;
  step1Model?: string;
  step2Data?: Step2Output;
  step2Model?: string;
  step3Data?: Step3Output;
  step3Model?: string;
}

export function makeEssaySignature(params: {
  essay: string;
  title: string;
  gradeLevel: GradeLevel;
  genre: string;
}): string {
  return `${params.gradeLevel}|${params.genre}|${params.title.trim()}|${params.essay.trim().length}|${params.essay.trim().slice(0, 80)}`;
}

/**
 * 4-Step Essay Grading Pipeline with automatic model fallback and checkpoint resumption.
 * - Keeps completed prior step outputs intact and ONLY retries the failing step.
 * - On total failure across all models, displays exact raw API error and marks remaining steps "stopped" ("Đã dừng do lỗi").
 */
export async function requestEssayGradingPipeline(
  params: {
    essay: string;
    title: string;
    gradeLevel: GradeLevel;
    genre: string;
    role: 'student' | 'teacher';
    studentName: string;
    checkpoint?: GradingPipelineCheckpoint | null;
  },
  onStepUpdate?: (steps: GradingPipelineStep[], checkpoint: GradingPipelineCheckpoint) => void
): Promise<GradingResult> {
  const signature = makeEssaySignature(params);
  const checkpoint: GradingPipelineCheckpoint =
    params.checkpoint && params.checkpoint.essaySignature === signature
      ? { ...params.checkpoint }
      : { essaySignature: signature };

  const steps = createInitialGradingSteps();
  if (checkpoint.step1Data) {
    steps[0].status = 'completed';
    steps[0].modelUsed = checkpoint.step1Model;
  }
  if (checkpoint.step2Data) {
    steps[1].status = 'completed';
    steps[1].modelUsed = checkpoint.step2Model;
  }
  if (checkpoint.step3Data) {
    steps[2].status = 'completed';
    steps[2].modelUsed = checkpoint.step3Model;
  }

  const emit = () =>
    onStepUpdate?.(
      steps.map((s) => ({ ...s })),
      { ...checkpoint }
    );

  const trimmedEssay = params.essay.trim().slice(0, 12000);
  const rubricSpec = getWritingRubricSpec(params.genre);
  const rubricPromptBlock = formatRubricPromptBlock(params.genre);
  const roleDesc =
    params.role === 'teacher'
      ? 'Giáo viên Ngữ văn (xưng Trợ lý, gọi Thầy/Cô)'
      : `Học sinh ${params.studentName || 'em'} (xưng Trợ lý, gọi Em/Bạn)`;

  const sharedContext = `Khối lớp: Lớp ${params.gradeLevel} (GDPT 2018)
Thể loại phần Viết: ${params.genre}
Đề bài / Tiêu đề: ${params.title}
Đối tượng xem báo cáo: ${roleDesc}

${rubricPromptBlock}

=== BÀI VIẾT CỦA HỌC SINH ===
${trimmedEssay}
=============================`;

  const markFailure = (failedIndex: number, rawError: string) => {
    steps[failedIndex].status = 'error';
    steps[failedIndex].errorMessage = rawError;
    for (let i = failedIndex + 1; i < steps.length; i += 1) {
      steps[i].status = 'stopped';
    }
    emit();
  };

  let lastModelUsed: string = getStoredModel();

  // STEP 1: Technical, Spelling & Grammar (Rubric item d: 0.5 points)
  if (!checkpoint.step1Data) {
    steps[0].status = 'running';
    steps[0].errorMessage = undefined;
    emit();
    try {
      const res1 = await generateWithFallback({
        expectJson: true,
        onModelAttempt: (model) => {
          steps[0].modelUsed = model;
          emit();
        },
        parts: [
          {
            text: `${sharedContext}

Hãy thực hiện Tầng 1: Chấm **Mục d. Chính tả, ngữ pháp (tối đa 0,5 điểm, bước điểm 0,25: chỉ chọn 0 / 0.25 / 0.5)** theo đúng biểu điểm môn Ngữ văn phần Viết ở trên, đồng thời rà soát lỗi chính tả, dùng từ, đặt câu, dấu câu và giải nghĩa từ Hán–Việt nếu cần.
- Nếu trình bày mạch lạc, không mắc hoặc chỉ mắc 1–2 lỗi rất nhỏ: d_score = 0.5.
- Nếu mắc một vài lỗi chính tả, dùng từ, đặt câu làm ảnh hưởng nhẹ độ mạch lạc: d_score = 0.25.
- Nếu mắc nhiều lỗi chính tả, diễn đạt lủng củng hoặc bỏ giấy trắng/vô nghĩa: d_score = 0.

Trả về JSON theo đúng cấu trúc:
{
  "spelling": 8.5,
  "grammar": 8.5,
  "d_score": 0.5,
  "d_comment": "Nhận xét cụ thể cho Mục d (Chính tả, ngữ pháp — thang 0,5 điểm)",
  "summary": "Nhận xét tổng quan ngắn gọn tầng kỹ thuật",
  "issues": [
    {
      "excerpt": "Đoạn trích nguyên văn cần lưu ý",
      "issue": "Mô tả lỗi hoặc điểm chưa sắc nét",
      "suggestion": "Hướng tự chỉnh sửa (không viết lại toàn bài)",
      "hanVietNote": "Giải nghĩa từ Hán-Việt liên quan (có thể để chuỗi rỗng nếu không có)"
    }
  ]
}`,
          },
        ],
      });
      checkpoint.step1Data = safeParseJson<Step1Output>(res1.text);
      checkpoint.step1Model = res1.modelUsed;
      lastModelUsed = res1.modelUsed;
      steps[0].status = 'completed';
      steps[0].modelUsed = res1.modelUsed;
      emit();
      await sleepMs(350);
    } catch (err) {
      markFailure(0, extractRawError(err));
      throw err;
    }
  }

  // STEP 2: 3-Part Essay Structure & Topic Identification (Rubric items a: 0.5 + b: 0.5)
  if (!checkpoint.step2Data) {
    steps[1].status = 'running';
    steps[1].errorMessage = undefined;
    emit();
    try {
      const res2 = await generateWithFallback({
        expectJson: true,
        onModelAttempt: (model) => {
          steps[1].modelUsed = model;
          emit();
        },
        parts: [
          {
            text: `${sharedContext}

Hãy thực hiện Tầng 2: Chấm **Mục a. Đảm bảo cấu trúc bài văn (tối đa 0,5 điểm)** và **Mục b. Xác định đúng yêu cầu của đề (tối đa 0,5 điểm)** theo đúng biểu điểm môn Ngữ văn phần Viết ở trên (bước điểm 0,25: chỉ chọn 0 / 0.25 / 0.5 cho mỗi mục):
- Mục a (0,5đ): Đủ rõ 3 phần Mở bài, Thân bài, Kết bài = 0.5; thiếu 1 phần hoặc viết gộp thành 1 đoạn không tách phần = 0.25; bỏ trống/rời rạc vô nghĩa = 0.
- Mục b (0,5đ): Xác định đúng kiểu bài và đúng vấn đề đề bài yêu cầu = 0.5; xác định còn chung chung hoặc hơi lệch trọng tâm = 0.25; lạc đề hoặc vô nghĩa = 0.

Trả về JSON đúng cấu trúc:
{
  "structure": 8.5,
  "a_score": 0.5,
  "a_comment": "Nhận xét cụ thể Mục a (Cấu trúc 3 phần Mở – Thân – Kết)",
  "b_score": 0.5,
  "b_comment": "Nhận xét cụ thể Mục b (Mức độ xác định đúng yêu cầu kiểu bài và vấn đề đề ra)",
  "openingStatus": "Đánh giá Mở bài",
  "bodyStatus": "Đánh giá Thân bài",
  "conclusionStatus": "Đánh giá Kết bài",
  "coherenceFeedback": "Nhận xét tính mạch lạc, chuyển đoạn và liên kết chủ đề"
}`,
          },
        ],
      });
      checkpoint.step2Data = safeParseJson<Step2Output>(res2.text);
      checkpoint.step2Model = res2.modelUsed;
      lastModelUsed = res2.modelUsed;
      steps[1].status = 'completed';
      steps[1].modelUsed = res2.modelUsed;
      emit();
      await sleepMs(350);
    } catch (err) {
      markFailure(1, extractRawError(err));
      throw err;
    }
  }

  // STEP 3: Core Content (Item c: 8.0), Creativity (Item e: 0.5), Literary Devices & Academic Integrity
  if (!checkpoint.step3Data) {
    steps[2].status = 'running';
    steps[2].errorMessage = undefined;
    emit();
    try {
      const expectedSubItemsJson = rubricSpec.c_subItems
        .map(
          (item) =>
            `    { "id": "${item.id}", "label": "${item.label}", "score": ${Math.max(0, Number((item.maxScore * 0.75).toFixed(2)))}, "status": "achieved | partial | missing", "detail": "Nhận xét chi tiết, trích dẫn dẫn chứng thực tế trong bài làm (nếu thiếu ghi rõ bài chưa có phần này)" }`
        )
        .join(',\n');

      const res3 = await generateWithFallback({
        expectJson: true,
        onModelAttempt: (model) => {
          steps[2].modelUsed = model;
          emit();
        },
        parts: [
          {
            text: `${sharedContext}

Hãy thực hiện Tầng 3: Chấm nghiêm ngặt, khách quan **Mục c. Nội dung (tối đa 8,0 điểm)** theo từng tiểu mục bắt buộc của kiểu bài và **Mục e. Sáng tạo (tối đa 0,5 điểm, bước 0,25: 0 / 0.25 / 0.5)**, đồng thời phân tích biện pháp tu từ và kiểm soát chính trực học thuật.

QUY TẮC CHẤM NGHIÊM NGẶT CHO MỤC c (tổng tối đa 8,0 điểm, bước điểm 0,25 cho từng tiểu mục):
- Phải chấm đúng từng tiểu mục với đúng "id" sau (không được bỏ sót mục nào):
${rubricSpec.c_subItems
  .map((item) => `  • id="${item.id}" (${item.label}) — điểm tối đa: ${item.maxScore} — yêu cầu: ${item.requirement}`)
  .join('\n')}
- Nếu bài học sinh KHÔNG có phần nào (ví dụ không nêu ý kiến trái chiều và phản bác, hoặc không có giải pháp khả thi, hoặc thiếu bằng chứng thực tế), bắt buộc đánh status="missing" (score = 0) hoặc status="partial" với số điểm thấp tương ứng. KHÔNG chấm nới tay khi thiếu tiêu chí.
- Đối chiếu mức điểm tổng với Hướng dẫn chấm 5 mức ở trên để đảm bảo điểm Mục c phản ánh đúng chất lượng bài làm thực tế.

Trả về JSON đúng cấu trúc:
{
  "content": 8.0,
  "emotion": 8.0,
  "c_subItems": [
${expectedSubItemsJson}
  ],
  "c_comment": "Nhận xét tổng hợp Mục c (Nội dung — 8,0 điểm), chỉ rõ ý đã làm tốt và ý còn thiếu",
  "e_score": 0.25,
  "e_comment": "Nhận xét cụ thể Mục e (Sáng tạo — 0,5 điểm: quan điểm rõ ràng, chiều sâu tư duy, liên hệ bản thân, giải pháp thiết thực/sáng tạo)",
  "argumentDepth": "Đánh giá độ sâu lí lẽ và bằng chứng thực tế",
  "emotionalNuance": "Đánh giá giọng văn, sắc thái biểu cảm và dấu ấn cá nhân",
  "literaryDevicesDetected": ["Biện pháp tu từ 1 kèm dẫn chứng ngắn", "Biện pháp 2"],
  "feedback": "Nhận xét tổng hợp tầng nội dung & nghệ thuật",
  "strengths": ["Điểm sáng 1", "Điểm sáng 2"],
  "improvements": [
    {
      "paragraphTag": "Đoạn 2",
      "issue": "Hạn chế hoặc yêu cầu còn thiếu trong biểu điểm",
      "guidance": "Hướng tự cải thiện"
    }
  ],
  "plagiarismCheck": {
    "originalityScore": 92,
    "riskLevel": "low",
    "assessment": "Đánh giá mức độ tự viết hay có dấu hiệu văn mẫu",
    "citationGuidance": "Hướng dẫn trích dẫn tác phẩm/dẫn chứng chuẩn mực"
  }
}`,
          },
        ],
      });
      checkpoint.step3Data = safeParseJson<Step3Output>(res3.text);
      checkpoint.step3Model = res3.modelUsed;
      lastModelUsed = res3.modelUsed;
      steps[2].status = 'completed';
      steps[2].modelUsed = res3.modelUsed;
      emit();
      await sleepMs(350);
    } catch (err) {
      markFailure(2, extractRawError(err));
      throw err;
    }
  }

  const step1Data = checkpoint.step1Data;
  const step2Data = checkpoint.step2Data;
  const step3Data = checkpoint.step3Data;

  // Deterministic exact calculation of Writing Rubric (a + b + c + d + e = 10.0, quarter-point step)
  const aScore = clampQuarter(step2Data.a_score, 0.5, 0.5);
  const bScore = clampQuarter(step2Data.b_score, 0.5, 0.5);
  const dScore = clampQuarter(step1Data.d_score, 0.5, 0.25);
  const eScore = clampQuarter(step3Data.e_score, 0.5, 0.25);

  const rawSubMap = new Map<string, Step3SubItemOutput>();
  if (Array.isArray(step3Data.c_subItems)) {
    for (const item of step3Data.c_subItems) {
      if (item && typeof item.id === 'string') {
        rawSubMap.set(item.id, item);
      }
    }
  }

  const normalizedSubItems: WritingRubricSubItem[] = rubricSpec.c_subItems.map((tpl, idx) => {
    const found = rawSubMap.get(tpl.id) || step3Data.c_subItems?.[idx];
    const subScore = clampQuarter(
      found?.score,
      tpl.maxScore,
      clampQuarter(tpl.maxScore * 0.6, tpl.maxScore, 0.5)
    );
    const ratio = tpl.maxScore > 0 ? subScore / tpl.maxScore : 0;
    const status: 'achieved' | 'partial' | 'missing' =
      found?.status === 'achieved' || found?.status === 'partial' || found?.status === 'missing'
        ? subScore === 0
          ? 'missing'
          : found.status
        : subScore === 0
          ? 'missing'
          : ratio >= 0.75
            ? 'achieved'
            : 'partial';

    return {
      id: tpl.id,
      label: tpl.label,
      requirement: tpl.requirement,
      maxScore: tpl.maxScore,
      score: subScore,
      status,
      detail:
        found?.detail ||
        (status === 'missing'
          ? 'Bài viết chưa thể hiện rõ yêu cầu này.'
          : 'Đã bước đầu triển khai theo yêu cầu của biểu điểm.'),
    };
  });

  const cScore = clampQuarter(
    normalizedSubItems.reduce((sum, item) => sum + item.score, 0),
    8.0,
    5.0
  );
  const totalRubricScore = clampQuarter(aScore + bScore + cScore + dScore + eScore, 10.0, 7.0);
  const scoringBand = resolveScoringBand10(totalRubricScore, params.genre);

  const writingRubric: WritingRubricAssessment = {
    scaleMax: 10,
    genreRubricName: rubricSpec.genreName,
    criteria: {
      a_structure: {
        code: 'a',
        title: 'Đảm bảo cấu trúc bài văn (Mở bài, Thân bài, Kết bài)',
        requirement: rubricSpec.a_requirement,
        maxScore: 0.5,
        score: aScore,
        comment:
          step2Data.a_comment ||
          `Mở bài: ${step2Data.openingStatus} | Kết bài: ${step2Data.conclusionStatus}`,
      },
      b_topicIdentification: {
        code: 'b',
        title: 'Xác định đúng yêu cầu của đề',
        requirement: rubricSpec.b_requirement,
        maxScore: 0.5,
        score: bScore,
        comment: step2Data.b_comment || 'Đã xác định được vấn đề nghị luận của đề bài.',
      },
      c_content: {
        code: 'c',
        title: 'Nội dung',
        requirement: rubricSpec.c_introNote,
        maxScore: 8.0,
        score: cScore,
        comment: step3Data.c_comment || step3Data.feedback || step3Data.argumentDepth,
        subItems: normalizedSubItems,
      },
      d_spellingGrammar: {
        code: 'd',
        title: 'Chính tả, ngữ pháp',
        requirement: rubricSpec.d_requirement,
        maxScore: 0.5,
        score: dScore,
        comment: step1Data.d_comment || step1Data.summary,
      },
      e_creativity: {
        code: 'e',
        title: 'Sáng tạo',
        requirement: rubricSpec.e_requirement,
        maxScore: 0.5,
        score: eScore,
        comment: step3Data.e_comment || step3Data.emotionalNuance,
      },
    },
    totalScore: totalRubricScore,
    scoringBand,
  };

  // STEP 4: Socratic Suggestions, GDPT 2018 Alignment & Official Rubric Markdown Synthesis
  steps[3].status = 'running';
  steps[3].errorMessage = undefined;
  emit();
  let step4Data: Step4Output;

  const rubricSummaryForStep4 = `KẾT QUẢ BIỂU ĐIỂM PHẦN VIẾT ĐÃ TÍNH CHÍNH XÁC (THANG ĐIỂM 10,0):
- a. Đảm bảo cấu trúc bài văn: ${formatViScore(aScore)} / 0,5 điểm — ${writingRubric.criteria.a_structure.comment}
- b. Xác định đúng yêu cầu của đề: ${formatViScore(bScore)} / 0,5 điểm — ${writingRubric.criteria.b_topicIdentification.comment}
- c. Nội dung: ${formatViScore(cScore)} / 8,0 điểm
${normalizedSubItems
  .map(
    (s) =>
      `  * ${s.label}: ${formatViScore(s.score)} / ${formatViScore(s.maxScore)} điểm [${s.status}] — ${s.detail}`
  )
  .join('\n')}
- d. Chính tả, ngữ pháp: ${formatViScore(dScore)} / 0,5 điểm — ${writingRubric.criteria.d_spellingGrammar.comment}
- e. Sáng tạo: ${formatViScore(eScore)} / 0,5 điểm — ${writingRubric.criteria.e_creativity.comment}
=> TỔNG ĐIỂM CHÍNH THỨC: ${formatViScore(totalRubricScore)} / 10,0 điểm
=> MỨC XẾP LOẠI THEO HƯỚNG DẪN CHẤM: ${scoringBand.rangeLabel} (${scoringBand.levelLabel})`;

  try {
    const res4 = await generateWithFallback({
      expectJson: true,
      onModelAttempt: (model) => {
        steps[3].modelUsed = model;
        emit();
      },
      parts: [
        {
          text: `${sharedContext}

${rubricSummaryForStep4}

Dữ liệu bổ trợ:
- Độ nguyên bản: ${step3Data.plagiarismCheck?.originalityScore ?? 90}%.

Hãy thực hiện Tầng 4:
1. Đặt 3 câu hỏi gợi mở Socratic (KHÔNG viết hộ bài), tập trung trực tiếp vào các tiểu mục còn thiếu hoặc điểm thấp trong Mục c (ví dụ: bổ sung lí lẽ/bằng chứng, nêu ý kiến trái chiều & phản bác, hoặc giải pháp khả thi).
2. Viết lời khuyên sư phạm cụ thể để nâng bậc điểm lên mức cao hơn trong Hướng dẫn chấm.
3. Viết trường "markdownReport" theo ĐÚNG cấu trúc Phiếu chấm điểm môn Ngữ văn phần Viết (gồm: Bảng điểm chi tiết 5 mục a–b–c–d–e khớp chính xác con số tổng ${formatViScore(totalRubricScore)}/10,0 điểm, Mức xếp loại theo Hướng dẫn chấm, Nhận xét từng mục, Điểm sáng, Hạn chế và Câu hỏi Socratic).

Trả về JSON đúng cấu trúc:
{
  "gdpt2018Alignment": "Đối chiếu yêu cầu cần đạt GDPT 2018 lớp ${params.gradeLevel} cho kiểu bài ${params.genre}",
  "socraticSuggestions": [
    {
      "paragraphTag": "Đoạn thân bài",
      "question": "Câu hỏi gợi mở Socratic giúp học sinh tự đào sâu ý",
      "purpose": "Mục tiêu bồi đắp kỹ năng theo biểu điểm"
    }
  ],
  "conclusionAdvice": "Lời kết và định hướng nâng điểm cụ thể theo từng tiêu chí a–e",
  "xpEarned": 140,
  "suggestedBadge": "Cây bút chính trực",
  "markdownReport": "### Phiếu chấm bài môn Ngữ văn — Phần Viết (Thang điểm 10,0)\\n..."
}`,
        },
      ],
    });
    step4Data = safeParseJson<Step4Output>(res4.text);
    lastModelUsed = res4.modelUsed;
    steps[3].status = 'completed';
    steps[3].modelUsed = res4.modelUsed;
    emit();
  } catch (err) {
    markFailure(3, extractRawError(err));
    throw err;
  }

  const clamp10 = (v: unknown, fb = 8.0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.min(10, Math.max(0, Number(n.toFixed(1))));
  };

  const spelling = clamp10(step1Data.spelling, (dScore / 0.5) * 10);
  const grammar = clamp10(step1Data.grammar, (dScore / 0.5) * 10);
  const structure = clamp10(step2Data.structure, ((aScore + bScore) / 1.0) * 10);
  const content = clamp10(step3Data.content, (cScore / 8.0) * 10);
  const emotion = clamp10(step3Data.emotion, (eScore / 0.5) * 10);

  return {
    generalInfo: {
      topic: params.title,
      genre: params.genre,
      gradeLevel: `Lớp ${params.gradeLevel}`,
      gdpt2018Alignment:
        step4Data.gdpt2018Alignment ||
        `Đối chiếu chuẩn yêu cầu cần đạt môn Ngữ văn Lớp ${params.gradeLevel} (GDPT 2018).`,
    },
    scores: {
      spelling,
      grammar,
      structure,
      content,
      emotion,
      predictedScore: totalRubricScore,
    },
    writingRubric,
    layers: {
      technical: {
        summary: step1Data.summary || 'Đã hoàn tất rà soát chính tả và ngữ pháp.',
        issues: Array.isArray(step1Data.issues) ? step1Data.issues : [],
      },
      structure: {
        openingStatus: step2Data.openingStatus || 'Đã có mở bài giới thiệu vấn đề.',
        bodyStatus: step2Data.bodyStatus || 'Thân bài triển khai ý chính.',
        conclusionStatus: step2Data.conclusionStatus || 'Kết bài khái quát vấn đề.',
        coherenceFeedback: step2Data.coherenceFeedback || 'Các đoạn văn có sự kết nối.',
      },
      contentAndTone: {
        argumentDepth: step3Data.argumentDepth || 'Lý lẽ rõ ràng.',
        emotionalNuance: step3Data.emotionalNuance || 'Giọng văn chân thành.',
        literaryDevicesDetected: Array.isArray(step3Data.literaryDevicesDetected)
          ? step3Data.literaryDevicesDetected
          : [],
        feedback: step3Data.feedback || '',
      },
      socraticSuggestions: Array.isArray(step4Data.socraticSuggestions)
        ? step4Data.socraticSuggestions
        : [],
    },
    highlights: {
      strengths: Array.isArray(step3Data.strengths) ? step3Data.strengths : [],
      improvements: Array.isArray(step3Data.improvements) ? step3Data.improvements : [],
    },
    plagiarismCheck: {
      originalityScore: Math.min(
        100,
        Math.max(0, Math.round(Number(step3Data.plagiarismCheck?.originalityScore ?? 90)))
      ),
      riskLevel: step3Data.plagiarismCheck?.riskLevel || 'low',
      assessment:
        step3Data.plagiarismCheck?.assessment ||
        'Bài viết mang dấu ấn diễn đạt tự nhiên của học sinh.',
      citationGuidance:
        step3Data.plagiarismCheck?.citationGuidance ||
        'Khi trích dẫn câu thơ/tác phẩm, đặt trong ngoặc kép và nêu rõ tên tác giả.',
    },
    conclusionAdvice:
      step4Data.conclusionAdvice ||
      'Em hãy tiếp tục rèn luyện lập luận, phản bác ý kiến trái chiều và bổ sung dẫn chứng cụ thể để nâng cao điểm số.',
    xpEarned: Number(step4Data.xpEarned) || 120,
    suggestedBadge: step4Data.suggestedBadge || 'Nhà phê bình nhí',
    markdownReport:
      step4Data.markdownReport ||
      `### Phiếu chấm bài môn Ngữ văn — Phần Viết (Thang điểm 10,0)\n- **Đề bài:** ${params.title}\n- **Tổng điểm:** **${formatViScore(totalRubricScore)} / 10,0** (${scoringBand.rangeLabel} — ${scoringBand.levelLabel})\n- **a. Cấu trúc:** ${formatViScore(aScore)}/0,5\n- **b. Xác định đúng đề:** ${formatViScore(bScore)}/0,5\n- **c. Nội dung:** ${formatViScore(cScore)}/8,0\n- **d. Chính tả, ngữ pháp:** ${formatViScore(dScore)}/0,5\n- **e. Sáng tạo:** ${formatViScore(eScore)}/0,5\n- **Lời khuyên:** ${step4Data.conclusionAdvice || ''}`,
    modelUsed: lastModelUsed,
  };
}

/**
 * Gemini Vision OCR for handwritten Vietnamese essay photos (1 or multiple pages).
 */
export async function requestHandwritingOcr(
  images: Array<{ mimeType: string; base64: string; fileName: string }>
): Promise<{ text: string; modelUsed: string }> {
  if (images.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 ảnh chụp bài viết.');
  }

  const parts: GeminiContentPart[] = [
    {
      text: `Bạn là trợ lý nhận diện chữ viết tay tiếng Việt cho giáo viên Ngữ văn THCS.
Hãy đọc chính xác toàn bộ nội dung bài văn viết tay trong ${images.length} trang ảnh sau theo đúng thứ tự trang.
Yêu cầu:
- Giữ nguyên cấu trúc xuống dòng, tách đoạn văn như bài viết của học sinh.
- Giữ nguyên lỗi chính tả thực tế của học sinh (KHÔNG tự ý sửa lỗi chính tả để cô giáo chấm bài chính xác).
- Chỉ trả về thuần văn bản bài làm (không thêm lời mở đầu hay bình luận).`,
    },
    ...images.map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    })),
  ];

  const { text, modelUsed } = await generateWithFallback({
    parts,
    expectJson: false,
  });

  return { text, modelUsed };
}

export async function requestBrainstorm(params: {
  promptTopic: string;
  gradeLevel: GradeLevel;
  genre: string;
  currentThoughts: string;
}): Promise<BrainstormResult> {
  const prompt = `Học sinh lớp ${params.gradeLevel} đang cần hỗ trợ Brainstorming cho đề bài Ngữ văn (Thể loại: ${params.genre}, Chương trình GDPT 2018).
Đề bài: "${params.promptTopic.trim().slice(0, 500)}"
Ý tưởng hiện tại của học sinh: "${params.currentThoughts.trim().slice(0, 2000) || 'Học sinh đang bí ý tưởng ban đầu.'}"

Hãy tạo bộ công cụ khơi gợi sáng tạo của ứng dụng "Ươm mầm văn hay cùng cô Thẩm" (tuyệt đối KHÔNG viết hộ cả bài văn) và trả về JSON đúng cấu trúc:
{
  "rootTitle": "Tên trung tâm sơ đồ tư duy",
  "gdpt2018Objective": "Yêu cầu cần đạt GDPT 2018 lớp ${params.gradeLevel}",
  "textMindmapAscii": "Cây sơ đồ tư duy dùng ký tự ├── và └──",
  "branches": [
    {
      "title": "Nhánh 1: Mở bài",
      "subPoints": ["Ý 1", "Ý 2"],
      "guidingQuestion": "Câu hỏi gợi mở Socratic"
    }
  ],
  "socraticQuestions": ["Câu hỏi 1", "Câu hỏi 2", "Câu hỏi 3", "Câu hỏi 4"],
  "vocabularyBank": [
    {
      "word": "Từ/cụm từ đắt giá",
      "category": "Hán-Việt / Từ láy / Thành ngữ / Biện pháp tu từ",
      "meaning": "Giải nghĩa ngắn gọn",
      "example": "Câu ví dụ vận dụng"
    }
  ],
  "literaryEvidence": [
    {
      "source": "Tên tác phẩm / dẫn chứng đời sống",
      "detail": "Chi tiết tiêu biểu",
      "citationTip": "Cách trích dẫn chuẩn chính trực học thuật"
    }
  ],
  "referenceExcerpt": {
    "snippet": "Đoạn mẫu tham khảo thật ngắn 3-4 câu",
    "whyItWorks": "Phân tích vì sao đoạn ngắn này hay"
  },
  "academicIntegrityNote": "Lời nhắc chính trực học thuật"
}`;

  const { text } = await generateWithFallback({
    parts: [{ text: prompt }],
    expectJson: true,
  });
  return safeParseJson<BrainstormResult>(text);
}

export async function requestLavieChat(params: {
  role: UserRole;
  gradeLevel: GradeLevel;
  message: string;
  history: ChatMessage[];
  contextSummary?: string;
}): Promise<{ reply: string; modelUsed?: string }> {
  const roleLabel =
    params.role === 'teacher'
      ? 'Giáo viên Ngữ văn THCS (xưng Trợ lý, gọi Thầy/Cô; giọng khách quan, sư phạm, phân tích sâu GDPT 2018)'
      : params.role === 'parent'
        ? 'Phụ huynh học sinh THCS (xưng Trợ lý, gọi Quý Phụ huynh; giọng thấu hiểu, gần gũi, tư vấn đồng hành tại nhà)'
        : `Học sinh Lớp ${params.gradeLevel} (xưng Trợ lý, gọi Em/Bạn; giọng truyền cảm hứng, vấn đáp Socratic, tuyệt đối KHÔNG viết hộ cả bài văn)`;

  const historyLines = params.history
    .slice(-8)
    .map((m) => `${m.role === 'model' ? 'Trợ lý' : 'Người dùng'}: ${m.text.slice(0, 1500)}`)
    .join('\n\n');

  const composed = `Bối cảnh phiên làm việc:
- Vai trò người trò chuyện: ${roleLabel}
- Khối lớp: Lớp ${params.gradeLevel}
${params.contextSummary ? `- Thông tin học sinh: ${params.contextSummary}` : ''}

${historyLines ? `Lịch sử gần nhất:\n${historyLines}\n\n` : ''}Tin nhắn mới:
${params.message.trim().slice(0, 4000)}

Hãy phản hồi bằng Tiếng Việt chuẩn xác, trình bày Markdown rõ ràng theo phong cách sư phạm của "Ươm mầm văn hay cùng cô Thẩm".`;

  const { text, modelUsed } = await generateWithFallback({
    parts: [{ text: composed }],
    expectJson: false,
  });
  return { reply: text, modelUsed };
}

export async function requestProgressReport(params: {
  role: 'teacher' | 'parent';
  studentName: string;
  gradeLevel: GradeLevel;
  metrics: Record<string, number>;
  recentEssays: Array<{
    title: string;
    genre: string;
    score: number;
    strengths: string[];
    improvements: string[];
  }>;
}): Promise<ProgressReportResult> {
  const prompt = `Hãy lập Báo cáo Tiến độ & Lộ trình Phát triển Năng lực Ngữ văn THCS (GDPT 2018) cho đối tượng: ${
    params.role === 'teacher'
      ? 'Giáo viên bộ môn (phân tích dữ liệu sư phạm)'
      : 'Phụ huynh học sinh (cầu nối thông tin & tư vấn đồng hành tại nhà)'
  }.
- Học sinh/Nhóm: ${params.studentName}
- Khối lớp: Lớp ${params.gradeLevel}
- Chỉ số năng lực (thang 10): ${JSON.stringify(params.metrics)}
- Bài viết gần đây: ${JSON.stringify(params.recentEssays.slice(0, 5))}

Trả về JSON đúng cấu trúc:
{
  "headline": "Tiêu đề báo cáo ngắn gọn, giàu chất sư phạm",
  "competencySummary": "Nhận xét tổng quan điểm mạnh và lỗ hổng kiến thức cần bồi đắp",
  "actionPlan": [
    { "focusArea": "Kỹ năng trọng tâm", "action": "Hành động cụ thể", "timeframe": "Tuần 1-2" }
  ],
  "bookRecommendations": [
    { "title": "Tên tác phẩm", "author": "Tác giả", "skillTarget": "Kỹ năng bồi đắp", "reason": "Lý do phù hợp" }
  ],
  "conversationPromptForHome": "Gợi ý trò chuyện cùng con tại nhà hoặc hoạt động trên lớp"
}`;

  const { text } = await generateWithFallback({
    parts: [{ text: prompt }],
    expectJson: true,
  });
  return safeParseJson<ProgressReportResult>(text);
}

export async function requestExamGenerator(params: {
  gradeLevel: GradeLevel;
  topic: string;
  genre: string;
  durationMinutes: number;
}): Promise<GeneratedExam> {
  const prompt = `Bạn là giáo viên Ngữ văn THCS giàu kinh nghiệm của ứng dụng "Ươm mầm văn hay cùng cô Thẩm".
Hãy soạn 01 ĐỀ KIỂM TRA NGỮ VĂN LỚP ${params.gradeLevel} theo đúng chuẩn ma trận Chương trình GDPT 2018 (chọn ngữ liệu ngoài SGK phù hợp lứa tuổi).
- Chủ đề / Trọng tâm: ${params.topic}
- Thể loại trọng tâm: ${params.genre}
- Thời gian làm bài: ${params.durationMinutes} phút

Trả về JSON đúng cấu trúc:
{
  "title": "ĐỀ KIỂM TRA NGỮ VĂN LỚP ${params.gradeLevel} — ...",
  "gradeLevel": ${params.gradeLevel},
  "durationMinutes": ${params.durationMinutes},
  "gdpt2018MatrixNote": "Tóm tắt ma trận mức độ Nhận biết - Thông hiểu - Vận dụng theo GDPT 2018",
  "readingPassage": {
    "title": "Tên văn bản / đoạn trích Đọc hiểu",
    "source": "Tác giả / Nguồn ngữ liệu",
    "content": "Nội dung đoạn trích đọc hiểu khoảng 150-250 chữ giàu giá trị nhân văn"
  },
  "readingQuestions": [
    {
      "questionNumber": 1,
      "level": "Nhận biết",
      "points": 0.5,
      "question": "Nội dung câu hỏi 1",
      "answerGuide": "Hướng dẫn chấm & đáp án chi tiết"
    }
  ],
  "writingPrompt": {
    "points": 6.0,
    "prompt": "Đề bài phần Viết (tự luận)",
    "rubricOutline": [
      "Mở bài (0.5đ): ...",
      "Thân bài (4.0đ): ...",
      "Kết bài (0.5đ): ...",
      "Chính tả, ngữ pháp & Sáng tạo (1.0đ): ..."
    ]
  }
}
Lưu ý: Phần Đọc hiểu có đúng 4 câu hỏi (tổng 4.0 điểm: Nhận biết, Thông hiểu, Vận dụng), phần Viết 6.0 điểm, tổng đề 10.0 điểm.`;

  const { text } = await generateWithFallback({
    parts: [{ text: prompt }],
    expectJson: true,
  });
  return safeParseJson<GeneratedExam>(text);
}

export async function requestSlideDeckGenerator(params: {
  gradeLevel: GradeLevel;
  lessonTitle: string;
  focusNotes: string;
}): Promise<GeneratedSlideDeck> {
  const prompt = `Bạn là chuyên gia thiết kế bài giảng Ngữ văn THCS cho ứng dụng "Ươm mầm văn hay cùng cô Thẩm".
Hãy xây dựng DÀN Ý BÀI GIẢNG POWERPOINT (8 slide) chuẩn Chương trình GDPT 2018 cho bài học:
- Khối lớp: Lớp ${params.gradeLevel}
- Tên bài học / Tác phẩm: ${params.lessonTitle}
- Ghi chú trọng tâm của cô Thẩm: ${params.focusNotes || 'Khơi gợi cảm thụ, phân tích nghệ thuật và luyện viết'}

Trả về JSON đúng cấu trúc:
{
  "deckTitle": "Tiêu đề bài giảng ấn tượng",
  "subtitle": "Ngữ văn Lớp ${params.gradeLevel} · Chương trình GDPT 2018 · Ươm mầm văn hay cùng cô Thẩm",
  "gradeLevel": ${params.gradeLevel},
  "gdpt2018Objective": "Yêu cầu cần đạt cốt lõi của tiết học",
  "slides": [
    {
      "slideNumber": 1,
      "title": "Tiêu đề slide ngắn gọn",
      "subtitle": "Dòng phụ ngắn (tùy chọn)",
      "bullets": ["Ý chính ngắn gọn 1 (tối đa 18 từ)", "Ý chính 2", "Ý chính 3"],
      "socraticQuestion": "Câu hỏi tương tác trên lớp (tùy chọn)",
      "teacherNote": "Ghi chú kịch bản giảng dạy cho cô Thẩm"
    }
  ]
}
Yêu cầu trình tự 8 slide hợp lý: (1) Khởi động & Mục tiêu, (2) Bối cảnh / Tri thức ngữ văn, (3-5) Khám phá nội dung & nghệ thuật, (6) Thảo luận Socratic, (7) Thực hành viết ngắn, (8) Tổng kết & Dặn dò về nhà.`;

  const { text } = await generateWithFallback({
    parts: [{ text: prompt }],
    expectJson: true,
  });
  return safeParseJson<GeneratedSlideDeck>(text);
}
