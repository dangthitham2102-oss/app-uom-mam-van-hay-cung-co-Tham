import type {
  ClassRosterStudent,
  GradedSubmission,
  GradeLevel,
  SampleEssayTemplate,
  StudentGamification,
} from '../types/lavie';

export const APP_TITLE = 'Ươm mầm văn hay cùng cô Thẩm';

export const LAVIE_ASSETS = {
  heroDesk: '/src/assets/images/hero_literary_desk_1798362835264.jpg',
  bookCover: '/src/assets/images/book_vietnam_literature_1798362837482.jpg',
  readingRoom: '/src/assets/images/atelier_reading_room_1798362839600.jpg',
} as const;

export const STANDARD_ESSAY_GENRES: string[] = [
  'Viết bài văn kể lại trải nghiệm/kỷ niệm',
  'Viết bài văn biểu cảm về người thân/ sự việc',
  'Viết bài văn phân tích đặc điểm nhân vật văn học',
  'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
  'Viết bài văn phân tích tác phẩm văn học',
];

export const GENRES_BY_GRADE: Record<GradeLevel, string[]> = {
  6: [...STANDARD_ESSAY_GENRES],
  7: [...STANDARD_ESSAY_GENRES],
  8: [...STANDARD_ESSAY_GENRES],
  9: [...STANDARD_ESSAY_GENRES],
};

export const FOCUS_ENCOURAGEMENTS: string[] = [
  'Đừng vội sửa câu chữ lúc này — hãy để dòng cảm xúc dẫn lối cho từng đoạn văn của em.',
  'Mỗi chi tiết đời thực em quan sát được đều quý giá hơn mọi câu văn sáo rỗng.',
  'Hãy thử đặt mình vào góc nhìn của người đọc: hình ảnh nào sẽ ở lại lâu nhất trong tâm trí họ?',
  'Em đang giữ nhịp viết rất đều đặn. Thêm một dẫn chứng cụ thể sẽ làm lập luận vững chãi hơn.',
  'Văn chương bắt đầu từ sự chân thật. Cứ viết tiếp ý nghĩ vừa nảy ra trong em nhé.',
];

