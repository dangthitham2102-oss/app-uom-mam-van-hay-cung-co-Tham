import type {
  GradingResult,
  WritingRubricAssessment,
  WritingRubricScoringBand,
  WritingRubricSubItem,
} from '../types/lavie';

export interface ContentSubItemTemplate {
  id: string;
  label: string;
  maxScore: number;
  requirement: string;
}

export interface WritingRubricSpec {
  id: string;
  genreName: string;
  matchKeywords: string[];
  a_requirement: string;
  b_requirement: string;
  c_introNote: string;
  c_subItems: ContentSubItemTemplate[];
  d_requirement: string;
  e_requirement: string;
  scoringBands: WritingRubricScoringBand[];
}

export const PROBLEM_SOLVING_SCORING_BANDS_10: WritingRubricScoringBand[] = [
  {
    id: 'excellent',
    minScore: 7.5,
    maxScore: 10.0,
    rangeLabel: 'Từ 7,5 điểm → 10,0 điểm',
    levelLabel: 'Đáp ứng tốt (Giỏi – Xuất sắc)',
    description:
      'Bài văn đáp ứng tốt yêu cầu về nội dung và hình thức. Xác định rõ vấn đề cần giải quyết; trình bày được quan điểm rõ ràng, hệ thống luận điểm chặt chẽ, lí lẽ thuyết phục và bằng chứng thực tế phù hợp. Phân tích sâu sắc thực trạng, bản chất, mặt tích cực/tiêu cực (nguyên nhân, hậu quả), nêu được ý kiến trái chiều để phản bác và đề xuất được những giải pháp thiết thực, khả thi. Biết kết hợp lập luận với liên hệ thực tiễn và suy nghĩ của bản thân. Diễn đạt mạch lạc, lập luận sắc bén, có cách nhìn nhận vấn đề sáng tạo. Có thể mắc một vài lỗi nhỏ về diễn đạt, chính tả.',
  },
  {
    id: 'good',
    minScore: 5.0,
    maxScore: 7.25,
    rangeLabel: 'Từ 5,0 điểm → dưới 7,5 điểm',
    levelLabel: 'Cơ bản đáp ứng (Khá)',
    description:
      'Bài văn cơ bản đáp ứng yêu cầu của đề bài, xác định được vấn đề cần giải quyết và thể hiện được quan điểm của bản thân. Bước đầu xây dựng được hệ thống luận điểm, có lí lẽ và bằng chứng minh họa; đề cập đến nguyên nhân, hậu quả hoặc giải pháp nhưng phân tích chưa thật sâu sắc, một số ý còn đơn giản. Diễn đạt tương đối mạch lạc, bố cục cơ bản hợp lí. Còn mắc một vài lỗi về lập luận, dùng từ, đặt câu hoặc chính tả.',
  },
  {
    id: 'developing',
    minScore: 2.5,
    maxScore: 4.75,
    rangeLabel: 'Từ 2,5 điểm → dưới 5,0 điểm',
    levelLabel: 'Còn sơ sài (Trung bình yếu)',
    description:
      'Bài văn bước đầu đề cập đến vấn đề nghị luận nhưng nội dung còn sơ sài, quan điểm chưa rõ ràng. Hệ thống luận điểm chưa đầy đủ hoặc thiếu chặt chẽ; lí lẽ còn đơn giản, bằng chứng hạn chế, chưa phản bác ý kiến trái chiều hoặc giải pháp chưa cụ thể, thiếu tính khả thi. Bố cục chưa hợp lí, lập luận còn lúng túng. Mắc một số lỗi về diễn đạt, dùng từ, đặt câu và chính tả.',
  },
  {
    id: 'weak',
    minScore: 0.5,
    maxScore: 2.25,
    rangeLabel: 'Từ 0,5 điểm → dưới 2,5 điểm',
    levelLabel: 'Nhiều thiếu sót (Yếu – Kém)',
    description:
      'Bài văn còn nhiều thiếu sót, chưa xác định rõ vấn đề nghị luận hoặc chủ yếu kể lại, miêu tả hiện tượng mà chưa thể hiện được quan điểm và lập luận. Lí lẽ, bằng chứng nghèo nàn hoặc không phù hợp; chưa đề xuất được giải pháp rõ ràng. Bố cục rời rạc, diễn đạt lủng củng, mắc nhiều lỗi về dùng từ, đặt câu và chính tả.',
  },
  {
    id: 'zero',
    minScore: 0.0,
    maxScore: 0.25,
    rangeLabel: '0,0 điểm',
    levelLabel: 'Không đạt',
    description: 'Học sinh bỏ giấy trắng hoặc viết vài câu vô nghĩa, không liên quan đến đề bài.',
  },
];

