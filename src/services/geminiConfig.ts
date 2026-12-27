import type { GeminiModelId, ModelCardOption } from '../types/lavie';

export const API_KEY_STORAGE_KEY = 'cotham_gemini_api_key_v1';
export const MODEL_STORAGE_KEY = 'cotham_gemini_model_v1';

export const GEMINI_MODEL_CARDS: ModelCardOption[] = [
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview',
    badge: 'Mặc định',
    description:
      'Tốc độ phản hồi nhanh, cân bằng tốt giữa độ chính xác sư phạm và hạn mức quota miễn phí cho chấm bài 4 tầng & sơ đồ tư duy.',
    speedTag: 'Nhanh · Khuyên dùng',
  },
  {
    id: 'gemini-3-pro-preview',
    label: 'Gemini 3 Pro Preview',
    badge: 'Chuyên sâu',
    description:
      'Phân tích chiều sâu nghị luận, cảm thụ văn học trung đại/hiện đại và thiết kế đề kiểm tra GDPT 2018 sắc sảo nhất.',
    speedTag: 'Tư duy sâu',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    badge: 'Dự phòng ổn định',
    description:
      'Phiên bản ổn định cao, tự động kích hoạt khi các model preview gặp quá tải hoặc hết hạn mức (429).',
    speedTag: 'Ổn định cao',
  },
];

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-3-flash-preview';

export const FALLBACK_MODEL_ORDER: GeminiModelId[] = [
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
  'gemini-2.5-flash',
];

export function getStoredApiKey(): string {
  try {
    return (window.localStorage.getItem(API_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getStoredModel(): GeminiModelId {
  try {
    const raw = window.localStorage.getItem(MODEL_STORAGE_KEY) as GeminiModelId | null;
    if (raw && FALLBACK_MODEL_ORDER.includes(raw)) {
      return raw;
    }
    return DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function setStoredModel(model: GeminiModelId): void {
  try {
    window.localStorage.setItem(MODEL_STORAGE_KEY, model);
  } catch {
    // Ignore storage errors
  }
}

export function buildModelFallbackChain(preferred?: GeminiModelId): GeminiModelId[] {
  const start = preferred || getStoredModel();
  return [start, ...FALLBACK_MODEL_ORDER.filter((m) => m !== start)];
}