export const SAMPLE_ESSAYS: SampleEssayTemplate[] = [
  {
    id: 'sample-8-gratitude',
    gradeLevel: 8,
    genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    title: 'Suy nghĩ về giá trị của sự lắng nghe trong gia đình thời hiện đại',
    studentName: 'Nguyễn Minh Anh',
    excerptLabel: 'Lớp 8 · Nghị luận xã hội',
    content: `Trong nhịp sống hối hả của thời đại công nghệ số, nhiều gia đình cùng ngồi chung một mâm cơm nhưng mỗi người lại chìm đắm trong màn hình điện thoại riêng. Chính vì vậy, sự lắng nghe chân thành giữa các thế hệ đang trở thành một giá trị nhân văn vô cùng quý báu nhưng lại dễ bị lãng quên.

Lắng nghe không đơn thuần là nghe thấy âm thanh bằng đôi tai, mà là mở rộng tấm lòng để thấu hiểu cảm xúc và suy nghĩ ẩn sau lời nói của người thân. Khi cha mẹ kiên nhẫn lắng nghe câu chuyện trường lớp của con cái, đứa trẻ sẽ cảm thấy mình được tôn trọng và an toàn. Ngược lại, khi con cái biết lắng nghe lời khuyên của ông bà, cha mẹ thay vì vội vàng phản ứng, khoảng cách thế hệ sẽ dần được thu hẹp. Sự lắng nghe giống như chiếc cầu nối lặng lẽ nhưng bền vững giữ gìn hơi ấm cho tổ ấm.

Thực tế cho thấy, nhiều hiểu lầm đáng tiếc trong gia đình không bắt nguồn từ sự thiếu yêu thương, mà từ việc hai bên chưa chịu đặt mình vào vị trí của nhau để lắng nghe. Tuy nhiên, một số bạn trẻ hiện nay lại ngại chia sẻ hoặc dễ cáu gắt khi bị góp ý, khiến bầu không khí gia đình trở nên căng thẳng. Là một học sinh lớp 8, em nhận ra rằng mình có thể bắt đầu thay đổi từ những việc nhỏ nhất: cất điện thoại trong bữa cơm tối, hỏi thăm ngày làm việc của bố mẹ và bình tĩnh diễn đạt mong muốn của bản thân.

Tóm lại, biết lắng nghe chính là biểu hiện sâu sắc nhất của tình yêu thương. Khi mỗi thành viên đều sẵn sàng chậm lại một nhịp để nghe nhau nói, ngôi nhà sẽ thực sự trở thành chốn bình yên nuôi dưỡng tâm hồn chúng ta trưởng thành.`,
  },
  {
    id: 'sample-9-nature',
    gradeLevel: 9,
    genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    title: 'Viết bài văn nghị luận về vấn đề cần giải quyết: Con người trong mối quan hệ hài hòa với tự nhiên trước thách thức biến đổi khí hậu và rác thải nhựa',
    studentName: 'Trần Gia Huy',
    excerptLabel: 'Lớp 9 · NLXH Con người & Tự nhiên',
    content: `Từ thuở sơ khai, thiên nhiên đã là ngôi nhà chung che chở và nuôi dưỡng sự sống của nhân loại. Thế nhưng, trong thế kỉ XXI, trước tốc độ công nghiệp hóa chóng mặt, tình trạng ô nhiễm môi trường, rác thải nhựa và biến đổi khí hậu đang đặt mối quan hệ giữa con người với tự nhiên trước ngưỡng báo động đỏ. Việc bàn luận nghiêm túc để tìm hướng giải quyết hài hòa mối quan hệ này là đòi hỏi cấp thiết của thời đại chúng ta.

Trước hết, cần nhận thức rõ bản chất mối quan hệ giữa con người và tự nhiên là mối quan hệ cộng sinh, nương tựa lẫn nhau chứ không phải chinh phục một chiều. Con người là một bộ phận của hệ sinh thái, mọi nguồn sống từ không khí, nước sạch, lương thực đến năng lượng đều bắt nguồn từ thiên nhiên. Thực tế chứng minh rằng khi con người ứng xử nhân văn và biết bảo vệ tự nhiên, chúng ta sẽ gặt hái những lợi ích bền vững to lớn. Tại nhiều địa phương ven biển miền Trung Việt Nam, phong trào trồng lại rừng ngập mặn không chỉ tạo bức tường xanh chắn sóng bão mà còn hồi sinh nguồn thủy sản, mang lại sinh kế ổn định cho hàng nghìn hộ dân.

Ngược lại, khi con người khai thác cạn kiệt tài nguyên và xả thải bừa bãi, hậu quả mà chính chúng ta phải gánh chịu vô cùng nặng nề. Những trận bão lũ lịch sử, hạn hán kéo dài, xâm nhập mặn ở Đồng bằng sông Cửu Long hay tình trạng bụi mịn bao phủ các đô thị lớn đều là lời cảnh báo khắc nghiệt của tự nhiên. Theo thống kê của các tổ chức môi trường, mỗi năm hàng triệu tấn rác thải nhựa đổ ra đại dương, đe dọa trực tiếp chuỗi thức ăn và sức khỏe của chính loài người.

Có ý kiến cho rằng để phát triển kinh tế nhanh chóng, chúng ta buộc phải đánh đổi một phần môi trường rồi mới quay lại khắc phục sau. Quan điểm ấy thực chất rất thiển cận và nguy hiểm. Bởi lẽ một cánh rừng nguyên sinh bị tàn phá cần hàng trăm năm mới phục hồi, còn sức khỏe con người và những loài sinh vật tuyệt chủng thì không tiền bạc nào mua lại được. Kinh tế chỉ thực sự phát triển khi đi đôi với bảo vệ hệ sinh thái.

Để giải quyết vấn đề này một cách khả thi, cần sự chung tay đồng bộ từ cộng đồng tới mỗi cá nhân. Nhà nước cần thực thi nghiêm pháp luật bảo vệ môi trường, khuyến khích năng lượng tái tạo và kinh tế tuần hoàn. Nhà trường và gia đình cần giáo dục ý thức sống xanh thông qua các hoạt động thực tế. Với bản thân em, là một học sinh lớp 9, em bắt đầu từ những hành động nhỏ nhưng bền bỉ: mang bình nước cá nhân thay vì dùng chai nhựa một lần, phân loại rác tại nguồn, tiết kiệm điện nước và tích cực tham gia các chiến dịch trồng cây xanh ở trường lớp.

Tóm lại, nhận thức đúng đắn và giải quyết hiệu quả mối quan hệ giữa con người với tự nhiên chính là chìa khóa bảo vệ tương lai của hành tinh. Chỉ khi biết sống hài hòa, trân trọng từng mầm xanh và dòng nước, con người mới thực sự làm chủ vận mệnh và xây dựng một cuộc sống văn minh, bền vững.`,
  },
  {
    id: 'sample-9-kieu',
    gradeLevel: 9,
    genre: 'Viết bài văn phân tích tác phẩm văn học',
    title: 'Cảm nhận vẻ đẹp tâm trạng của Thúy Kiều qua tám câu cuối đoạn trích Kiều ở lầu Ngưng Bích',
    studentName: 'Trần Gia Huy',
    excerptLabel: 'Lớp 9 · Nghị luận văn học',
    content: `Trong "Truyện Kiều" của đại thi hào Nguyễn Du, đoạn trích "Kiều ở lầu Ngưng Bích" là bức tranh tâm trạng đầy ám ảnh về thân phận cô đơn của người phụ nữ tài hoa bạc mệnh. Đặc biệt, tám câu thơ cuối được xem là đỉnh cao của bút pháp tả cảnh ngụ tình trong văn học trung đại Việt Nam.

Mở đầu đoạn thơ, điệp ngữ "Buồn trông" được lặp lại bốn lần ở đầu mỗi cặp lục bát như tiếng thở dài não ruột, tạo nên âm hưởng trầm buồn kéo dài vô tận. Mỗi cặp câu mở ra một khung cảnh thiên nhiên gắn liền với một tầng nỗi niềm khác nhau của nàng Kiều. Nhìn ra cửa bể chiều hôm với cánh buồm thấp thoáng xa xăm, nàng nhớ quê hương da diết và hoang mang trước tương lai mịt mù. Nhìn cánh hoa trôi man mác trên ngọn nước mới sa, Kiều xót xa liên tưởng tới thân phận bèo bọt, mỏng manh của chính mình giữa dòng đời xô đẩy.

Càng về cuối, nỗi buồn càng dâng cao thành sự lo âu kinh hãi. Sắc cỏ "nội cỏ rầu rầu" kéo dài từ chân mây đến mặt đất gợi cảm giác tàn úa, bế tắc không lối thoát. Đỉnh điểm là âm thanh "ầm ầm tiếng sóng kêu quanh ghế ngồi". Những từ láy giàu sức gợi hình, gợi thanh như "thấp thoáng", "man mác", "rầu rầu", "xanh xanh", "ầm ầm" đã diễn tả tinh tế chuyển biến tâm lý từ buồn bã, xót thương sang hoảng sợ trước giông bão số phận đang ập đến.

Qua tám câu thơ cuối, Nguyễn Du không chỉ thể hiện tài năng bậc thầy trong việc sử dụng ngôn ngữ dân tộc mà còn bộc lộ tấm lòng nhân đạo sâu sắc, xót thương cho nỗi đau và khát vọng sống của con người.`,
  },
  {
    id: 'sample-6-memory',
    gradeLevel: 6,
    genre: 'Viết bài văn kể lại trải nghiệm/kỷ niệm',
    title: 'Kể lại một trải nghiệm khiến em trưởng thành hơn',
    studentName: 'Lê Thảo Vy',
    excerptLabel: 'Lớp 6 · Tự sự trải nghiệm',
    content: `Mùa hè năm lớp 5, em đã có một trải nghiệm không bao giờ quên khi lỡ làm vỡ chậu hoa lan quý mà ông ngoại chăm sóc suốt nhiều năm. Lúc đó em rất sợ hãi và suýt chút nữa đã đổ lỗi cho chú mèo mướp nhà em.

Chiều hôm ấy, trời nắng nhẹ, em chạy chơi ngoài sân và vô tình đá quả bóng trúng vào giàn hoa của ông. Tiếng chậu sành vỡ tan làm em giật bắn mình. Cành hoa lan trắng gãy gập nằm lăn lóc trên nền gạch. Tim em đập thình thịch, tay chân run rẩy. Trong đầu em thoáng qua ý nghĩ chạy vào phòng đóng cửa lại để ông tưởng là con mèo làm đổ. Nhưng nhìn những cánh hoa trắng đang dập nát, em lại nhớ tới những buổi sáng ông tỉ mỉ tưới từng giọt nước và lau từng chiếc lá.

Cuối cùng, em lấy hết can đảm đi vào nhà và thú thật với ông mọi chuyện. Em cúi gằm mặt chờ đợi một trận mắng. Thế nhưng, ông không hề la rầy mà chỉ nhẹ nhàng xoa đầu em và bảo rằng chậu hoa vỡ còn trồng lại được, còn sự trung thực nếu đánh mất thì rất khó tìm lại. Hai ông cháu cùng nhau nhặt mảnh vỡ và trồng lại nhánh lan còn tươi vào chiếc chậu mới.

Trải nghiệm nhỏ bé ấy đã dạy cho em bài học quý giá về lòng dũng cảm dám nhận lỗi. Đến tận bây giờ, mỗi khi nhìn giàn hoa lan nở trắng trước hiên nhà, em vẫn thầm cảm ơn sự bao dung của ông ngoại.`,
  },
];