export const GENERAL_WRITING_SCORING_BANDS_10: WritingRubricScoringBand[] = [
  {
    id: 'excellent',
    minScore: 7.5,
    maxScore: 10.0,
    rangeLabel: 'Từ 7,5 điểm → 10,0 điểm',
    levelLabel: 'Đáp ứng tốt (Giỏi – Xuất sắc)',
    description:
      'Bài văn đáp ứng tốt yêu cầu về kiểu bài, nội dung và hình thức. Xác định chính xác trọng tâm đề bài, triển khai mạch lạc, giàu cảm xúc/lập luận sâu sắc, có dẫn chứng tiêu biểu phù hợp. Diễn đạt trong sáng, có sáng tạo và dấu ấn cá nhân. Có thể mắc một vài lỗi nhỏ không đáng kể.',
  },
  {
    id: 'good',
    minScore: 5.0,
    maxScore: 7.25,
    rangeLabel: 'Từ 5,0 điểm → dưới 7,5 điểm',
    levelLabel: 'Cơ bản đáp ứng (Khá)',
    description:
      'Bài văn cơ bản đáp ứng yêu cầu của đề bài, bố cục đủ ba phần hợp lí, có ý chính và dẫn chứng minh họa nhưng phân tích/biểu đạt ở một số đoạn chưa thật sâu sắc. Diễn đạt tương đối mạch lạc, còn mắc một vài lỗi nhỏ về dùng từ, đặt câu hoặc chính tả.',
  },
  {
    id: 'developing',
    minScore: 2.5,
    maxScore: 4.75,
    rangeLabel: 'Từ 2,5 điểm → dưới 5,0 điểm',
    levelLabel: 'Còn sơ sài (Trung bình yếu)',
    description:
      'Bài văn bước đầu chạm tới yêu cầu đề bài nhưng nội dung còn sơ lược, ý triển khai thiếu chặt chẽ, dẫn chứng/chi tiết hạn chế. Bố cục chưa cân đối, còn mắc một số lỗi về diễn đạt, dùng từ, đặt câu và chính tả.',
  },
  {
    id: 'weak',
    minScore: 0.5,
    maxScore: 2.25,
    rangeLabel: 'Từ 0,5 điểm → dưới 2,5 điểm',
    levelLabel: 'Nhiều thiếu sót (Yếu – Kém)',
    description:
      'Bài văn còn nhiều thiếu sót, chưa xác định rõ yêu cầu kiểu bài hoặc lạc hướng; ý nghèo nàn, thiếu chi tiết/bằng chứng phù hợp; bố cục rời rạc, diễn đạt lủng củng, mắc nhiều lỗi chính tả và ngữ pháp.',
  },
  {
    id: 'zero',
    minScore: 0.0,
    maxScore: 0.25,
    rangeLabel: '0,0 điểm',
    levelLabel: 'Không đạt',
    description: 'Học sinh bỏ giấy trắng hoặc viết vài câu vô nghĩa, không liên quan đến đề bài.',
  },
];

