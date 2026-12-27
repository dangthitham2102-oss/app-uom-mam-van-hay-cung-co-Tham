import type {
  BrainstormResult,
  ChatMessage,
  GeneratedExam,
  GeneratedSlideDeck,
  GradeLevel,
  GradingPipelineStep,
  GradingResult,
  OutlineRubricSection,
  OutlineSectionGrade,
  ProgressReportResult,
  TeacherGradingRubric,
  UserRole,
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
        throw new Error(`${errCode} ${errStatus}: ${errMessage}`);
      }

      const text = payload?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();

      if (!text) {
        throw new Error(`Model ${model} trả về phản hồi rỗng.`);
      }

      return { text, modelUsed: model };
    } catch (err) {
      lastRawError = extractRawError(err);
    }
  }

  throw new Error(lastRawError);
}

export function createInitialGradingSteps(): GradingPipelineStep[] {
  return [
    {
      id: 'layer-1',
      title: 'Tầng 1: Kỹ thuật & Hán–Việt',
      subtitle: 'Rà soát chính tả, ngữ pháp, dấu câu và dùng từ',
      status: 'pending',
    },
    {
      id: 'layer-2',
      title: 'Tầng 2: Cấu trúc & Mạch lạc',
      subtitle: 'Kiểm tra Mở – Thân – Kết và liên kết đoạn văn',
      status: 'pending',
    },
    {
      id: 'layer-3',
      title: 'Tầng 3: Nội dung, Tu từ & Chính trực',
      subtitle: 'Đánh giá lý lẽ, cảm xúc, biện pháp tu từ & độ nguyên bản',
      status: 'pending',
    },
    {
      id: 'layer-4',
      title: 'Tầng 4: Gợi mở Socratic & Tổng hợp',
      subtitle: 'Chấm điểm Rubric 5 tiêu chí, câu hỏi gợi mở & báo cáo Markdown',
      status: 'pending',
    },
  ];
}

interface Step1Output {
  spelling: number;
  grammar: number;
  summary: string;
  issues: { excerpt: string; issue: string; suggestion: string; hanVietNote?: string }[];
}

interface Step2Output {
  structure: number;
  openingStatus: string;
  bodyStatus: string;
  conclusionStatus: string;
  coherenceFeedback: string;
}

interface Step3Output {
  content: number;
  emotion: number;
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
  promptAccuracy?: {
    adherenceScore: number;
    topicStatus: string;
    coveredRequirements: string[];
    missingRequirements: string[];
  };
}

interface Step4Output {
  gdpt2018Alignment: string;
  predictedScore: number;
  socraticSuggestions: { paragraphTag: string; question: string; purpose: string }[];
  conclusionAdvice: string;
  xpEarned: number;
  suggestedBadge: string;
  markdownReport: string;
  outlineBreakdown?: {
    totalScale: number;
    earnedTotal: number;
    sections: OutlineSectionGrade[];
  };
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
  teacherRubric?: TeacherGradingRubric;
}): string {
  const rubricSig = params.teacherRubric?.enabled
    ? `|R:${params.teacherRubric.totalScale}:${params.teacherRubric.exactPromptDetail.length}:${params.teacherRubric.outlineText.length}:${params.teacherRubric.sections.map((s) => `${s.partName}=${s.maxPoints}`).join(',')}`
    : '';
  return `${params.gradeLevel}|${params.genre}|${params.title.trim()}|${params.essay.trim().length}|${params.essay.trim().slice(0, 80)}${rubricSig}`;
}

/**
 * AI parses the teacher's exact prompt & outline (from .docx or manual input) and suggests
 * a detailed per-section grading point breakdown (Bảng điểm chấm từng phần).
 */
