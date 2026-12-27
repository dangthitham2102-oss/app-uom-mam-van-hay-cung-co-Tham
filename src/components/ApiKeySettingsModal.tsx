import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GEMINI_MODEL_CARDS } from '../services/geminiConfig';
import type { GeminiModelId } from '../types/lavie';

interface ApiKeySettingsModalProps {
  open: boolean;
  required?: boolean;
  apiKey: string;
  selectedModel: GeminiModelId;
  onSave: (apiKey: string, model: GeminiModelId) => void;
  onClose: () => void;
}

export default function ApiKeySettingsModal({
  open,
  required = false,
  apiKey,
  selectedModel,
  onSave,
  onClose,
}: ApiKeySettingsModalProps) {
  const [keyInput, setKeyInput] = useState(apiKey);
  const [modelInput, setModelInput] = useState<GeminiModelId>(selectedModel);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setKeyInput(apiKey);
      setModelInput(selectedModel);
      setError(null);
    }
  }, [open, apiKey, selectedModel]);

  if (!open) return null;

  const isMandatory = required && !apiKey;

  const handleSave = () => {
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setError(
        'Vui lòng dán khóa Gemini API Key (bắt đầu bằng AIza...) để kích hoạt các tính năng AI.'
      );
      return;
    }
    setError(null);
    onSave(trimmed, modelInput);
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 600);
  };

  const handleClearKey = () => {
    setKeyInput('');
    onSave('', modelInput);
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Thiết lập Model AI và Gemini API Key"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-[#1D4ED8] border border-blue-100">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Thiết lập Model AI &amp; Gemini API Key
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ươm mầm văn hay cùng cô Thẩm · Lưu khóa cục bộ trên trình duyệt, tự động chuyển model dự phòng khi quá tải
              </p>
            </div>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
              aria-label="Đóng thiết lập"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {!apiKey && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Chưa có Gemini API Key — vui lòng nhập khóa để sử dụng các tính năng AI
                </p>
                <p className="text-red-700 leading-relaxed">
                  Bạn có thể tạo khóa miễn phí tại Google AI Studio trong 30 giây. Khóa chỉ lưu trong{' '}
                  <code className="font-mono bg-red-100 px-1 rounded">localStorage</code> trên máy của bạn.
                </p>
              </div>
            </div>
          )}

          {/* Step 1: API Key Input */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="gemini-api-key-input"
                className="text-xs font-semibold text-slate-900"
              >
                1. Khóa Gemini API Key cá nhân
              </label>
              <a
                href="https://aistudio.google.com/api-keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                Lấy API Key miễn phí tại Google AI Studio
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="gemini-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    setError(null);
                  }}
                  placeholder="Dán Gemini API Key của bạn (ví dụ: AIzaSy...)"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  title={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {apiKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="p-2.5 rounded-lg border border-slate-300 text-slate-500 hover:text-red-600 hover:border-red-300 transition-colors"
                  title="Xóa API Key đã lưu"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {error && <p className="text-xs text-red-700 font-medium">{error}</p>}

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">Hướng dẫn nhanh lấy API Key:</p>
              <ol className="list-decimal pl-4 space-y-0.5">
                <li>
                  Truy cập{' '}
                  <a
                    href="https://aistudio.google.com/api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] underline"
                  >
                    https://aistudio.google.com/api-keys
                  </a>{' '}
                  và đăng nhập tài khoản Google.
                </li>
                <li>Nhấn <strong>Create API key</strong> → sao chép chuỗi khóa vừa tạo.</li>
                <li>Dán vào ô trên và nhấn <strong>Lưu cấu hình</strong>.</li>
              </ol>
            </div>
          </div>

          {/* Step 2: Model Selection Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#1D4ED8]" />
                2. Chọn Model AI ưu tiên (tự động chuyển dự phòng nếu gặp lỗi/quá tải)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {GEMINI_MODEL_CARDS.map((card) => {
                const isSelected = modelInput === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setModelInput(card.id)}
                    className={`text-left p-4 rounded-xl border-2 transition-all flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-[#1D4ED8] bg-blue-50/50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            isSelected
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {card.badge}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{card.label}</p>
                      <p className="text-[11px] font-mono text-slate-500">{card.id}</p>
                      <p className="text-xs text-slate-600 leading-relaxed">{card.description}</p>
                    </div>
                    <p className="text-[11px] font-medium text-[#1D4ED8] flex items-center gap-1 pt-1">
                      <Sparkles className="w-3 h-3" />
                      {card.speedTag}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Cơ chế Fallback tự động: nếu model đang chọn gặp lỗi quota (429) hoặc gián đoạn, ứng dụng sẽ lập tức thử lại với model kế tiếp mà không làm mất dữ liệu các bước trước.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          {isMandatory ? (
            <p className="text-xs font-medium text-red-600">
              Bắt buộc nhập Gemini API Key để bắt đầu sử dụng ứng dụng.
            </p>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              Đóng
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <KeyRound className="w-3.5 h-3.5" />}
            {savedNotice ? 'Đã lưu cấu hình!' : 'Lưu API Key & Model'}
          </button>
        </div>
      </div>
    </div>
  );
}
