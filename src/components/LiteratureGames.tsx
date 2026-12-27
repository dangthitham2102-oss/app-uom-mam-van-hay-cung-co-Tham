import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Flame,
  Gamepad2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { GradeLevel, StudentGamification } from '../types/lavie';

interface LiteratureGamesProps {
  gamification: StudentGamification;
  onAwardXp: (
    xpDelta: number,
    options?: { unlockRhetoric?: boolean }
  ) => void;
}

type GameMode = 'hanviet' | 'rhetoric' | 'paragraph';

interface QuizQuestion {
  id: string;
  grade: GradeLevel;
  prompt: string;
  quote?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ParagraphPuzzle {
  id: string;
  grade: GradeLevel;
  title: string;
  structureType: string;
  correctOrder: string[];
  initialOrder: number[];
  explanation: string;
}

const HAN_VIET_QUESTIONS: QuizQuestion[] = [
  {
    id: 'hv-1',
    grade: 6,
    prompt: 'Câu nào dưới đây viết ĐÚNG chính tả và dùng từ chuẩn xác?',
    options: [
      'Ông bà luôn dành cho cháu tình yêu thương vô bờ bến.',
      'Ông bà luôn giành cho cháu tình yêu thương vô bờ bến.',
      'Ông bà luôn dành cho cháu tình yêu thương vô bờ bến và suôn sẽ.',
      'Ông bà luôn giành cho cháu những kỷ niệm xâu sắc.',
    ],
    correctIndex: 0,
    explanation:
      'Phân biệt "dành" (để riêng cho ai, mang tính tình cảm/nhường nhịn) với "giành" (tranh đoạt, cố đạt lấy). Ngoài ra đúng chính tả là "suôn sẻ" và "sâu sắc".',
  },
  {
    id: 'hv-2',
    grade: 7,
    prompt: 'Yếu tố Hán–Việt "nhân" trong nhóm từ nào mang nghĩa là "lòng thương người"?',
    options: [
      'Nhân dân, công nhân, nhân chứng',
      'Nhân ái, nhân hậu, nhân đức',
      'Nguyên nhân, nhân quả, tác nhân',
      'Nhân bản, nhân sự, cá nhân',
    ],
    correctIndex: 1,
    explanation:
      '"Nhân" (仁) nghĩa là lòng yêu thương con người (nhân ái, nhân hậu, nhân đạo). Khác với "nhân" (人 - con người) và "nhân" (因 - nguyên do).',
  },
  {
    id: 'hv-3',
    grade: 8,
    prompt: 'Từ Hán–Việt "bàng quan" trong văn nghị luận xã hội có nghĩa chính xác là gì?',
    options: [
      'Ngạc nhiên, sửng sốt trước một hiện tượng mới lạ',
      'Đứng ngoài cuộc, thờ ơ xem như không liên quan đến mình',
      'Quan sát kỹ lưỡng mọi khía cạnh của vấn đề',
      'Lo lắng, bồn chồn khi đối diện với khó khăn',
    ],
    correctIndex: 1,
    explanation:
      '"Bàng" (旁) là bên cạnh, "quan" (觀) là nhìn. "Bàng quan" chỉ thái độ đứng bên ngoài nhìn, thờ ơ, vô cảm (rất hay dùng khi viết phản đề về lối sống vô cảm).',
  },
  {
    id: 'hv-4',
    grade: 9,
    prompt: 'Chọn câu KHÔNG mắc lỗi dùng sai nghĩa từ Hán–Việt:',
    options: [
      'Bức tranh thiên nhiên mùa thu hiện lên thật ngoạn mục và thê lương.',
      'Em rất ngưỡng mộ tinh thần hiếu học của các danh nhân đất Việt.',
      'Bạn ấy có điểm yếu là quá tự tin nên luôn khiêm tốn trước thầy cô.',
      'Cảnh hoàng hôn trên biển làm em cảm thấy bi quan và phấn khởi.',
    ],
    correctIndex: 1,
    explanation:
      '"Danh nhân" (người nổi tiếng có tài đức) dùng chuẩn xác. Các câu còn lại ghép cặp từ trái ngược sắc thái cảm xúc ("ngoạn mục" vs "thê lương", "bi quan" vs "phấn khởi").',
  },
  {
    id: 'hv-5',
    grade: 8,
    prompt: 'Yếu tố "thiên" trong từ "thiên vị" có nghĩa gốc Hán–Việt là gì?',
    options: [
      'Trời (thiên nhiên, thiên thanh)',
      'Một nghìn (thiên niên kỷ)',
      'Nghiêng lệch về một phía',
      'Dời chỗ (thiên đô)',
    ],
    correctIndex: 2,
    explanation:
      '"Thiên" (偏) nghĩa là lệch về một bên; "thiên vị" là đối xử không công bằng, nghiêng về một phía.',
  },
];

const RHETORIC_QUESTIONS: QuizQuestion[] = [
  {
    id: 'rh-1',
    grade: 6,
    prompt: 'Hai câu thơ sau sử dụng biện pháp tu từ nổi bật nào?',
    quote: '“Mặt trời của bắp thì nằm trên đồi / Mặt trời của mẹ, em nằm trên lưng.” (Nguyễn Khoa Điềm)',
    options: [
      'Ẩn dụ ("Mặt trời của mẹ" chỉ người con)',
      'Nói quá (Phóng đại)',
      'Chơi chữ đồng âm',
      'Liệt kê tăng tiến',
    ],
    correctIndex: 0,
    explanation:
      'Hình ảnh "Mặt trời của mẹ" là ẩn dụ sâu sắc ca ngợi đứa con chính là nguồn sáng, niềm tin và lẽ sống ấm áp trong lòng người mẹ.',
  },
  {
    id: 'rh-2',
    grade: 7,
    prompt: 'Biện pháp tu từ chính trong câu văn miêu tả sau là gì?',
    quote: '“Những chị tre nứa rì rào trò chuyện trong gió sớm, nghiêng mình soi bóng xuống dòng sông xanh.”',
    options: [
      'Hoán dụ',
      'Nhân hóa',
      'Nói giảm nói tránh',
      'Đảo ngữ',
    ],
    correctIndex: 1,
    explanation:
      'Gọi tre nứa là "chị" và gắn các hoạt động của con người ("trò chuyện", "nghiêng mình soi bóng") giúp cảnh vật trở nên gần gũi, có hồn.',
  },
  {
    id: 'rh-3',
    grade: 8,
    prompt: 'Tác dụng nổi bật của điệp ngữ "Buồn trông" trong tám câu cuối Kiều ở lầu Ngưng Bích là gì?',
    quote: '“Buồn trông cửa bể chiều hôm... / Buồn trông ngọn nước mới sa... / Buồn trông nội cỏ rầu rầu... / Buồn trông gió cuốn mặt duềnh...”',
    options: [
      'Tạo nhịp điệu vui tươi, sôi nổi cho khung cảnh biển chiều',
      'Tạo âm hưởng trầm buồn da diết, nhấn mạnh nỗi cô đơn và lo âu dâng trào',
      'Kể lại theo trình tự thời gian chuyến đi xa của Thúy Kiều',
      'Khẳng định sự bình thản của nhân vật trước sóng gió',
    ],
    correctIndex: 1,
    explanation:
      'Điệp ngữ "Buồn trông" lặp lại 4 lần ở đầu các cặp lục bát tạo cấu trúc điệp khúc cảm xúc, diễn tả nỗi buồn tăng tiến từ nhớ thương đến kinh hãi.',
  },
  {
    id: 'rh-4',
    grade: 9,
    prompt: 'Hình ảnh "Áo chàm" trong câu thơ của Tố Hữu thuộc biện pháp tu từ nào?',
    quote: '“Áo chàm đưa buổi phân li / Cầm tay nhau biết nói gì hôm nay...”',
    options: [
      'So sánh ngang bằng',
      'Hoán dụ (lấy trang phục đặc trưng chỉ đồng bào Việt Bắc)',
      'Nhân hóa',
      'Điệp cấu trúc',
    ],
    correctIndex: 1,
    explanation:
      '"Áo chàm" là hoán dụ lấy dấu hiệu trang phục gắn liền với đồng bào chiến khu Việt Bắc để gọi tên con người, gợi cảm xúc mộc mạc mà sâu nặng nghĩa tình.',
  },
  {
    id: 'rh-5',
    grade: 8,
    prompt: 'Câu văn nào vận dụng biện pháp TƯƠNG PHẢN (đối lập) để làm nổi bật luận điểm nghị luận?',
    options: [
      'Sách là người bạn đồng hành thân thiết của tuổi học trò.',
      'Nhiều gia đình ngồi chung một mâm cơm nhưng mỗi người lại chìm trong một màn hình riêng.',
      'Mùa xuân về, hoa đào, hoa mai, hoa mận cùng đua nhau khoe sắc.',
      'Tiếng trống trường vang lên báo hiệu giờ học mới bắt đầu.',
    ],
    correctIndex: 1,
    explanation:
      'Cặp hình ảnh đối lập "mâm cơm chung" – "màn hình riêng" tạo điểm nhấn sắc sảo, đánh động cảm xúc người đọc ngay từ mở bài nghị luận.',
  },
];

const PARAGRAPH_PUZZLES: ParagraphPuzzle[] = [
  {
    id: 'pp-1',
    grade: 8,
    title: 'Đoạn văn Nghị luận về Lòng biết ơn (Mô hình Tổng – Phân – Hợp)',
    structureType: 'Tổng – Phân – Hợp',
    correctOrder: [
      'Lòng biết ơn là một trong những phẩm chất nền tảng tạo nên vẻ đẹp nhân cách của con người.',
      'Trước hết, biết ơn giúp ta trân trọng công lao sinh thành của cha mẹ, sự dìu dắt của thầy cô và những hy sinh thầm lặng của thế hệ đi trước.',
      'Thực tế cho thấy, những người sống có nghĩa tình luôn nhận được sự tin yêu của cộng đồng và tìm thấy niềm hạnh phúc bền vững trong tâm hồn.',
      'Vì vậy, mỗi học sinh hôm nay cần nuôi dưỡng lòng biết ơn từ những lời cảm ơn chân thành và hành động tử tế mỗi ngày.',
    ],
    initialOrder: [2, 0, 3, 1],
    explanation:
      'Trình tự chuẩn: Câu chủ đề khái quát → Giải thích ý nghĩa → Dẫn chứng/biểu hiện thực tế → Câu kết khái quát và rút ra bài học hành động.',
  },
  {
    id: 'pp-2',
    grade: 7,
    title: 'Đoạn văn Tự sự kết hợp Miêu tả (Kỷ niệm buổi sớm quê hương)',
    structureType: 'Trình tự không gian & cảm xúc',
    correctOrder: [
      'Sáng sớm mùa hè ở quê ngoại luôn bắt đầu bằng làn gió mát rượi thổi qua rặng tre đầu ngõ.',
      'Từ chân trời phía đông, những tia nắng vàng nhạt khẽ len qua màn sương mỏng, đánh thức cả cánh đồng lúa còn đọng sương đêm.',
      'Trên con đường đất nhỏ, tiếng xe đạp lách cách hòa cùng tiếng trò chuyện rộn rã của các bác nông dân ra đồng.',
      'Đứng hít hà hương lúa non tinh khiết ấy, em bỗng thấy lòng bình yên đến lạ và thêm yêu mảnh đất tuổi thơ.',
    ],
    initialOrder: [3, 1, 0, 2],
    explanation:
      'Mạch đoạn văn đi từ ấn tượng tổng quát ban đầu → cảnh thiên nhiên (chân trời, đồng lúa) → sinh hoạt con người → cảm xúc lắng đọng khép lại đoạn.',
  },
];

export default function LiteratureGames({
  gamification,
  onAwardXp,
}: LiteratureGamesProps) {
  const [mode, setMode] = useState<GameMode>('rhetoric');

  // Quiz state (used for 'hanviet' and 'rhetoric')
  const questions = useMemo(
    () => (mode === 'hanviet' ? HAN_VIET_QUESTIONS : RHETORIC_QUESTIONS),
    [mode]
  );
  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  // Paragraph ordering state
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const currentPuzzle = PARAGRAPH_PUZZLES[puzzleIdx];
  const [orderIndices, setOrderIndices] = useState<number[]>(
    PARAGRAPH_PUZZLES[0].initialOrder
  );
  const [puzzleChecked, setPuzzleChecked] = useState<boolean | null>(null);

  const handleSwitchMode = (next: GameMode) => {
    setMode(next);
    setQIndex(0);
    setSelectedOption(null);
    setScore(0);
    setCombo(0);
    setQuizFinished(false);
    setPuzzleIdx(0);
    setOrderIndices(PARAGRAPH_PUZZLES[0].initialOrder);
    setPuzzleChecked(null);
  };

  const currentQuestion = questions[qIndex];

  const handleChooseOption = (optionIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optionIdx);
    const isCorrect = optionIdx === currentQuestion.correctIndex;
    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setScore((s) => s + 1);
      onAwardXp(20 + nextCombo * 5, {
        unlockRhetoric: mode === 'rhetoric' && nextCombo >= 3,
      });
    } else {
      setCombo(0);
    }
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 >= questions.length) {
      setQuizFinished(true);
    } else {
      setQIndex((i) => i + 1);
      setSelectedOption(null);
    }
  };

  const handleRestartQuiz = () => {
    setQIndex(0);
    setSelectedOption(null);
    setScore(0);
    setCombo(0);
    setQuizFinished(false);
  };

  const moveSentence = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= orderIndices.length) return;
    const next = [...orderIndices];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setOrderIndices(next);
    setPuzzleChecked(null);
  };

  const handleCheckPuzzle = () => {
    const isCorrect = orderIndices.every((val, idx) => val === idx);
    setPuzzleChecked(isCorrect);
    if (isCorrect) {
      onAwardXp(50);
    }
  };

  const handleNextPuzzle = () => {
    const nextIdx = (puzzleIdx + 1) % PARAGRAPH_PUZZLES.length;
    setPuzzleIdx(nextIdx);
    setOrderIndices(PARAGRAPH_PUZZLES[nextIdx].initialOrder);
    setPuzzleChecked(null);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Vườn Ươm Ngôn Từ · Học qua trò chơi tương tác chuẩn Ngữ văn THCS (GDPT 2018)
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 mt-1">
            Trò chơi Luyện kỹ năng Ngữ văn &amp; Tích lũy XP
          </h1>
        </div>

        <div className="flex items-center gap-4 text-xs bg-white border border-slate-200 rounded-xl px-4 py-2.5">
          <div>
            <p className="text-slate-500">Học sinh đang luyện</p>
            <p className="font-semibold text-slate-900">
              {gamification.studentName} · Lớp {gamification.className}
            </p>
          </div>
          <div className="h-7 w-px bg-slate-200" />
          <div>
            <p className="text-slate-500">Kinh nghiệm</p>
            <p className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
              {gamification.xp} XP (Cấp {gamification.level})
            </p>
          </div>
        </div>
      </div>

      {/* Mode Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(
          [
            {
              id: 'rhetoric' as const,
              title: 'Thám tử Biện pháp Tu từ',
              desc: 'Nhận diện Ẩn dụ, Hoán dụ, Nhân hóa, Điệp ngữ, Tương phản qua ngữ liệu văn học THCS.',
              xp: '+25 XP/câu · Mở huy hiệu Bậc thầy tu từ',
            },
            {
              id: 'hanviet' as const,
              title: 'Bắt lỗi Chính tả & Từ Hán–Việt',
              desc: 'Rèn độ chuẩn xác ngôn từ, phân biệt từ Hán–Việt đồng âm khác nghĩa và tránh lỗi diễn đạt.',
              xp: '+25 XP/câu · Chuẩn tầng Kỹ thuật',
            },
            {
              id: 'paragraph' as const,
              title: 'Kiến trúc sư Đoạn văn',
              desc: 'Sắp xếp các câu văn bị xáo trộn thành đoạn văn mạch lạc theo mô hình Tổng–Phân–Hợp & Tự sự.',
              xp: '+50 XP/đoạn · Chuẩn tầng Cấu trúc',
            },
          ]
        ).map((card) => {
          const active = mode === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleSwitchMode(card.id)}
              className={`text-left p-5 rounded-xl border-2 transition-all space-y-1.5 ${
                active
                  ? 'border-[#1D4ED8] bg-blue-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <Gamepad2
                  className={`w-5 h-5 ${active ? 'text-[#1D4ED8]' : 'text-slate-400'}`}
                />
                {active && (
                  <span className="text-[11px] font-semibold text-[#1D4ED8]">
                    Đang chơi
                  </span>
                )}
              </div>
              <h2 className="font-sans text-base font-semibold text-slate-900">
                {card.title}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              <p className="text-[11px] font-medium text-emerald-700 pt-1">{card.xp}</p>
            </button>
          );
        })}
      </div>

      {/* Active Game Arena */}
      {mode === 'paragraph' ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">
                Thử thách #{puzzleIdx + 1}/{PARAGRAPH_PUZZLES.length} · Khối {currentPuzzle.grade} · {currentPuzzle.structureType}
              </p>
              <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
                {currentPuzzle.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Đổi đoạn văn khác
            </button>
          </div>

          <p className="text-xs text-slate-600">
            Dùng nút mũi tên lên/xuống để sắp xếp 4 câu sau theo đúng mạch logic của đoạn văn:
          </p>

          <div className="space-y-3">
            {orderIndices.map((sentenceIdx, pos) => (
              <div
                key={sentenceIdx}
                className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] bg-blue-100 px-2 py-1 rounded-md shrink-0">
                  {pos + 1}
                </span>
                <p className="text-sm text-slate-800 leading-relaxed flex-1">
                  {currentPuzzle.correctOrder[sentenceIdx]}
                </p>
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={pos === 0}
                    onClick={() => moveSentence(pos, -1)}
                    className="p-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    title="Đưa lên trên"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pos === orderIndices.length - 1}
                    onClick={() => moveSentence(pos, 1)}
                    className="p-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    title="Đưa xuống dưới"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleCheckPuzzle}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
            >
              <Sparkles className="w-4 h-4" />
              Kiểm tra mạch đoạn văn
            </button>
          </div>

          {puzzleChecked !== null && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-1 ${
                puzzleChecked
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <p className="font-semibold flex items-center gap-1.5">
                {puzzleChecked ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    Chính xác tuyệt đối! Em vừa nhận +50 XP!
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-amber-700" />
                    Mạch liên kết chưa thật khớp — hãy để ý câu mở nêu chủ đề và câu kết có từ nối (như "Vì vậy", "Đứng hít hà...").
                  </>
                )}
              </p>
              {puzzleChecked && <p className="leading-relaxed">{currentPuzzle.explanation}</p>}
            </div>
          )}
        </section>
      ) : quizFinished ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto space-y-4">
          <Award className="w-10 h-10 text-[#1D4ED8] mx-auto" />
          <h2 className="text-2xl font-semibold text-slate-900">
            Hoàn thành vòng thử thách!
          </h2>
          <p className="text-sm text-slate-600">
            Em trả lời đúng{' '}
            <strong className="font-mono text-slate-900">
              {score} / {questions.length}
            </strong>{' '}
            câu hỏi. Điểm XP đã được cộng trực tiếp vào hồ sơ học tập của{' '}
            <strong>{gamification.studentName}</strong>.
          </p>
          <button
            type="button"
            onClick={handleRestartQuiz}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
          >
            <RotateCcw className="w-4 h-4" />
            Chơi lại vòng mới
          </button>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-mono font-semibold text-[#1D4ED8]">
                Câu {qIndex + 1} / {questions.length}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">Ngữ liệu Lớp {currentQuestion.grade}</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-700">
                <Flame className="w-3.5 h-3.5" />
                Combo x{combo}
              </span>
              <span className="font-mono font-semibold text-slate-800">
                Đúng: {score}
              </span>
            </div>
          </div>

          <h2 className="font-sans text-lg font-semibold text-slate-900">
            {currentQuestion.prompt}
          </h2>

          {currentQuestion.quote && (
            <blockquote className="p-4 rounded-xl bg-slate-50 border-l-4 border-[#1D4ED8] font-editorial italic text-base text-slate-800 leading-relaxed">
              {currentQuestion.quote}
            </blockquote>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === currentQuestion.correctIndex;
              let style =
                'border-slate-200 bg-white hover:border-[#1D4ED8] text-slate-800';
              if (selectedOption !== null) {
                if (isCorrect) {
                  style = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                } else if (isSelected && !isCorrect) {
                  style = 'border-red-400 bg-red-50 text-red-900';
                } else {
                  style = 'border-slate-200 bg-slate-50 text-slate-400';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={selectedOption !== null}
                  onClick={() => handleChooseOption(idx)}
                  className={`text-left p-4 rounded-xl border-2 text-sm leading-relaxed transition-all ${style}`}
                >
                  <span className="font-mono font-semibold mr-2">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  {opt}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 flex-1 min-w-[240px]">
                <p
                  className={`text-xs font-semibold ${
                    selectedOption === currentQuestion.correctIndex
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {selectedOption === currentQuestion.correctIndex
                    ? 'Chính xác! Em đã được cộng điểm XP.'
                    : 'Chưa chính xác — cùng xem giải thích sư phạm nhé:'}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {currentQuestion.explanation}
                </p>
              </div>
              <button
                type="button"
                onClick={handleNextQuestion}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] shrink-0"
              >
                {qIndex + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp theo →'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