export async function requestOutlineRubricSuggestion(params: {
  title: string;
  gradeLevel: GradeLevel;
  genre: string;
  exactPromptDetail: string;
  outlineText: string;
  totalScale: number;
}): Promise<{ sections: OutlineRubricSection[]; summaryNote: string }> {
  const safeScale =
    Number.isFinite(params.totalScale) && params.totalScale > 0 ? params.totalScale : 10;

  const prompt = `Bạn là chuyên gia xây dựng hướng dẫn chấm & biểu điểm Ngữ văn THCS (Chương trình GDPT 2018) cho ứng dụng "Ươm mầm văn hay cùng cô Thẩm".

Thông tin đề bài & dàn ý yêu cầu của giáo viên:
- Khối lớp: Lớp ${params.gradeLevel}
- Thể loại: ${params.genre}
- Đề bài chính: ${params.title || 'Bài viết Ngữ văn THCS'}
- Yêu cầu chính xác / Ngữ liệu bổ sung của đề bài: ${params.exactPromptDetail.trim() || '(Không có bổ sung)'}
- Dàn ý / Hướng dẫn chấm giáo viên đưa vào:
"""
${params.outlineText.trim().slice(0, 8000) || '(Giáo viên chưa nhập dàn ý chi tiết — hãy gợi ý dàn ý biểu điểm chuẩn theo đúng thể loại và đề bài trên)'}
"""
- Tổng thang điểm mong muốn: ${safeScale} điểm.

Hãy phân tích dàn ý yêu cầu của giáo viên và đề xuất BẢNG ĐIỂM CHẤM TỪNG PHẦN thật chính xác, khoa học (ưu tiên giữ nguyên các mục & mức điểm nếu trong dàn ý giáo viên đã ghi sẵn, chỉ chuẩn hóa và bổ sung cho tổng điểm đúng bằng ${safeScale} điểm).
Trả về JSON đúng cấu trúc:
{
  "summaryNote": "Nhận xét ngắn gọn về cách phân bổ điểm theo dàn ý",
  "sections": [
    {
      "partName": "1. Đảm bảo cấu trúc bài văn (Mở - Thân - Kết)",
      "requirement": "Mô tả cụ thể tiêu chí đạt điểm tối đa cho phần này",
      "maxPoints": 0.5
    }
  ]
}
Yêu cầu: Tạo từ 5 đến 8 mục chấm rõ ràng (gồm Cấu trúc, Mở bài, các luận điểm/ý chính trong Thân bài bám sát dàn ý giáo viên, Kết bài, Chính tả/Diễn đạt/Sáng tạo). Tổng tất cả maxPoints PHẢI đúng bằng ${safeScale}.`;

  const { text } = await generateWithFallback({
    parts: [{ text: prompt }],
    expectJson: true,
  });

  const parsed = safeParseJson<{
    summaryNote?: string;
    sections?: Array<{ partName?: string; requirement?: string; maxPoints?: number }>;
  }>(text);

  const sections: OutlineRubricSection[] = (parsed.sections || [])
    .filter((s) => s && (s.partName || s.requirement))
    .map((s, idx) => ({
      id: `sec-${Date.now()}-${idx}`,
      partName: String(s.partName || `Phần ${idx + 1}`).trim(),
      requirement: String(s.requirement || '').trim(),
      maxPoints: Math.max(0.25, Number(Number(s.maxPoints || 0.5).toFixed(2))),
    }));

  if (sections.length === 0) {
    throw new Error('Không thể trích xuất các phần biểu điểm từ dàn ý.');
  }

  return {
    sections,
    summaryNote:
      parsed.summaryNote ||
      `Đã gợi ý ${sections.length} phần chấm điểm theo dàn ý (thang ${safeScale} điểm).`,
  };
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
    teacherRubric?: TeacherGradingRubric;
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
  const roleDesc =
    params.role === 'teacher'
      ? 'Giáo viên Ngữ văn (xưng Trợ lý, gọi Thầy/Cô)'
      : `Học sinh ${params.studentName || 'em'} (xưng Trợ lý, gọi Em/Bạn)`;

  const activeRubric =
    params.teacherRubric?.enabled &&
    (params.teacherRubric.exactPromptDetail.trim() ||
      params.teacherRubric.outlineText.trim() ||
      params.teacherRubric.sections.length > 0)
      ? params.teacherRubric
      : null;

  const rubricContextBlock = activeRubric
    ? `
=== YÊU CẦU CHÍNH XÁC ĐỀ BÀI & DÀN Ý CHẤM CHUẨN CỦA GIÁO VIÊN ===
- Thang điểm chuẩn của bài: ${activeRubric.totalScale} điểm
${activeRubric.exactPromptDetail.trim() ? `- Đề bài chính xác & yêu cầu trọng tâm:\n${activeRubric.exactPromptDetail.trim().slice(0, 3000)}\n` : ''}${activeRubric.outlineText.trim() ? `- Dàn ý yêu cầu / Hướng dẫn chấm từ giáo viên:\n${activeRubric.outlineText.trim().slice(0, 6000)}\n` : ''}${
        activeRubric.sections.length > 0
          ? `- Bảng điểm chấm từng phần bắt buộc đối chiếu:\n${activeRubric.sections
              .map(
                (s, i) =>
                  `  ${i + 1}. ${s.partName} (Tối đa ${s.maxPoints} điểm): ${s.requirement}`
              )
              .join('\n')}`
          : ''
      }
=================================================================`
    : '';

  const sharedContext = `Khối lớp: Lớp ${params.gradeLevel} (GDPT 2018)
Thể loại: ${params.genre}
Đề bài / Tiêu đề: ${params.title}
Đối tượng xem báo cáo: ${roleDesc}
${rubricContextBlock}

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

  // STEP 1: Technical & Han-Viet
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

Hãy thực hiện Tầng 1 (Kỹ thuật: chính tả, ngữ pháp, dấu câu, cách dùng từ và giải nghĩa từ Hán–Việt nếu cần).
Trả về JSON theo đúng cấu trúc:
{
  "spelling": 8.5,
  "grammar": 8.5,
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
    } catch (err) {
      markFailure(0, extractRawError(err));
      throw err;
    }
  }

  // STEP 2: Structure & Coherence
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

Hãy thực hiện Tầng 2 (Cấu trúc: đánh giá bố cục Mở – Thân – Kết, tính liên kết giữa các đoạn và sự thống nhất chủ đề theo chuẩn GDPT 2018 Lớp ${params.gradeLevel}${activeRubric ? ', ĐẶC BIỆT đối chiếu chặt chẽ xem bài viết có đủ và đúng trình tự các phần trong Dàn ý yêu cầu của giáo viên hay không' : ''}).
Trả về JSON đúng cấu trúc:
{
  "structure": 8.5,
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
    } catch (err) {
      markFailure(1, extractRawError(err));
      throw err;
    }
  }

  // STEP 3: Content, Tone, Literary Devices & Academic Integrity
  if (!checkpoint.step3Data) {
    steps[2].status = 'running';
    steps[2].errorMessage = undefined;
    emit();
    try {
      const res3 = await generateWithFallback({
        expectJson: true,
        onModelAttempt: (model) => {
          steps[2].modelUsed = model;
          emit();
        },
        parts: [
          {
            text: `${sharedContext}

Hãy thực hiện Tầng 3 (Nội dung, Độ chính xác bám sát đề bài${activeRubric ? ' & đối chiếu từng ý trong Dàn ý yêu cầu của giáo viên' : ''}, Sắc thái biểu cảm, Biện pháp tu từ và Kiểm soát Chính trực học thuật).
Trả về JSON đúng cấu trúc:
{
  "content": 8.2,
  "emotion": 8.5,
  "argumentDepth": "Đánh giá độ sâu lý lẽ, bằng chứng và mức độ đáp ứng nội dung yêu cầu của đề bài",
  "emotionalNuance": "Đánh giá giọng văn, sắc thái biểu cảm",
  "literaryDevicesDetected": ["Biện pháp tu từ 1 kèm dẫn chứng ngắn", "Biện pháp 2"],
  "feedback": "Nhận xét tổng hợp tầng nội dung & nghệ thuật",
  "strengths": ["Điểm sáng 1", "Điểm sáng 2"],
  "improvements": [
    {
      "paragraphTag": "Đoạn 2",
      "issue": "Hạn chế hoặc ý còn thiếu so với yêu cầu đề bài",
      "guidance": "Hướng tự cải thiện"
    }
  ],
  "plagiarismCheck": {
    "originalityScore": 92,
    "riskLevel": "low",
    "assessment": "Đánh giá mức độ tự viết hay có dấu hiệu văn mẫu",
    "citationGuidance": "Hướng dẫn trích dẫn tác phẩm/dẫn chứng chuẩn mực"
  },
  "promptAccuracy": {
    "adherenceScore": 8.8,
    "topicStatus": "Đánh giá ngắn gọn: Đúng trọng tâm đề bài / Đạt phần lớn yêu cầu / Còn thiếu ý trọng tâm / Lệch đề",
    "coveredRequirements": ["Yêu cầu đề bài / dàn ý học sinh đã làm tốt 1", "Yêu cầu 2"],
    "missingRequirements": ["Ý còn thiếu hoặc làm chưa tới so với dàn ý yêu cầu"]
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
    } catch (err) {
      markFailure(2, extractRawError(err));
      throw err;
    }
  }

  const step1Data = checkpoint.step1Data;
  const step2Data = checkpoint.step2Data;
  const step3Data = checkpoint.step3Data;

  // STEP 4: Socratic Suggestions, GDPT 2018 Alignment & Markdown Synthesis
  steps[3].status = 'running';
  steps[3].errorMessage = undefined;
  emit();
  let step4Data: Step4Output;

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

Dữ liệu đã phân tích từ 3 tầng trước:
- Tầng 1 (Kỹ thuật): Chính tả ${step1Data.spelling}/10, Ngữ pháp ${step1Data.grammar}/10. ${step1Data.summary}
- Tầng 2 (Cấu trúc): Bố cục ${step2Data.structure}/10. ${step2Data.coherenceFeedback}
- Tầng 3 (Nội dung & Cảm xúc): Nội dung ${step3Data.content}/10, Cảm xúc ${step3Data.emotion}/10, Độ nguyên bản ${step3Data.plagiarismCheck?.originalityScore ?? 90}%.

Hãy thực hiện Tầng 4: Đặt 3 câu hỏi gợi mở Socratic (không viết hộ bài), chấm điểm tổng dự đoán${activeRubric ? ' (căn cứ CHÍNH XÁC theo Bảng điểm từng phần & Dàn ý yêu cầu của giáo viên, quy đổi về thang 10 ở predictedScore nếu thang điểm khác 10 và ghi rõ điểm từng phần trong outlineBreakdown)' : ''}, đề xuất XP/huy hiệu và viết báo cáo Markdown hoàn chỉnh của ứng dụng "Ươm mầm văn hay cùng cô Thẩm".
Trả về JSON đúng cấu trúc:
{
  "gdpt2018Alignment": "Đối chiếu yêu cầu cần đạt GDPT 2018 lớp ${params.gradeLevel}",
  "predictedScore": 8.4,
  "socraticSuggestions": [
    {
      "paragraphTag": "Đoạn thân bài",
      "question": "Câu hỏi gợi mở Socratic giúp học sinh tự đào sâu ý",
      "purpose": "Mục tiêu bồi đắp kỹ năng"
    }
  ],
  "conclusionAdvice": "Lời kết và định hướng nâng điểm cụ thể",
  "xpEarned": 140,
  "suggestedBadge": "Cây bút chính trực",
  "markdownReport": "### Báo cáo phân tích 4 tầng — Ươm mầm văn hay cùng cô Thẩm\\n..."${
    activeRubric
      ? `,
  "outlineBreakdown": {
    "totalScale": ${activeRubric.totalScale},
    "earnedTotal": 8.25,
    "sections": [
      {
        "partName": "Tên phần đúng như bảng điểm giáo viên",
        "requirement": "Yêu cầu của phần đó",
        "maxPoints": 1.0,
        "earnedPoints": 0.75,
        "status": "full hoặc partial hoặc missing",
        "feedback": "Giải thích cụ thể vì sao học sinh đạt mức điểm này cho phần này"
      }
    ]
  }`
      : ''
  }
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

  const spelling = clamp10(step1Data.spelling, 8.5);
  const grammar = clamp10(step1Data.grammar, 8.2);
  const structure = clamp10(step2Data.structure, 8.0);
  const content = clamp10(step3Data.content, 8.0);
  const emotion = clamp10(step3Data.emotion, 8.0);
  const avgFallback = Number(
    ((spelling + grammar + structure * 1.5 + content * 2 + emotion * 1.5) / 7).toFixed(1)
  );

  // Normalize outlineBreakdown if teacher rubric was active
  let outlineBreakdown: GradingResult['outlineBreakdown'];
  if (
    activeRubric &&
    step4Data.outlineBreakdown &&
    Array.isArray(step4Data.outlineBreakdown.sections) &&
    step4Data.outlineBreakdown.sections.length > 0
  ) {
    const normalizedSections: OutlineSectionGrade[] =
      step4Data.outlineBreakdown.sections.map((sec, idx) => {
        const refSec = activeRubric.sections[idx];
        const maxPoints = Math.max(
          0.25,
          Number(Number(sec.maxPoints ?? refSec?.maxPoints ?? 1).toFixed(2))
        );
        const rawEarned = Number(sec.earnedPoints ?? 0);
        const earnedPoints = Math.min(
          maxPoints,
          Math.max(0, Number((Number.isFinite(rawEarned) ? rawEarned : 0).toFixed(2)))
        );
        const ratio = earnedPoints / maxPoints;
        const status: 'full' | 'partial' | 'missing' =
          sec.status === 'full' || sec.status === 'partial' || sec.status === 'missing'
            ? sec.status
            : ratio >= 0.85
              ? 'full'
              : ratio >= 0.35
                ? 'partial'
                : 'missing';

        return {
          partName: sec.partName || refSec?.partName || `Phần ${idx + 1}`,
          requirement: sec.requirement || refSec?.requirement || '',
          maxPoints,
          earnedPoints,
          status,
          feedback: sec.feedback || '',
        };
      });

    const earnedTotal = Number(
      normalizedSections.reduce((sum, s) => sum + s.earnedPoints, 0).toFixed(2)
    );
    const totalScale = Number(
      normalizedSections.reduce((sum, s) => sum + s.maxPoints, 0).toFixed(2)
    ) || activeRubric.totalScale;

    outlineBreakdown = {
      totalScale,
      earnedTotal,
      sections: normalizedSections,
    };
  }

  const rubricPredictedOn10 =
    outlineBreakdown && outlineBreakdown.totalScale > 0
      ? Number(((outlineBreakdown.earnedTotal / outlineBreakdown.totalScale) * 10).toFixed(1))
      : undefined;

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
      predictedScore: clamp10(
        rubricPredictedOn10 ?? step4Data.predictedScore,
        avgFallback
      ),
    },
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
      'Em hãy tiếp tục rèn luyện lập luận và bổ sung dẫn chứng cụ thể để nâng cao điểm số.',
    xpEarned: Number(step4Data.xpEarned) || 120,
    suggestedBadge: step4Data.suggestedBadge || 'Nhà phê bình nhí',
    markdownReport:
      step4Data.markdownReport ||
      `### Báo cáo phân tích 4 tầng — Ươm mầm văn hay cùng cô Thẩm\n- **Đề bài:** ${params.title}\n- **Dự đoán điểm:** ${clamp10(rubricPredictedOn10 ?? step4Data.predictedScore, avgFallback)}/10\n- **Lời khuyên:** ${step4Data.conclusionAdvice || ''}`,
    modelUsed: lastModelUsed,
    promptAccuracy: step3Data.promptAccuracy
      ? {
          adherenceScore: clamp10(step3Data.promptAccuracy.adherenceScore, content),
          topicStatus:
            step3Data.promptAccuracy.topicStatus || 'Bám sát trọng tâm đề bài.',
          coveredRequirements: Array.isArray(step3Data.promptAccuracy.coveredRequirements)
            ? step3Data.promptAccuracy.coveredRequirements
            : [],
          missingRequirements: Array.isArray(step3Data.promptAccuracy.missingRequirements)
            ? step3Data.promptAccuracy.missingRequirements
            : [],
        }
      : undefined,
    outlineBreakdown,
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