export const WRITING_RUBRICS: WritingRubricSpec[] = [
  {
    id: 'nlxh-giai-quyet-van-de',
    genreName: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    matchKeywords: ['nghị luận xã hội', 'vấn đề cần giải quyết', 'giải quyết'],
    a_requirement: 'Đảm bảo cấu trúc bài văn có đầy đủ ba phần: Mở bài, Thân bài, Kết bài.',
    b_requirement:
      'Xác định đúng yêu cầu của đề: Viết bài văn nghị luận về một vấn đề cần giải quyết (xác định đúng đối tượng, phạm vi và vấn đề nghị luận nêu ở đề bài).',
    c_introNote:
      'Học sinh triển khai vấn đề theo nhiều cách, nhưng cần lựa chọn nội dung trình bày và cách viết phù hợp đảm bảo đầy đủ các yêu cầu sau:',
    c_subItems: [
      {
        id: 'c_opening',
        label: 'Mở bài',
        maxScore: 1.0,
        requirement:
          'Giới thiệu đúng vấn đề cần giải quyết trong đề bài và nêu rõ sự cần thiết của việc bàn luận về vấn đề.',
      },
      {
        id: 'c_arguments',
        label: 'Thân bài — Hệ thống luận điểm (lí lẽ & bằng chứng)',
        maxScore: 3.5,
        requirement:
          'Triển khai các luận điểm thể hiện quan điểm của người viết trên từng khía cạnh: (1) Bản chất/biểu hiện của vấn đề; (2) Mặt tích cực & lợi ích (hoặc nguyên nhân); (3) Mặt tiêu cực & hậu quả có thể gánh chịu — mỗi luận điểm đều nêu lí lẽ chặt chẽ và bằng chứng thực tế phù hợp.',
      },
      {
        id: 'c_counter_argument',
        label: 'Thân bài — Nêu ý kiến trái chiều và phản bác',
        maxScore: 1.25,
        requirement:
          'Nêu được ý kiến trái chiều liên quan đến vấn đề và đưa ra lí lẽ phản bác hợp lí, sắc sảo, thuyết phục.',
      },
      {
        id: 'c_solutions',
        label: 'Thân bài — Đề xuất giải pháp có tính khả thi',
        maxScore: 1.25,
        requirement:
          'Đề xuất những giải pháp cụ thể, thiết thực, có tính khả thi để giải quyết hiệu quả vấn đề (gắn với nhận thức và hành động liên hệ bản thân).',
      },
      {
        id: 'c_conclusion',
        label: 'Kết bài',
        maxScore: 1.0,
        requirement:
          'Khẳng định tầm quan trọng của việc nhận thức đúng và giải quyết hiệu quả vấn đề nêu ra.',
      },
    ],
    d_requirement:
      'Trình bày mạch lạc, thuyết phục, không mắc lỗi chính tả, dùng từ, đặt câu.',
    e_requirement:
      'Bài văn thể hiện quan điểm rõ ràng, lập luận thuyết phục và cách nhìn nhận sâu sắc về vấn đề; kết hợp linh hoạt giữa lí lẽ, bằng chứng thực tế và liên hệ bản thân, đồng thời đề xuất những giải pháp thiết thực, sáng tạo.',
    scoringBands: PROBLEM_SOLVING_SCORING_BANDS_10,
  },
  {
    id: 'phan-tich-tac-pham',
    genreName: 'Viết bài văn phân tích tác phẩm văn học',
    matchKeywords: ['phân tích tác phẩm', 'tác phẩm văn học', 'nghị luận văn học', 'thơ', 'truyện'],
    a_requirement: 'Đảm bảo cấu trúc bài văn có đầy đủ ba phần: Mở bài, Thân bài, Kết bài.',
    b_requirement:
      'Xác định đúng yêu cầu của đề: Phân tích được nội dung chủ đề và những nét đặc sắc về hình thức nghệ thuật của tác phẩm văn học.',
    c_introNote:
      'Học sinh triển khai bài phân tích theo trình tự hợp lí, bảo đảm các yêu cầu trọng tâm sau:',
    c_subItems: [
      {
        id: 'c_opening',
        label: 'Mở bài',
        maxScore: 1.0,
        requirement:
          'Giới thiệu khái quát tác giả, tác phẩm/đoạn trích và nêu ấn tượng, vấn đề trọng tâm cần phân tích.',
      },
      {
        id: 'c_content_theme',
        label: 'Thân bài — Phân tích nội dung & chủ đề',
        maxScore: 3.0,
        requirement:
          'Phân tích rõ mạch nội dung, chủ đề, tư tưởng, tình cảm của tác giả; có trích dẫn bằng chứng chính xác từ văn bản.',
      },
      {
        id: 'c_artistry',
        label: 'Thân bài — Phân tích đặc sắc nghệ thuật',
        maxScore: 2.0,
        requirement:
          'Chỉ ra và phân tích hiệu quả của các yếu tố nghệ thuật tiêu biểu (thể thơ/cốt truyện, hình ảnh, từ ngữ, biện pháp tu từ, giọng điệu...).',
      },
      {
        id: 'c_evaluation',
        label: 'Thân bài — Đánh giá chung & liên hệ mở rộng',
        maxScore: 1.0,
        requirement:
          'Đánh giá giá trị tư tưởng – thẩm mĩ của tác phẩm, kết nối thông điệp nhân văn với đời sống hoặc liên hệ tác phẩm cùng đề tài.',
      },
      {
        id: 'c_conclusion',
        label: 'Kết bài',
        maxScore: 1.0,
        requirement:
          'Khẳng định sức sống, giá trị của tác phẩm và nêu cảm nghĩ, bài học lắng đọng đối với người đọc.',
      },
    ],
    d_requirement:
      'Trình bày mạch lạc, trích dẫn thơ/văn chuẩn xác, không mắc lỗi chính tả, dùng từ, đặt câu.',
    e_requirement:
      'Cảm thụ tinh tế, có cách diễn đạt giàu hình ảnh, góc nhìn cá nhân sâu sắc và liên hệ văn học giàu sức gợi.',
    scoringBands: GENERAL_WRITING_SCORING_BANDS_10,
  },
  {
    id: 'phan-tich-nhan-vat',
    genreName: 'Viết bài văn phân tích đặc điểm nhân vật văn học',
    matchKeywords: ['nhân vật'],
    a_requirement: 'Đảm bảo cấu trúc bài văn có đầy đủ ba phần: Mở bài, Thân bài, Kết bài.',
    b_requirement:
      'Xác định đúng yêu cầu của đề: Phân tích các đặc điểm tiêu biểu của nhân vật trong tác phẩm văn học.',
    c_introNote:
      'Học sinh triển khai bài phân tích nhân vật đảm bảo các yêu cầu sau:',
    c_subItems: [
      {
        id: 'c_opening',
        label: 'Mở bài',
        maxScore: 1.0,
        requirement:
          'Giới thiệu tác phẩm, tác giả, nhân vật cần phân tích và khái quát ấn tượng nổi bật về nhân vật.',
      },
      {
        id: 'c_traits',
        label: 'Thân bài — Phân tích các đặc điểm tiêu biểu của nhân vật',
        maxScore: 3.5,
        requirement:
          'Lần lượt làm rõ từng nét tính cách, phẩm chất của nhân vật qua lai lịch, ngoại hình, hành động, lời nói, nội tâm (kèm dẫn chứng cụ thể từ văn bản).',
      },
      {
        id: 'c_art_character',
        label: 'Thân bài — Nghệ thuật xây dựng nhân vật',
        maxScore: 1.5,
        requirement:
          'Nhận xét nghệ thuật khắc họa nhân vật (tình huống truyện, chi tiết đắt giá, ngôi kể, ngôn ngữ đối thoại/độc thoại...).',
      },
      {
        id: 'c_meaning',
        label: 'Thân bài — Ý nghĩa hình tượng & thông điệp tác giả',
        maxScore: 1.0,
        requirement:
          'Làm rõ thông điệp nhà văn gửi gắm qua nhân vật và sự liên hệ với đời sống.',
      },
      {
        id: 'c_conclusion',
        label: 'Kết bài',
        maxScore: 1.0,
        requirement:
          'Khẳng định ấn tượng sâu sắc về nhân vật và bài học nhận thức, tình cảm cho bản thân.',
      },
    ],
    d_requirement:
      'Trình bày mạch lạc, thuyết phục, không mắc lỗi chính tả, dùng từ, đặt câu.',
    e_requirement:
      'Phân tích tinh tế tâm lí nhân vật, cách diễn đạt giàu cảm xúc, có góc nhìn đánh giá sâu sắc và sáng tạo.',
    scoringBands: GENERAL_WRITING_SCORING_BANDS_10,
  },
  {
    id: 'ke-lai-trai-nghiem',
    genreName: 'Viết bài văn kể lại trải nghiệm/kỷ niệm',
    matchKeywords: ['trải nghiệm', 'kỷ niệm', 'kể lại', 'tự sự'],
    a_requirement: 'Đảm bảo cấu trúc bài văn có đầy đủ ba phần: Mở bài, Thân bài, Kết bài.',
    b_requirement:
      'Xác định đúng yêu cầu của đề: Kể lại một trải nghiệm/kỷ niệm sâu sắc của bản thân bằng ngôi kể phù hợp.',
    c_introNote:
      'Học sinh kể câu chuyện chân thực, hấp dẫn và đảm bảo các yêu cầu sau:',
    c_subItems: [
      {
        id: 'c_opening',
        label: 'Mở bài',
        maxScore: 1.0,
        requirement: 'Giới thiệu được trải nghiệm/kỷ niệm đáng nhớ và cảm xúc khái quát ban đầu.',
      },
      {
        id: 'c_plot',
        label: 'Thân bài — Bối cảnh & diễn biến sự việc hợp lí',
        maxScore: 3.5,
        requirement:
          'Trình bày rõ không gian, thời gian, nhân vật liên quan và diễn biến câu chuyện theo trình tự mạch lạc, có cao trào/chi tiết điểm nhấn.',
      },
      {
        id: 'c_desc_emotion',
        label: 'Thân bài — Kết hợp yếu tố miêu tả & biểu cảm',
        maxScore: 1.5,
        requirement:
          'Lồng ghép tự nhiên chi tiết miêu tả cảnh vật/con người và bộc lộ chân thực suy nghĩ, cảm xúc trong từng thời điểm.',
      },
      {
        id: 'c_reflection',
        label: 'Thân bài — Suy ngẫm & bài học trưởng thành',
        maxScore: 1.0,
        requirement: 'Nêu rõ tác động của trải nghiệm đối với nhận thức hoặc sự trưởng thành của bản thân.',
      },
      {
        id: 'c_conclusion',
        label: 'Kết bài',
        maxScore: 1.0,
        requirement: 'Khẳng định ý nghĩa lâu bền của kỷ niệm và cảm xúc lắng đọng ở hiện tại.',
      },
    ],
    d_requirement:
      'Trình bày mạch lạc, tự nhiên, không mắc lỗi chính tả, dùng từ, đặt câu.',
    e_requirement:
      'Cách kể chuyện lôi cuốn, chi tiết đời thực giàu sức gợi, giọng văn chân thành và có cách mở/kết bài sáng tạo.',
    scoringBands: GENERAL_WRITING_SCORING_BANDS_10,
  },
  {
    id: 'bieu-cam',
    genreName: 'Viết bài văn biểu cảm về người thân/ sự việc',
    matchKeywords: ['biểu cảm', 'người thân'],
    a_requirement: 'Đảm bảo cấu trúc bài văn có đầy đủ ba phần: Mở bài, Thân bài, Kết bài.',
    b_requirement:
      'Xác định đúng yêu cầu của đề: Bộc lộ tình cảm, cảm xúc chân thành về con người hoặc sự việc.',
    c_introNote:
      'Học sinh triển khai mạch cảm xúc tự nhiên, sâu lắng đảm bảo các yêu cầu sau:',
    c_subItems: [
      {
        id: 'c_opening',
        label: 'Mở bài',
        maxScore: 1.0,
        requirement: 'Giới thiệu đối tượng biểu cảm (người thân/sự việc) và ấn tượng, tình cảm chung.',
      },
      {
        id: 'c_feelings',
        label: 'Thân bài — Triển khai các cung bậc cảm xúc sâu sắc',
        maxScore: 3.5,
        requirement:
          'Biểu đạt rõ nét những cung bậc tình cảm, suy nghĩ chân thành gắn với đặc điểm tiêu biểu của đối tượng.',
      },
      {
        id: 'c_narrative_desc',
        label: 'Thân bài — Kết hợp yếu tố tự sự & miêu tả nâng đỡ cảm xúc',
        maxScore: 2.5,
        requirement:
          'Chọn lọc kỷ niệm tiêu biểu và chi tiết miêu tả giàu hình ảnh, sử dụng biện pháp tu từ để làm nổi bật tình cảm.',
      },
      {
        id: 'c_conclusion',
        label: 'Kết bài',
        maxScore: 1.0,
        requirement: 'Khẳng định tình cảm gắn bó bền chặt và lời nhắn nhủ/mong ước chân thành.',
      },
    ],
    d_requirement:
      'Trình bày mạch lạc, giàu nhạc điệu, không mắc lỗi chính tả, dùng từ, đặt câu.',
    e_requirement:
      'Cảm xúc chân thực mà tinh tế, hình ảnh giàu sức gợi, vận dụng linh hoạt biện pháp tu từ và có dấu ấn riêng.',
    scoringBands: GENERAL_WRITING_SCORING_BANDS_10,
  },
];

