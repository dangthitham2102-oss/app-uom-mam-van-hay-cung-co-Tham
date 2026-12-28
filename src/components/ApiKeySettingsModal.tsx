import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cpu,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { GEMINI_MODEL_CARDS } from '../services/geminiConfig';
import type { GeminiModelId } from '../types/lavie';

interface ApiKeySettingsModalProps {
  open: boolean;
  selectedModel: GeminiModelId;
  onSave: (model: GeminiModelId) => void;
  onClose: () => void;
}

export default function ApiKeySettingsModal({
  open,
  selectedModel,
  onSave,
  onClose,
}: ApiKeySettingsModalProps) {
  const [modelInput, setModelInput] = useState<GeminiModelId>(selectedModel);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setModelInput(selectedModel);
    }
  }, [open, selectedModel]);

  if (!open) return null;

  const handleSave = () => {
    onSave(modelInput);
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt Model AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-[#1D4ED8] border border-blue-100">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Chọn Model AI ưu tiên
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Trợ lý AI đã được kết nối sẵn trên hệ thống — giáo viên, học sinh và phụ huynh sử dụng hoàn toàn tự do
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
            aria-label="Đóng cài đặt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#1D4ED8]" />
              Chọn Model AI ưu tiên (tự động chuyển dự phòng nếu gặp quá tải)
            </p>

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

          <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Hệ thống tự động chuyển đổi giữa 3 model dự phòng khi gặp quá tải mà không làm mất tiến trình chấm bài.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            Đóng
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Settings className="w-3.5 h-3.5" />}
            {savedNotice ? 'Đã lưu!' : 'Lưu model'}
          </button>
        </div>
      </div>
    </div>
  );
}