export const INITIAL_GAMIFICATION: StudentGamification = {
  studentName: 'Nguyễn Minh Anh',
  className: '8A2',
  gradeLevel: 8,
  xp: 1240,
  level: 4,
  streakDays: 5,
  focusMinutesTotal: 145,
  badges: [
    {
      id: 'badge-critic',
      name: 'Nhà phê bình nhí',
      description: 'Hoàn thành phân tích và tự sửa bài qua quy trình 4 tầng cùng cô Thẩm.',
      earned: true,
      earnedDate: '20/12/2026',
    },
    {
      id: 'badge-integrity',
      name: 'Cây bút chính trực',
      description: 'Đạt độ nguyên bản trên 90% và trích dẫn tư liệu đúng quy định.',
      earned: true,
      earnedDate: '23/12/2026',
    },
    {
      id: 'badge-streak',
      name: 'Bền bỉ 5 ngày',
      description: 'Duy trì chuỗi ngày luyện viết và đọc văn học 5 ngày liên tiếp.',
      earned: true,
      earnedDate: '27/12/2026',
    },
    {
      id: 'badge-rhetoric',
      name: 'Bậc thầy tu từ',
      description: 'Vận dụng tinh tế từ 3 biện pháp tu từ trở lên trong một bài văn tự luận.',
      earned: false,
    },
    {
      id: 'badge-mindmap',
      name: 'Kiến trúc sư ý tưởng',
      description: 'Hoàn thành 3 phiên Brainstorming và lập sơ đồ tư duy trước khi viết.',
      earned: false,
    },
  ],
};

