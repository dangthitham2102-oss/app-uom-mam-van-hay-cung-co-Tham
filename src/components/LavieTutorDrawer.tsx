import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { RotateCcw, Send, ShieldCheck, X } from 'lucide-react';
import { requestLavieChat } from '../services/lavieApi';
import type { ChatMessage, GradeLevel, UserRole } from '../types/lavie';

interface LavieTutorDrawerProps {
  open: boolean;
  onClose: () => void;
  initialRole: UserRole;
  initialGrade: GradeLevel;
  prefilledPrompt: string | null;
  onClearPrefilledPrompt: () => void;
  contextSummary?: string;
}

const ROLE_STARTERS: Record<UserRole, string[]> = {
  student: [
    'Em đang bí ý tưởng mở bài cho đề Nghị luận xã hội về tình bạn chân thành, trợ lý gợi mở giúp em với!',
    'Giải thích giúp em tác dụng của biện pháp tu từ ẩn dụ và nhân hóa kèm ví dụ lớp 8.',
    'Trợ lý viết hộ em trọn vẹn một bài văn tả cảnh mùa thu được không?',
  ],
  teacher: [
    'Gợi ý bảng tiêu chí Rubric 4 tầng cho bài viết phân tích nhân vật truyện ngắn lớp 8 theo GDPT 2018.',
    'Đề xuất 3 câu hỏi vấn đáp Socratic giúp học sinh lớp 9 tự phát hiện lỗi lập luận thiếu dẫn chứng.',
    'Tổng hợp những lỗi dùng từ Hán–Việt phổ biến nhất ở học sinh THCS và cách khắc phục trên lớp.',
  ],
  parent: [
    'Con tôi học lớp 7 nhưng viết văn còn khô khan, gia đình nên chọn sách gì để con mở rộng vốn từ biểu cảm?',
    'Làm sao để khuyến khích con tự suy nghĩ và viết văn mà không phụ thuộc vào văn mẫu trên mạng?',
    'Cách trò chuyện 15 phút mỗi tối giúp con phát triển tư duy ngôn ngữ và khả năng lập luận tự nhiên.',
  ],
};

function createWelcomeMessage(role: UserRole): ChatMessage {
  const greeting =
    role === 'teacher'
      ? 'Kính chào Thầy/Cô. Trợ lý **Ươm mầm văn hay cùng cô Thẩm** sẵn sàng đồng hành hỗ trợ xây dựng Rubric GDPT 2018, phân tích dữ liệu bài làm và thiết kế câu hỏi gợi mở trên lớp. Thầy/Cô cần trao đổi nội dung nào ạ?'
      : role === 'parent'
        ? 'Xin chào Quý Phụ huynh. **Ươm mầm văn hay cùng cô Thẩm** rất vui được làm cầu nối thông tin và tư vấn cách đồng hành phát triển tư duy ngôn ngữ, thói quen đọc sách cho con em lứa tuổi THCS. Quý Phụ huynh đang băn khoăn điều gì?'
        : 'Chào em! Chào mừng em đến với **Ươm mầm văn hay cùng cô Thẩm**. Em có thể hỏi về cách lập sơ đồ tư duy, biện pháp tu từ, từ Hán–Việt hoặc cùng vấn đáp Socratic để tháo gỡ đoạn văn đang viết dở nhé *(lưu ý: trợ lý sẽ gợi mở để em tự tỏa sáng, không viết hộ toàn bộ bài văn)*.';

  return {
    id: `welcome-${role}`,
    role: 'model',
    text: greeting,
    timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  };
}

export default function LavieTutorDrawer({
  open,
  onClose,
  initialRole,
  initialGrade,
  prefilledPrompt,
  onClearPrefilledPrompt,
  contextSummary,
}: LavieTutorDrawerProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(initialGrade);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(initialRole),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRole(initialRole);
  }, [initialRole]);

  useEffect(() => {
    setGradeLevel(initialGrade);
  }, [initialGrade]);

  useEffect(() => {
    if (open && prefilledPrompt) {
      setInput(prefilledPrompt);
      onClearPrefilledPrompt();
    }
  }, [open, prefilledPrompt, onClearPrefilledPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSwitchRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setMessages([createWelcomeMessage(nextRole)]);
    setError(null);
  };

  const handleSend = async (overrideMessage?: string) => {
    const textToSend = (overrideMessage ?? input).trim();
    if (!textToSend || loading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideMessage) setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await requestLavieChat({
        role,
        gradeLevel,
        message: textToSend,
        history: messages,
        contextSummary,
      });

      const modelMsg: ChatMessage = {
        id: `model-${Date.now()}`,
        role: 'model',
        text: res.reply,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối tới trợ lý cô Thẩm.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Trợ lý hội thoại Ươm mầm văn hay cùng cô Thẩm"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Trợ lý Ngữ văn · Cô Thẩm</h2>
            <p className="text-xs text-slate-500">
              Ươm mầm văn hay cùng cô Thẩm · Vấn đáp Socratic · Chuẩn GDPT 2018
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMessages([createWelcomeMessage(role)]);
                setError(null);
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Bắt đầu cuộc trò chuyện mới"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Đóng cửa sổ trợ lý"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Role & Grade Selector Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {(
              [
                { id: 'student', label: 'Học sinh' },
                { id: 'teacher', label: 'Giáo viên' },
                { id: 'parent', label: 'Phụ huynh' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => handleSwitchRole(r.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  role === r.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Chọn khối lớp THCS"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(Number(e.target.value) as GradeLevel)}
            className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-800"
          >
            <option value={6}>Ngữ văn Lớp 6</option>
            <option value={7}>Ngữ văn Lớp 7</option>
            <option value={8}>Ngữ văn Lớp 8</option>
            <option value={9}>Ngữ văn Lớp 9</option>
          </select>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <span className="text-[11px] text-slate-400 mb-1">
                {msg.role === 'user'
                  ? role === 'teacher'
                    ? 'Thầy/Cô'
                    : role === 'parent'
                      ? 'Phụ huynh'
                      : 'Học sinh'
                  : 'Trợ lý cô Thẩm'}{' '}
                · {msg.timestamp}
              </span>
              <div
                className={`max-w-[92%] rounded-xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#1D4ED8] text-white leading-relaxed'
                    : 'bg-slate-50 border border-slate-200 text-slate-800 lavie-prose'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="text-xs text-slate-500 italic">
              Trợ lý đang suy ngẫm và soạn phản hồi sư phạm...
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {messages.length <= 1 && !loading && (
            <div className="pt-2 space-y-2">
              <p className="text-xs text-slate-500">Gợi ý câu hỏi nhanh theo vai trò hiện tại:</p>
              <div className="space-y-2">
                {ROLE_STARTERS[role].map((starter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(starter)}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-[#1D4ED8] hover:text-slate-900 transition-colors leading-relaxed"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-4 border-t border-slate-200 bg-white space-y-2.5"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={2}
              placeholder="Nhập câu hỏi Ngữ văn, đoạn văn cần góp ý hoặc yêu cầu tư vấn..."
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 h-[42px]"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi
            </button>
          </div>
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            Cam kết chính trực học thuật: Trợ lý dẫn dắt bằng phương pháp Socratic, không viết hộ toàn bài.
          </p>
        </form>
      </div>
    </div>
  );
}