export function getWritingRubricSpec(genre: string): WritingRubricSpec {
  const normalized = (genre || '').toLowerCase();
  const matched = WRITING_RUBRICS.find((spec) =>
    spec.matchKeywords.some((kw) => normalized.includes(kw))
  );
  return matched || WRITING_RUBRICS[0];
}

/**
 * Rounds any numeric score to the standard Vietnamese Literature step of 0.25.
 */
export function roundToQuarter(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 4) / 4;
}

export function clampQuarter(value: unknown, max: number, fallback: number): number {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : fallback;
  return Math.min(max, Math.max(0, roundToQuarter(safe)));
}

export function formatViScore(value: number): string {
  const rounded = roundToQuarter(value);
  if (Number.isInteger(rounded)) return `${rounded},0`;
  const fixed2 = rounded.toFixed(2);
  if (fixed2.endsWith('0')) {
    return fixed2.slice(0, -1).replace('.', ',');
  }
  return fixed2.replace('.', ',');
}

export function resolveScoringBand10(
  totalScore: number,
  genre: string
): WritingRubricScoringBand {
  const spec = getWritingRubricSpec(genre);
  const s = Math.max(0, Math.min(10, totalScore));
  if (s >= 7.5) return spec.scoringBands[0];
  if (s >= 5.0) return spec.scoringBands[1];
  if (s >= 2.5) return spec.scoringBands[2];
  if (s >= 0.5) return spec.scoringBands[3];
  return spec.scoringBands[4];
}