export const INITIAL_SUBMISSIONS: GradedSubmission[] = [
  {
    id: 'sub-001',
    studentName: 'Nguyễn Minh Anh',
    className: '8A2',
    gradeLevel: 8,
    genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    title: 'Suy nghĩ về giá trị của sự lắng nghe trong gia đình thời hiện đại',
    essayText: SAMPLE_ESSAYS[0].content,
    wordCount: 342,
    submittedAt: '2026-12-26 19:40',
    reviewedByTeacher: true,
    teacherNote: 'Bài viết có góc nhìn chân thành, bố cục chặt chẽ. Cần bổ sung thêm một dẫn chứng cụ thể từ đời sống hoặc tác phẩm văn học.',
    result: {
      generalInfo: {
        topic: 'Giá trị của sự lắng nghe trong gia đình thời hiện đại',
        genre: 'Nghị luận xã hội',
        gradeLevel: 'Lớp 8',
        gdpt2018Alignment: 'Đáp ứng tốt yêu cầu cần đạt viết bài văn nghị luận về một vấn đề đời sống lớp 8 (GDPT 2018): nêu rõ vấn đề, có lý lẽ thuyết phục và liên hệ bản thân.',
      },
      scores: {
        spelling: 9.5,
        grammar: 9.0,
        structure: 8.8,
        content: 8.2,
        emotion: 8.7,
        predictedScore: 8.5,
      },
      layers: {
        technical: {
          summary: 'Diễn đạt trong sáng, đúng chính tả, ngắt câu hợp lý và sử dụng từ Hán-Việt chuẩn xác.',
          issues: [
            {
              excerpt: 'giá trị nhân văn vô cùng quý báu nhưng lại dễ bị lãng quên',
              issue: 'Cụm từ "vô cùng quý báu" hơi quen thuộc, có thể làm sắc nét hơn bằng từ ngữ giàu hình ảnh.',
              suggestion: 'Thử diễn đạt ngắn gọn và gợi hình hơn về sợi dây gắn kết tinh thần.',
              hanVietNote: 'Nhân văn (人文): những giá trị tinh thần tốt đẹp thuộc về con người, đề cao phẩm giá và tình thương.',
            },
          ],
        },
        structure: {
          openingStatus: 'Mở bài trực tiếp từ bối cảnh thực tế (mâm cơm – điện thoại), tạo được sự gần gũi.',
          bodyStatus: 'Triển khai rõ hai chiều giải thích – bàn luận – phản đề và bài học nhận thức.',
          conclusionStatus: 'Kết bài cô đọng, khép lại bằng hình ảnh ấm áp về ngôi nhà bình yên.',
          coherenceFeedback: 'Các đoạn liên kết mạch lạc nhờ hệ thống từ nối tự nhiên ("Chính vì vậy", "Ngược lại", "Tuy nhiên").',
        },
        contentAndTone: {
          argumentDepth: 'Lý lẽ thuyết phục ở mức khá giỏi, song phần bằng chứng còn khái quát, thiếu ví dụ thực tế cụ thể.',
          emotionalNuance: 'Giọng văn ấm áp, chừng mực, giàu thiện cảm và có chiều sâu suy tư của học sinh lớp 8.',
          literaryDevicesDetected: ['So sánh ("như chiếc cầu nối lặng lẽ")', 'Tương phản (mâm cơm chung – màn hình riêng)'],
          feedback: 'Bài viết nổi bật ở sự chân thật và liên hệ bản thân thiết thực. Nếu bổ sung một dẫn chứng văn học hoặc xã hội tiêu biểu, sức thuyết phục sẽ nâng lên mức xuất sắc.',
        },
        socraticSuggestions: [
          {
            paragraphTag: 'Đoạn 3 (Bàn luận & Bằng chứng)',
            question: 'Em có thể kể ngắn gọn một tình huống thực tế hoặc một nhân vật trong tác phẩm đã đọc để minh họa cho sức mạnh của sự thấu hiểu trong gia đình không?',
            purpose: 'Giúp chuyển lập luận từ khái quát sang có bằng chứng cụ thể theo chuẩn Rubric GDPT 2018.',
          },
          {
            paragraphTag: 'Đoạn 2 (Giải thích)',
            question: 'Ngoài việc lắng nghe lời nói, lắng nghe sự im lặng hay ánh mắt của người thân có ý nghĩa gì đặc biệt?',
            purpose: 'Mở rộng chiều sâu tư duy và sắc thái biểu cảm cho bài nghị luận.',
          },
        ],
      },
      highlights: {
        strengths: [
          'Mở bài sắc nét bằng hình ảnh tương phản gần gũi với đời sống đương đại.',
          'Liên hệ hành động cá nhân cụ thể, không giáo điều.',
          'Sử dụng biện pháp so sánh tinh tế giúp đoạn văn nghị luận không bị khô cứng.',
        ],
        improvements: [
          {
            paragraphTag: 'Đoạn 3',
            issue: 'Thiếu dẫn chứng thực tế hoặc dẫn chứng văn học cụ thể để chứng minh luận điểm.',
            guidance: 'Bổ sung 2-3 câu dẫn chứng về một câu chuyện đời thực hoặc tác phẩm gia đình, sau đó rút ra ý nghĩa.',
          },
        ],
      },
      plagiarismCheck: {
        originalityScore: 96,
        riskLevel: 'low',
        assessment: 'Văn phong tự nhiên, có dấu ấn suy tư cá nhân rõ rệt, không phát hiện dấu hiệu sao chép văn mẫu.',
        citationGuidance: 'Khi bổ sung dẫn chứng từ sách báo ở đoạn 3, nhớ ghi rõ tên tác giả hoặc tên tác phẩm trong ngoặc kép.',
      },
      conclusionAdvice: 'Bài viết đã đạt nền tảng 8.5 điểm rất vững chắc. Chỉ cần bồi thêm một dẫn chứng sắc đắt ở thân bài, em hoàn toàn có thể chạm mốc 9.0–9.25.',
      xpEarned: 140,
      suggestedBadge: 'Cây bút chính trực',
      markdownReport: `### 1. Phân tích bài viết
* **Thông tin chung:** Giá trị của sự lắng nghe trong gia đình · Nghị luận xã hội · Lớp 8 (GDPT 2018).
* **Bảng đánh giá nhanh (Checklist):** Chính tả [9.5/10], Ngữ pháp [9.0/10], Cảm xúc [8.7/10].
* **Chi tiết nhận xét:**
  * *Ưu điểm:* Hình ảnh mở bài tương phản sắc sảo, giọng văn chân thành, liên hệ bản thân thiết thực.
  * *Hạn chế & Gợi ý sửa đổi:* [Đoạn 3] Cần bổ sung dẫn chứng cụ thể thay vì nhận xét khái quát.
* **Kết luận:** Dự đoán **8.5/10**. Hãy bổ sung một dẫn chứng đời sống tiêu biểu để nâng điểm lập luận lên mức xuất sắc.`,
    },
  },
  {
    id: 'sub-002',
    studentName: 'Trần Gia Huy',
    className: '9A1',
    gradeLevel: 9,
    genre: 'Viết bài văn phân tích tác phẩm văn học',
    title: 'Cảm nhận vẻ đẹp tâm trạng của Thúy Kiều qua tám câu cuối đoạn trích Kiều ở lầu Ngưng Bích',
    essayText: SAMPLE_ESSAYS[1].content,
    wordCount: 318,
    submittedAt: '2026-12-25 21:15',
    reviewedByTeacher: true,
    teacherNote: 'Phân tích tốt hệ thống từ láy và điệp ngữ. Cần trích dẫn chính xác từng câu thơ để bình sâu hơn về nhịp điệu.',
    result: {
      generalInfo: {
        topic: 'Tám câu cuối đoạn trích Kiều ở lầu Ngưng Bích',
        genre: 'Nghị luận văn học',
        gradeLevel: 'Lớp 9',
        gdpt2018Alignment: 'Đạt chuẩn phân tích giá trị nội dung và nghệ thuật truyện thơ Nôm lớp 9 (GDPT 2018).',
      },
      scores: {
        spelling: 9.2,
        grammar: 8.8,
        structure: 8.5,
        content: 8.6,
        emotion: 8.4,
        predictedScore: 8.6,
      },
      layers: {
        technical: {
          summary: 'Sử dụng thuật ngữ văn học chính xác ("tả cảnh ngụ tình", "điệp ngữ", "từ láy gợi hình, gợi thanh").',
          issues: [
            {
              excerpt: 'Sắc cỏ "nội cỏ rầu rầu" kéo dài từ chân mây đến mặt đất',
              issue: 'Chưa trích dẫn trọn vẹn cặp lục bát để làm rõ sắc độ màu "xanh xanh" đối lập với "rầu rầu".',
              suggestion: 'Trích dẫn chính xác nguyên văn câu thơ trong ngoặc kép rồi phân tích từng tín hiệu nghệ thuật.',
              hanVietNote: 'Bạc mệnh (薄命): số phận mỏng manh, nhiều trắc trở và bất hạnh.',
            },
          ],
        },
        structure: {
          openingStatus: 'Giới thiệu chính xác tác giả Nguyễn Du, vị trí đoạn trích và luận đề nghệ thuật tả cảnh ngụ tình.',
          bodyStatus: 'Phân tích tuần tự 4 cặp lục bát theo mạch tăng tiến của tâm trạng.',
          conclusionStatus: 'Khái quát được tài năng ngôn ngữ và tư tưởng nhân đạo của đại thi hào.',
          coherenceFeedback: 'Bố cục rõ ràng theo trình tự văn bản, mạch cảm xúc tăng tiến hợp lý.',
        },
        contentAndTone: {
          argumentDepth: 'Nắm chắc nghệ thuật điệp ngữ và hệ thống từ láy, phân tích trúng tâm trạng tăng tiến.',
          emotionalNuance: 'Giọng văn trang trọng, có cảm thụ văn học tốt.',
          literaryDevicesDetected: ['Điệp ngữ ("Buồn trông")', 'Tả cảnh ngụ tình', 'Hệ thống từ láy tượng thanh, tượng hình'],
          feedback: 'Cần dành thêm dung lượng bình giảng sâu cặp câu thứ 2 (cánh hoa trôi) và âm thanh tiếng sóng ở câu kết.',
        },
        socraticSuggestions: [
          {
            paragraphTag: 'Đoạn 3 (Cặp câu cuối)',
            question: 'Theo em, "tiếng sóng kêu quanh ghế ngồi" chỉ là âm thanh thực ngoài cửa bể hay còn mang ý nghĩa ẩn dụ cho điều gì trong tâm thức Kiều?',
            purpose: 'Khơi gợi chiều sâu phân tích tầng nghĩa ẩn dụ.',
          },
        ],
      },
      highlights: {
        strengths: [
          'Sử dụng thành thạo thuật ngữ văn học trung đại.',
          'Nắm bắt rõ nhịp tăng tiến tâm trạng từ nỗi nhớ sang dự cảm kinh hãi.',
        ],
        improvements: [
          {
            paragraphTag: 'Đoạn 2 & 3',
            issue: 'Trích dẫn thơ còn ít, một số chỗ kể lại ý thơ thay vì bình sâu ngôn từ.',
            guidance: 'Trích chính xác từng cặp câu lục bát và chỉ rõ tác dụng của thanh điệu, nhịp thơ 2/2/2 hoặc 4/4.',
          },
        ],
      },
      plagiarismCheck: {
        originalityScore: 84,
        riskLevel: 'low',
        assessment: 'Lập luận mang tính chuẩn mực của bài phân tích quen thuộc, diễn đạt tự viết ở mức khá an toàn.',
        citationGuidance: 'Luôn đặt câu thơ trích dẫn từ "Truyện Kiều" trong dấu ngoặc kép và đảm bảo đúng nguyên văn từng chữ.',
      },
      conclusionAdvice: 'Bài đạt 8.6 điểm. Trích thơ chuẩn xác và bình sâu hơn vào nhịp điệu lục bát sẽ giúp bài viết chạm ngưỡng 9.0+.',
      xpEarned: 150,
      suggestedBadge: 'Nhà phê bình nhí',
      markdownReport: `### 1. Phân tích bài viết
* **Thông tin chung:** Tám câu cuối Kiều ở lầu Ngưng Bích · Nghị luận văn học · Lớp 9.
* **Bảng đánh giá nhanh (Checklist):** Chính tả [9.2/10], Ngữ pháp [8.8/10], Cảm xúc [8.4/10].
* **Kết luận:** Dự đoán **8.6/10**. Nên trích dẫn trọn vẹn các cặp lục bát để bình sâu về thanh điệu và ẩn dụ.`,
    },
  },
  {
    id: 'sub-003',
    studentName: 'Phạm Hoàng Nam',
    className: '8A2',
    gradeLevel: 8,
    genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    title: 'Vai trò của tinh thần tự học đối với học sinh THCS',
    essayText:
      'Trong thời đại ngày nay tri thức nhân loại tăng lên rất nhanh nên tinh thần tự học là điều không thể thiếu đối với mỗi học sinh. Tự học là tự mình tìm tòi nghiên cứu kiến thức mà không cần thầy cô nhắc nhở quá nhiều. Khi biết tự học chúng ta sẽ nhớ bài lâu hơn và chủ động hơn trong cuộc sống. Tuy nhiên vẫn còn nhiều bạn lười biếng chỉ chơi game và chép bài mẫu trên mạng. Em thấy chúng ta cần lập thời gian biểu hợp lý để rèn luyện tính tự giác mỗi ngày.',
    wordCount: 102,
    submittedAt: '2026-12-24 16:05',
    reviewedByTeacher: false,
    result: {
      generalInfo: {
        topic: 'Tinh thần tự học của học sinh THCS',
        genre: 'Nghị luận xã hội',
        gradeLevel: 'Lớp 8',
        gdpt2018Alignment: 'Mới dừng ở mức phác thảo đoạn văn ngắn, chưa đạt dung lượng và độ sâu của bài văn nghị luận lớp 8.',
      },
      scores: {
        spelling: 8.5,
        grammar: 7.4,
        structure: 6.5,
        content: 6.4,
        emotion: 6.2,
        predictedScore: 6.8,
      },
      layers: {
        technical: {
          summary: 'Còn thiếu dấu phẩy ngăn cách trạng ngữ, một vài câu viết theo văn nói.',
          issues: [
            {
              excerpt: 'Trong thời đại ngày nay tri thức nhân loại tăng lên rất nhanh nên...',
              issue: 'Thiếu dấu phẩy sau thành phần trạng ngữ chỉ thời gian.',
              suggestion: 'Thêm dấu phẩy sau "Trong thời đại ngày nay," để câu văn sáng rõ nhịp điệu.',
            },
          ],
        },
        structure: {
          openingStatus: 'Nêu được vấn đề nhưng chưa tách đoạn Mở – Thân – Kết rõ ràng.',
          bodyStatus: 'Ý còn sơ lược, chưa phân tách rõ các luận điểm.',
          conclusionStatus: 'Kết bài gộp chung vào câu cuối, thiếu sức lắng đọng.',
          coherenceFeedback: 'Cần tách tối thiểu 4 đoạn văn rõ ràng theo cấu trúc bài văn nghị luận hoàn chỉnh.',
        },
        contentAndTone: {
          argumentDepth: 'Chưa có dẫn chứng tấm gương tự học (như Chủ tịch Hồ Chí Minh, Mạc Đĩnh Chi, Nguyễn Hiền...).',
          emotionalNuance: 'Giọng văn còn đơn giản, thiếu hình ảnh so sánh hoặc câu hỏi tu từ tạo điểm nhấn.',
          literaryDevicesDetected: ['Chưa vận dụng rõ biện pháp tu từ'],
          feedback: 'Ý tưởng đúng hướng nhưng cần triển khai sâu hơn bằng dẫn chứng và phân tích hệ quả của việc thiếu tự học.',
        },
        socraticSuggestions: [
          {
            paragraphTag: 'Thân bài',
            question: 'Em biết tấm gương tự học nào trong lịch sử Việt Nam hoặc ngay quanh em để minh chứng cho sức mạnh của tự học?',
            purpose: 'Xây dựng bằng chứng thuyết phục.',
          },
        ],
      },
      highlights: {
        strengths: ['Xác định đúng trọng tâm đề bài và có ý thức phản đề về thói quen chép bài mẫu.'],
        improvements: [
          {
            paragraphTag: 'Toàn bài',
            issue: 'Chưa tách đoạn bố cục 3 phần và còn thiếu dẫn chứng thực tế.',
            guidance: 'Hãy dùng tính năng Sơ đồ tư duy để mở rộng thành 3 luận điểm chính trước khi viết lại.',
          },
        ],
      },
      plagiarismCheck: {
        originalityScore: 91,
        riskLevel: 'low',
        assessment: 'Bài do học sinh tự viết theo ngôn ngữ tự nhiên.',
        citationGuidance: 'Nếu đưa tấm gương tự học vào bài, cần nêu chính xác tên nhân vật và sự kiện tiêu biểu.',
      },
      conclusionAdvice: 'Em cần rèn thêm kỹ năng tách đoạn và phát triển luận điểm cho bài Nghị luận xã hội. Bắt đầu từ việc lập sơ đồ tư duy 3 nhánh chính nhé!',
      xpEarned: 80,
      suggestedBadge: 'Cây bút chăm chỉ',
      markdownReport: `### 1. Phân tích bài viết
* **Thông tin chung:** Tinh thần tự học · Nghị luận xã hội · Lớp 8.
* **Bảng đánh giá nhanh (Checklist):** Chính tả [8.5/10], Ngữ pháp [7.4/10], Cảm xúc [6.2/10].
* **Kết luận:** Dự đoán **6.8/10**. Cần tách bố cục rõ ràng và bổ sung dẫn chứng tiêu biểu.`,
    },
  },
];

