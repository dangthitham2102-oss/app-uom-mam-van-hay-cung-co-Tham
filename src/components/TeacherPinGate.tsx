import { type FormEvent, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

interface TeacherPinGateProps {
  areaName: string;
  onVerify: (attempt: string) => boolean;
}

export default function TeacherPinGate({ areaName, onVerify }: TeacherPinGateProps) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (onVerify(pinInput)) {
      setError(null);
      setPinInput('');
    } else {
      setError('Mã PIN chưa chính xác. Vui lòng thử lại.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-20">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5 text-center shadow-sm"
      >
        <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-900">
            Khu vực Giáo viên được bảo vệ
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Nhập mã PIN của cô Thẩm để truy cập mục <strong>{areaName}</strong>.
          </p>
        </div>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pinInput}
          onChange={(e) => {
            setPinInput(e.target.value);
            setError(null);
          }}
          placeholder="Nhập mã PIN giáo viên..."
          className="w-full px-4 py-2.5 text-center font-mono tracking-widest text-base border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
        />

        {error && <p className="text-xs text-red-700 font-medium">{error}</p>}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          Mở khóa Khu vực Giáo viên
        </button>
      </form>
    </div>
  );
}