export function formatRubricPromptBlock(genre: string): string {
  const spec = getWritingRubricSpec(genre);
  const subLines = spec.c_subItems
    .map(
      (item, idx) =>
        `  ${idx + 1}. [${item.id}] ${item.label} (tối đa ${formatViScore(item.maxScore)} điểm): ${item.requirement}`
    )
    .join('\n');

  const bandLines = spec.scoringBands
    .map((b) => `- ${b.rangeLabel} (${b.levelLabel}): ${b.description}`)
    .join('\n');

  return `BIỂU ĐIỂM CHUẨN MÔN NGỮ VĂN PHẦN VIẾT (THANG ĐIỂM 10,0 — BƯỚC ĐIỂM 0,25)
Kiểu bài: ${spec.genreName}
a. Đảm bảo cấu trúc bài văn (tối đa 0,5 điểm): ${spec.a_requirement}
b. Xác định đúng yêu cầu của đề (tối đa 0,5 điểm): ${spec.b_requirement}
c. Nội dung (tối đa 8,0 điểm) — ${spec.c_introNote}
${subLines}
d. Chính tả, ngữ pháp (tối đa 0,5 điểm): ${spec.d_requirement}
e. Sáng tạo (tối đa 0,5 điểm): ${spec.e_requirement}

HƯỚNG DẪN CHẤM 5 MỨC (THANG ĐIỂM 10,0):
${bandLines}`;
}