export const INITIAL_CLASS_ROSTER: ClassRosterStudent[] = [
  {
    id: 'sample-hs-001',
    studentCode: 'HS001',
    fullName: 'Nguyễn Minh Anh',
    className: '8A2',
    gradeLevel: 8,
    parentName: 'Chị Trần Thu Hà',
    parentPhone: '0912 345 678',
    email: 'minhanh.8a2@school.edu.vn',
    averageScore: 8.5,
    notes: 'Cảm thụ văn học tốt, cần bổ sung dẫn chứng thực tế.',
    status: 'Đang theo học',
    source: 'sample',
  },
  {
    id: 'sample-hs-002',
    studentCode: 'HS002',
    fullName: 'Phạm Hoàng Nam',
    className: '8A2',
    gradeLevel: 8,
    parentName: 'Anh Phạm Văn Hùng',
    parentPhone: '0987 654 321',
    email: 'hoangnam.8a2@school.edu.vn',
    averageScore: 6.8,
    notes: 'Cần rèn kỹ năng tách đoạn và lập sơ đồ tư duy trước khi viết.',
    status: 'Cần bồi dưỡng',
    source: 'sample',
  },
  {
    id: 'sample-hs-003',
    studentCode: 'HS003',
    fullName: 'Đỗ Minh Khôi',
    className: '8A2',
    gradeLevel: 8,
    parentName: 'Chị Lê Thị Lan',
    parentPhone: '0903 456 789',
    email: 'minhkhoi.8a2@school.edu.vn',
    averageScore: 7.9,
    notes: 'Tích cực phát biểu, diễn đạt mạch lạc.',
    status: 'Đang theo học',
    source: 'sample',
  },
  {
    id: 'sample-hs-004',
    studentCode: 'HS004',
    fullName: 'Trần Gia Huy',
    className: '9A1',
    gradeLevel: 9,
    parentName: 'Anh Trần Quốc Bảo',
    parentPhone: '0934 567 890',
    email: 'giahuy.9a1@school.edu.vn',
    averageScore: 8.6,
    notes: 'Phân tích nghệ thuật tốt, trọng tâm ôn thi vào 10.',
    status: 'Đội tuyển HSG',
    source: 'sample',
  },
  {
    id: 'sample-hs-005',
    studentCode: 'HS005',
    fullName: 'Vũ Ngọc Hân',
    className: '7A3',
    gradeLevel: 7,
    parentName: 'Chị Nguyễn Mai Phương',
    parentPhone: '0945 678 901',
    email: 'ngochan.7a3@school.edu.vn',
    averageScore: 8.2,
    notes: 'Giàu cảm xúc trong văn biểu cảm và kể chuyện.',
    status: 'Đang theo học',
    source: 'sample',
  },
  {
    id: 'sample-hs-006',
    studentCode: 'HS006',
    fullName: 'Lê Thảo Vy',
    className: '6A1',
    gradeLevel: 6,
    parentName: 'Anh Lê Minh Tuấn',
    parentPhone: '0967 890 123',
    email: 'thaovy.6a1@school.edu.vn',
    averageScore: 8.4,
    notes: 'Kể chuyện tự sự tự nhiên, sáng tạo.',
    status: 'Đang theo học',
    source: 'sample',
  },
];

export const CURATED_BOOKS = [
  {
    title: 'Tuổi thơ dữ dội',
    author: 'Phùng Quán',
    gradeRange: 'Lớp 7 – 9',
    skillFocus: 'Vốn từ biểu cảm & lòng trắc ẩn',
    summary:
      'Những trang viết giàu cảm xúc về đội thiếu niên trinh sát thành Huế, giúp học sinh cảm nhận sâu sắc vẻ đẹp ngôn ngữ giàu hình ảnh và tinh thần dũng cảm.',
  },
  {
    title: 'Vừa nhắm mắt vừa mở cửa sổ',
    author: 'Nguyễn Ngọc Thuần',
    gradeRange: 'Lớp 6 – 8',
    skillFocus: 'Quan sát tinh tế & biện pháp tu từ',
    summary:
      'Tác phẩm trong trẻo đánh thức mọi giác quan, rèn luyện cách miêu tả thiên nhiên và biểu đạt tình cảm gia đình tự nhiên, không sáo mòn.',
  },
  {
    title: 'Đất rừng phương Nam',
    author: 'Đoàn Giỏi',
    gradeRange: 'Lớp 7 – 9',
    skillFocus: 'Tự sự giàu chất liệu văn hóa',
    summary:
      'Kho ngữ liệu phong phú về thiên nhiên Nam Bộ, nghệ thuật xây dựng nhân vật và lối kể chuyện hấp dẫn bám sát chương trình GDPT 2018.',
  },
];