/**
 * Generates a consistent 10-point WritingRubricAssessment fallback for legacy submissions
 * saved in localStorage prior to the a-e rubric upgrade.
 */
export function ensureWritingRubric(
  result: GradingResult,
  genreOverride?: string
): WritingRubricAssessment {
  if (result.writingRubric) {
    return result.writingRubric;
  }

  const genre = genreOverride || result.generalInfo.genre;
  const spec = getWritingRubricSpec(genre);
  const s = result.scores;

  const aScore = clampQuarter((s.structure / 10) * 0.5, 0.5, 0.5);
  const bScore = clampQuarter(s.content >= 5 ? 0.5 : 0.25, 0.5, 0.5);
  const dScore = clampQuarter((((s.spelling + s.grammar) / 2) / 10) * 0.5, 0.5, 0.5);
  const eScore = clampQuarter((s.emotion / 10) * 0.5, 0.5, 0.25);

  const ratio = Math.min(1, Math.max(0, s.content / 10));
  const subItems: WritingRubricSubItem[] = spec.c_subItems.map((tpl) => {
    const subScore = clampQuarter(tpl.maxScore * ratio, tpl.maxScore, tpl.maxScore * 0.75);
    const pct = tpl.maxScore > 0 ? subScore / tpl.maxScore : 0;
    return {
      id: tpl.id,
      label: tpl.label,
      requirement: tpl.requirement,
      maxScore: tpl.maxScore,
      score: subScore,
      status: pct >= 0.75 ? 'achieved' : pct >= 0.4 ? 'partial' : 'missing',
      detail:
        tpl.id === 'c_opening'
          ? result.layers.structure.openingStatus
          : tpl.id === 'c_conclusion'
            ? result.layers.structure.conclusionStatus
            : result.layers.contentAndTone.argumentDepth,
    };
  });

  const cScore = clampQuarter(
    subItems.reduce((sum, item) => sum + item.score, 0),
    8.0,
    6.0
  );
  const totalScore = clampQuarter(aScore + bScore + cScore + dScore + eScore, 10.0, s.predictedScore);

  return {
    scaleMax: 10,
    genreRubricName: spec.genreName,
    criteria: {
      a_structure: {
        code: 'a',
        title: 'Đảm bảo cấu trúc bài văn (Mở bài, Thân bài, Kết bài)',
        requirement: spec.a_requirement,
        maxScore: 0.5,
        score: aScore,
        comment: `${result.layers.structure.openingStatus} ${result.layers.structure.conclusionStatus}`.trim(),
      },
      b_topicIdentification: {
        code: 'b',
        title: 'Xác định đúng yêu cầu của đề',
        requirement: spec.b_requirement,
        maxScore: 0.5,
        score: bScore,
        comment: result.generalInfo.gdpt2018Alignment,
      },
      c_content: {
        code: 'c',
        title: 'Nội dung',
        requirement: spec.c_introNote,
        maxScore: 8.0,
        score: cScore,
        comment: result.layers.contentAndTone.feedback || result.layers.contentAndTone.argumentDepth,
        subItems,
      },
      d_spellingGrammar: {
        code: 'd',
        title: 'Chính tả, ngữ pháp',
        requirement: spec.d_requirement,
        maxScore: 0.5,
        score: dScore,
        comment: result.layers.technical.summary,
      },
      e_creativity: {
        code: 'e',
        title: 'Sáng tạo',
        requirement: spec.e_requirement,
        maxScore: 0.5,
        score: eScore,
        comment: result.layers.contentAndTone.emotionalNuance,
      },
    },
    totalScore,
    scoringBand: resolveScoringBand10(totalScore, genre),
  };
}
