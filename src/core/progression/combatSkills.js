const grow = (base, step, rank) =>
  Math.round((base + step * (rank - 1)) * 100) / 100;

export const RANK_LEVEL_TABLES = Object.freeze({
  1: Object.freeze([1, 10, 18, 26, 35, 45, 56, 68, 82, 95]),
  10: Object.freeze([10, 18, 26, 34, 43, 53, 64, 75, 87, 96]),
  15: Object.freeze([15, 23, 31, 39, 48, 57, 67, 77, 88, 97]),
  20: Object.freeze([20, 28, 36, 44, 52, 61, 70, 80, 90, 98]),
  30: Object.freeze([30, 37, 44, 51, 59, 67, 75, 83, 91, 98]),
  35: Object.freeze([35, 42, 49, 56, 63, 70, 78, 85, 92, 99]),
  40: Object.freeze([40, 46, 52, 58, 65, 72, 79, 86, 93, 99]),
  50: Object.freeze([50, 55, 60, 66, 72, 78, 84, 90, 95, 99]),
  60: Object.freeze([60, 64, 68, 72, 76, 81, 86, 91, 95, 99]),
});

const CLASS_PROFILES = Object.freeze({
  boy: {
    prefix: "boy",
    archetype: "vanguard",
    skills: {
      passive: {
        name: "Ý Chí Quốc Học",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng công vật lý và giáp trụ vững, luôn có hiệu lực khi ra trận.",
      },
      active1: {
        name: "Liên Quyền Tiên Phong",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Tung đòn về phía trước, gây sát thương theo ATK và sức mạnh kỹ năng; mục tiêu phải trong tầm và không bị tường che.",
      },
      active2: {
        name: "Thế Thủ Hộ Thân",
        roleLabel: "Phản kích · E",
        description:
          "Phản kích các mục tiêu xung quanh và củng cố phòng thủ trong thời gian ngắn.",
      },
      rage: {
        name: "Hào Khí Quốc Học",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ để tung tuyệt kỹ diện rộng và tăng sức chiến đấu tạm thời.",
      },
      skill10: {
        name: "Xung Phong Cổng Đỏ",
        roleLabel: "Đột kích · Lv.10",
        fxType: "sprint-dash",
        description:
          "Lướt nhanh về phía trước áp sát mục tiêu rồi tung cú đấm phá đội hình trong tầm gần.",
      },
      skill15: {
        name: "Xung Thương Phá Trận",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "crimson-thrust",
        description:
          "Tụ lực đâm thẳng về phía trước theo đường hẹp, xuyên giáp nhẹ và dồn sát thương chính xác.",
      },
      skill20: {
        name: "Khăn Đỏ Hộ Mệnh",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "scarf-guard",
        description:
          "Dựng khiên chặn đòn, giảm nửa thời gian khống chế và hồi nhẹ HP để trụ giao tranh.",
      },
      skill30: {
        name: "Chấn Động Sân Trường",
        roleLabel: "Khống chế · Lv.30",
        fxType: "earth-stomp",
        description:
          "Dậm mạnh mặt đất đẩy lùi và làm chậm kẻ địch xung quanh trong phạm vi rộng.",
      },
      skill35: {
        name: "Phi Long Bổ Kích",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "sky-cleave",
        description:
          "Nhảy bật lên không trung rồi bổ chém thẳng xuống đầu mục tiêu, gây chấn động và làm chậm nhẹ.",
      },
      skill40: {
        name: "Quyền Xuyên Thiết Giáp",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "horn-charge",
        description:
          "Tụ lực tung cú đánh chính xác tầm trung, xuyên giáp mục tiêu phòng thủ cao.",
      },
      skill50: {
        name: "Hiệu Triệu Đồng Đội",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "royal-crest",
        description:
          "Cổ vũ bản thân và đồng đội lân cận, tăng công, tăng giáp và hồi một phần sinh lực.",
      },
      rage2: {
        name: "Bất Khuất Trường Thi",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "royal-crest",
        description:
          "Tiêu hao 100% Nộ tạo xung kích 360°, dựng khiên 1 đòn và tăng mạnh giáp lẫn công.",
      },
    },
  },
  girl: {
    prefix: "girl",
    archetype: "tactician",
    skills: {
      passive: {
        name: "Tâm Pháp Hoa Mai",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng sức mạnh kỹ năng và sát thương chí mạng, luôn có hiệu lực khi ra trận.",
      },
      active1: {
        name: "Vũ Điệu Cánh Mai",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Tung làn cánh mai về phía trước, gây sát thương kỹ năng tầm trung xuyên đội hình.",
      },
      active2: {
        name: "Vòng Hoa Hộ Thể",
        roleLabel: "Phản kích · E",
        description:
          "Xoay vòng cánh hoa phản kích kẻ địch áp sát và gia cố giáp tạm thời.",
      },
      rage: {
        name: "Bão Hoa Cố Đô",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ triệu hồi cơn bão hoa mai diện rộng và cường hóa sức chiến đấu.",
      },
      skill10: {
        name: "Dải Lụa Lướt Gió",
        roleLabel: "Đột kích · Lv.10",
        fxType: "ribbon-evade",
        description:
          "Lướt nhẹ về trước né góc đánh rồi quét dải lụa gây sát thương kỹ năng theo hình quạt.",
      },
      skill15: {
        name: "Trâm Ngọc Xuyên Tâm",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "jade-thrust",
        description:
          "Phóng mũi trâm ngọc đâm xuyên tuyến thẳng tầm xa, tăng tỉ lệ chí mạng kỹ năng.",
      },
      skill20: {
        name: "Tán Hoa Tịnh Tâm",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "petal-ring",
        description:
          "Tạo vòng hoa chặn 1 đòn đánh, giải bớt khống chế và hồi phục sinh lực bản thân.",
      },
      skill30: {
        name: "Mưa Cánh Mai Vây Hãm",
        roleLabel: "Khống chế · Lv.30",
        fxType: "mai-blossom-storm",
        description:
          "Rải cánh hoa xoáy quanh 360°, gây sát thương kỹ năng và làm chậm kẻ địch trúng chiêu.",
      },
      skill35: {
        name: "Vũ Yến Trảm Hoa",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "petal-leap",
        description:
          "Nhảy xoay trên không rồi chém xuống dải cánh mai rực rỡ gây sát thương diện hẹp.",
      },
      skill40: {
        name: "Nhị Hoa Điểm Huyệt",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "calligraphy-ink",
        description:
          "Tụ khí bắn tia hoa mai xuyên giáp tầm xa, tỉ lệ chí mạng kỹ năng rất cao.",
      },
      skill50: {
        name: "Hương Sắc Sông Hương",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "lotus-bloom",
        description:
          "Tỏa hương hồi máu cho bản thân và đồng đội gần bên, đồng thời tăng tốc độ di chuyển.",
      },
      rage2: {
        name: "Ngũ Sắc Hoàng Mai",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "mai-blossom-storm",
        description:
          "Tiêu hao 100% Nộ bùng nổ luồng hoa xuyên giáp lớn, làm chậm diện rộng và cường hóa chí mạng.",
      },
    },
  },
  dog: {
    prefix: "dog",
    archetype: "agile",
    skills: {
      passive: {
        name: "Bản Năng Săn Mồi",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng ATK và tỉ lệ chí mạng, luôn có hiệu lực khi ra trận.",
      },
      active1: {
        name: "Liên Trảo Truy Kích",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Vồ nhanh cào mục tiêu phía trước, giữ nhịp dồn sát thương cận chiến.",
      },
      active2: {
        name: "Tiếng Gầm Uy Hiếp",
        roleLabel: "Phản kích · E",
        description:
          "Sủa vang đánh bật kẻ địch vây quanh, tăng giáp và tỉ lệ chí mạng trong giao tranh.",
      },
      rage: {
        name: "Cuồng Nha",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ bùng phát nanh vuốt cuồng bạo, tăng mạnh công và tỉ lệ chí mạng.",
      },
      skill10: {
        name: "Lao Mình Săn Bóng",
        roleLabel: "Đột kích · Lv.10",
        fxType: "paw-dash",
        description:
          "Lao vút qua quãng ngắn áp sát kẻ địch và tung nhát cào chuẩn xác.",
      },
      skill15: {
        name: "Nanh Độc Xuyên Kích",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "fang-pierce",
        description:
          "Phóng người đâm thẳng bằng nanh vuốt sắc bén, xuyên một phần phòng ngự đối phương.",
      },
      skill20: {
        name: "Lông Vàng Cảnh Giác",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "sonic-bark",
        description:
          "Rũ mình tạo lớp khiên đỡ 1 đòn, tự giải nửa hiệu ứng làm chậm/choáng và tăng giáp.",
      },
      skill30: {
        name: "Tiếng Tru Khóa Chân",
        roleLabel: "Khống chế · Lv.30",
        fxType: "sonic-bark",
        description:
          "Phát sóng âm đẩy lùi và làm chậm các mục tiêu xung quanh để giữ con mồi.",
      },
      skill35: {
        name: "Phi Khuyển Bổ Phập",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "fang-slam",
        description:
          "Bật nhảy cao rồi bổ cặp nanh trảo xuống mục tiêu, tỉ lệ chí mạng cao và gây choáng nhẹ.",
      },
      skill40: {
        name: "Cắn Xé Yếu Huyệt",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "cat-leap",
        description:
          "Cú đớp chí tử xuyên một phần giáp với tỉ lệ chí mạng tăng vọt.",
      },
      skill50: {
        name: "Đàn Khuyển Đồng Tốc",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "golden-hound",
        description:
          "Hú vang tăng tốc chạy cho đồng minh quanh mình và tăng mạnh công cho bản thân.",
      },
      rage2: {
        name: "Thiên Khuyển Đoạt Hồn",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "golden-hound",
        description:
          "Tiêu hao 100% Nộ quét nanh vuốt tốc độ cao quanh thân, làm chậm địch và miễn nhiễm làm chậm.",
      },
    },
  },
  cat: {
    prefix: "cat",
    archetype: "agile",
    skills: {
      passive: {
        name: "Vuốt Sắc",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng tỉ lệ chí mạng và sát thương chí mạng, luôn có hiệu lực.",
      },
      active1: {
        name: "Tam Trảo Chớp Nhoáng",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Tung liên hoàn móng vuốt phía trước với tốc độ ra đòn nhanh và chính xác.",
      },
      active2: {
        name: "Phản Xạ Linh Miêu",
        roleLabel: "Phản kích · E",
        description:
          "Xoay người phản kích 360°, tăng giáp ngắn hạn và cơ hội chí mạng.",
      },
      rage: {
        name: "Ảnh Trảo Liên Hoàn",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ tung bão ảnh trảo xung quanh và cường hóa khả năng dứt điểm.",
      },
      skill10: {
        name: "Bước Nhảy Mái Ngói",
        roleLabel: "Đột kích · Lv.10",
        fxType: "cat-leap",
        description:
          "Phóng thân lướt dài áp sát mục tiêu hoặc đổi góc đứng trước khi chém.",
      },
      skill15: {
        name: "Ảnh Trảo Đâm Lén",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "claw-pierce",
        description:
          "Chụm năm móng vuốt đâm thẳng vào khe giáp kẻ địch với tốc độ chớp nhoáng.",
      },
      skill20: {
        name: "Bộ Pháp Né Đòn",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "amber-reflex",
        description:
          "Kích hoạt phản xạ linh miêu tạo khiên chặn 1 đòn và cắt giảm khống chế.",
      },
      skill30: {
        name: "Bụi Mù Quấy Rối",
        roleLabel: "Khống chế · Lv.30",
        fxType: "amber-reflex",
        description:
          "Quất đuôi tung xoáy bụi làm chậm kẻ thù quanh thân, mở đường thoát hoặc truy sát.",
      },
      skill35: {
        name: "Nguyệt Ảnh Không Trảm",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "claw-dive",
        description:
          "Nhảy vọt lên không trung rồi bổ nhát trảo xé gió xuống đối thủ với lực chí mạng cực lớn.",
      },
      skill40: {
        name: "Xé Bóng Đoạt Mạng",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "solar-cat",
        description:
          "Chờ khoảnh khắc sơ hở để tung nhát vuốt xuyên giáp với tỉ lệ chí mạng cực cao.",
      },
      skill50: {
        name: "Nhịp Miêu Dẫn Lối",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "feline-grace",
        description:
          "Truyền nhịp linh hoạt tăng tốc chạy và tăng tỉ lệ chí mạng cho cả đội cận kề.",
      },
      rage2: {
        name: "Hổ Phách Cuồng Trảo",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "solar-cat",
        description:
          "Tiêu hao 100% Nộ bùng phát vuốt nắng vàng xuyên giáp, kèm khiên phản xạ 1 đòn.",
      },
    },
  },
  "ao-dai-woman": {
    prefix: "aodai",
    archetype: "archer",
    skills: {
      passive: {
        name: "Mắt Ưng Bách Phát",
        roleLabel: "Nội tại",
        description:
          "Nội tại Cung thủ tăng mạnh tỉ lệ chí mạng và sát thương chí mạng khi đánh tầm xa.",
      },
      active1: {
        name: "Liên Xạ Xuyên Phong",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Bắn loạt tên trúc, phi nón lá hoặc pháo lon bia tầm xa với tỉ lệ chí mạng cao.",
      },
      active2: {
        name: "Thối Bộ Hồi Nhịp",
        roleLabel: "Phản kích · E",
        description:
          "Đẩy nhẹ kẻ địch áp sát để giữ khoảng cách bắn tỉa, tăng tỉ lệ chí mạng và tự hồi HP.",
      },
      rage: {
        name: "Mưa Tên Bạch Liên",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ trút mưa tên chí mạng diện rộng tầm xa và hồi phục sinh lực.",
      },
      skill10: {
        name: "Lướt Gió Đoạt Ảnh",
        roleLabel: "Đột kích · Lv.10",
        fxType: "silk-glide",
        description:
          "Lướt nhanh chọn góc bắn thuận lợi rồi tung loạt tiễn chính xác tầm xa.",
      },
      skill15: {
        name: "Tiễn Ngọc Xuyên Tâm",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "lotus-thrust",
        description:
          "Kéo căng dây cung bắn mũi tên xuyên thẳng qua hàng phòng ngự từ tầm cực xa.",
      },
      skill20: {
        name: "Lụa Nón Thanh Tẩy",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "poem-shield",
        description:
          "Giải sạch toàn bộ khống chế trên bản thân, dựng khiên né đòn và hồi phục HP.",
      },
      skill30: {
        name: "Bão Phi Nón Trói Chân",
        roleLabel: "Khống chế · Lv.30",
        fxType: "silk-glide",
        description:
          "Tung vòng phi nón và mưa tên đẩy lùi, làm chậm kẻ thù áp sát tầm gần.",
      },
      skill35: {
        name: "Bạch Hạc Không Xạ",
        roleLabel: "Nhảy bắn · Lv.35",
        fxType: "lotus-leap",
        description:
          "Bật nhảy thanh thoát trên không rồi bắn loạt tên chí mạng phủ xuống mục tiêu.",
      },
      skill40: {
        name: "Nhất Tiễn Đoạt Hồn",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "lotus-bloom",
        description:
          "Ngắm chuẩn yếu huyệt bắn phát chí tử xuyên giáp với tỉ lệ chí mạng vượt trội.",
      },
      skill50: {
        name: "Sen Hồng Hộ Đội",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "lotus-bloom",
        description:
          "Giải trừ khống chế, hồi máu và tăng tốc độ cho bản thân cùng đồng đội lân cận.",
      },
      rage2: {
        name: "Cửu Phẩm Thần Tiễn",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "lotus-bloom",
        description:
          "Tiêu hao 100% Nộ khai mở thần tiễn tầm xa, giải khống chế, bùng nổ chí mạng và hồi HP.",
      },
    },
  },
  cow: {
    prefix: "cow",
    archetype: "heavy",
    skills: {
      passive: {
        name: "Sức Mạnh Bò Vàng",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng HP tối đa và ATK, phát huy uy lực đấu sĩ hạng nặng.",
      },
      active1: {
        name: "Song Giác Xung Kích",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Húc cặp sừng về phía trước, gây sát thương lớn và xuyên một phần giáp địch.",
      },
      active2: {
        name: "Thế Thủ Đồng Chung",
        roleLabel: "Phản kích · E",
        description:
          "Rung chuông đồng phản chấn xung quanh và tăng giáp vượt trội trong 4 giây.",
      },
      rage: {
        name: "Kim Ngưu Chấn Địa",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ giáng đòn chấn địa 360°, tăng mạnh công và phòng thủ.",
      },
      skill10: {
        name: "Bò Vàng Lao Tới",
        roleLabel: "Đột kích · Lv.10",
        fxType: "horn-charge",
        description:
          "Húc mạnh lao lên phía trước mở giao tranh, gây sát thương trực diện.",
      },
      skill15: {
        name: "Độc Giác Đâm Xuyên",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "horn-impale",
        description:
          "Chúi đầu húc thẳng cặp sừng sắc nhọn đâm xuyên giáp kẻ địch phía trước.",
      },
      skill20: {
        name: "Chuông Đồng Bất Bại",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "bronze-bell",
        description:
          "Dựng khiên 2 lớp đỡ đòn, tăng giáp dày và kháng làm chậm tạm thời.",
      },
      skill30: {
        name: "Gầm Vang Đồi Cỏ",
        roleLabel: "Khống chế · Lv.30",
        fxType: "bronze-bell",
        description:
          "Hất tung và đẩy lùi kẻ địch quanh thân kèm làm chậm bước tiến của chúng.",
      },
      skill35: {
        name: "Kim Ngưu Giáng Đỉnh",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "bull-slam",
        description:
          "Nhảy bật khối thân nặng ký rồi giáng đòn chấn động xuống khiến địch lảo đảo.",
      },
      skill40: {
        name: "Húc Sừng Xuyên Thành",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "golden-bull",
        description:
          "Gồng sức húc thẳng một cú uy lực lớn xuyên giáp nặng của đối thủ.",
      },
      skill50: {
        name: "Trống Đồng Cổ Vũ",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "bronze-bell",
        description:
          "Đánh nhịp vang tăng giáp và hồi nhẹ sinh lực cho đồng đội đứng gần.",
      },
      rage2: {
        name: "Kim Ngưu Hộ Quốc",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "golden-bull",
        description:
          "Tiêu hao 100% Nộ hóa thân Kim Ngưu miễn choáng, dựng khiên và đánh bật địch xung quanh.",
      },
    },
  },
  buffalo: {
    prefix: "buffalo",
    archetype: "heavy",
    skills: {
      passive: {
        name: "Da Sắt",
        roleLabel: "Nội tại",
        description:
          "Nội tại chiến đấu tăng HP tối đa và giáp nền, biến Trâu Đồng thành pháo đài.",
      },
      active1: {
        name: "Húc Sừng Phá Trận",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Tung cú húc nặng ký về phía trước, phá giáp mục tiêu cản đường.",
      },
      active2: {
        name: "Giậm Đất",
        roleLabel: "Phản kích · E",
        description:
          "Giậm chân rung chuyển mặt đất 360°, tăng giáp và xuyên giáp khi phản công.",
      },
      rage: {
        name: "Uy Lực Trâu Đồng",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ bùng nổ sức mạnh đồng đen, càn quét đối thủ quanh thân.",
      },
      skill10: {
        name: "Trâu Đen Càn Lướt",
        roleLabel: "Đột kích · Lv.10",
        fxType: "stampede-rush",
        description:
          "Lao ủi thẳng tới trước để thu hẹp khoảng cách và hất văng mục tiêu trước mặt.",
      },
      skill15: {
        name: "Thiết Giác Đâm Phá",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "iron-impale",
        description:
          "Gồng cặp sừng thép đâm thẳng xuyên qua lớp giáp dày của kẻ cản đường.",
      },
      skill20: {
        name: "Giáp Đồng Chống Cự",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "obsidian-titan",
        description:
          "Gồng da sắt tạo khiên 2 hit, miễn nhiễm choáng và tăng giáp cực cao.",
      },
      skill30: {
        name: "Địa Chấn Đầm Lầy",
        roleLabel: "Khống chế · Lv.30",
        fxType: "earth-stomp",
        description:
          "Giậm mạnh tạo sóng đất đẩy lùi và làm chậm nặng kẻ địch trong vùng ảnh hưởng.",
      },
      skill35: {
        name: "Thiên Thạch Đạp Địa",
        roleLabel: "Nhảy chém · Lv.35",
        fxType: "titan-slam",
        description:
          "Nhảy bật mạnh lên không trung rồi giáng cú bổ sấm sét xuống mặt đất gây choáng chậm.",
      },
      skill40: {
        name: "Cú Húc Vỡ Giáp",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "obsidian-titan",
        description:
          "Dồn toàn lực tung cú húc xuyên giáp cao nhất hàng cận chiến.",
      },
      skill50: {
        name: "Che Chở Lũy Tre",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "earth-stomp",
        description:
          "Kéo đội hình vào thế phòng thủ vững chắc, tăng giáp và hồi một phần HP đồng đội.",
      },
      rage2: {
        name: "Huyền Vũ Trâu Đồng",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "obsidian-titan",
        description:
          "Tiêu hao 100% Nộ kích hoạt giáp bất khuất, đẩy lùi, làm chậm rộng và tăng mạnh công thủ.",
      },
    },
  },
  scholar: {
    prefix: "scholar",
    archetype: "mage",
    skills: {
      passive: {
        name: "Tâm Pháp Pháp Sư",
        roleLabel: "Nội tại",
        description:
          "Nội tại Pháp sư tăng mạnh sức mạnh phép thuật và rút ngắn đáng kể thời gian hồi chiêu.",
      },
      active1: {
        name: "Linh Bút Phi Họa",
        roleLabel: "Chiêu cơ bản · Q",
        description:
          "Phóng luồng pháp lực tầm xa theo Bút Lông, Quạt hoặc Nghiên Mực xuyên giáp đối thủ.",
      },
      active2: {
        name: "Huyền Phiến Hộ Trận",
        roleLabel: "Phản kích · E",
        description:
          "Khai mở trận pháp đẩy lùi địch áp sát và dựng lớp hộ thể ngắn hạn, hồi chiêu cực nhanh.",
      },
      rage: {
        name: "Thiên Bút Lạc Ấn",
        roleLabel: "Tuyệt kỹ Nộ I",
        description:
          "Tiêu hao 100% Nộ giáng ấn pháp sư tầm rộng, xuyên giáp và khuếch đại sát thương phép.",
      },
      skill10: {
        name: "Thanh Vân Độn Ảnh",
        roleLabel: "Đột kích · Lv.10",
        fxType: "calligraphy-ink",
        description:
          "Dịch chuyển nhanh giữ khoảng cách an toàn và quét sóng mực pháp thuật tầm xa.",
      },
      skill15: {
        name: "Nghiên Mặc Xuyên Tiễn",
        roleLabel: "Đâm xuyên · Lv.15",
        fxType: "brush-pierce",
        description:
          "Phóng tia pháp lực tập trung tầm cực xa xuyên thủng phòng ngự đối thủ.",
      },
      skill20: {
        name: "Hộ Ấn Kinh Sách",
        roleLabel: "Hộ thân · Lv.20",
        fxType: "imperial-seal",
        description:
          "Dựng ấn hộ thể chặn đòn, hóa giải hoàn toàn hiệu ứng khống chế.",
      },
      skill30: {
        name: "Mực Loang Trói Trận",
        roleLabel: "Khống chế · Lv.30",
        fxType: "imperial-seal",
        description:
          "Trải trận đồ mực đen tầm rộng làm chậm tất cả mục tiêu trong phạm vi.",
      },
      skill35: {
        name: "Lăng Không Thiên Thư",
        roleLabel: "Nhảy phép · Lv.35",
        fxType: "ink-slam",
        description:
          "Bật nhảy giữa trận đồ giáng thiên ấn từ xa xuống mục tiêu gây sát thương phép lớn.",
      },
      skill40: {
        name: "Phán Quan Hủy Diệt",
        roleLabel: "Chủ lực · Lv.40",
        fxType: "imperial-decree",
        description:
          "Tụ pháp lực tối thượng tung đòn tầm xa xuyên giáp sâu với tỉ lệ chí mạng ổn định.",
      },
      skill50: {
        name: "Chiếu Chỉ Hiệp Lực",
        roleLabel: "Hợp lực · Lv.50",
        fxType: "imperial-decree",
        description:
          "Ban chiếu chỉ giải khống chế cho bản thân và đồng đội gần bên, tăng tốc và hồi HP nhẹ.",
      },
      rage2: {
        name: "Thiên Thư Trấn Áp",
        roleLabel: "Tuyệt kỹ Nộ II · Lv.60",
        fxType: "imperial-decree",
        description:
          "Tiêu hao 100% Nộ khai mở đại trận pháp sư tầm rộng, xuyên giáp, làm chậm và tăng công phép.",
      },
    },
  },
});

const SLOT_MARTIAL_TIER = Object.freeze({
  passive: 1,
  active1: 1,
  active2: 1,
  skill10: 2,
  skill15: 2,
  skill20: 3,
  rage: 3,
  skill30: 4,
  skill35: 4,
  skill40: 5,
  skill50: 5,
  rage2: 6,
});

const DEFAULT_SLOT_MARTIAL_STYLE = Object.freeze({
  active1: "tiger-palm",
  active2: "guard-counter",
  skill10: "gale-dash",
  skill15: "spear-thrust",
  skill20: "bagua-ward",
  rage: "supreme-ultimate",
  skill30: "earth-quake",
  skill35: "dragon-descent",
  skill40: "iron-break",
  skill50: "lotus-harmony",
  rage2: "supreme-ultimate",
});

const AVATAR_MARTIAL_OVERRIDES = Object.freeze({
  boy: Object.freeze({
    active1: { style: "tiger-palm", form: "Liên Hoàn Thốn Kình" },
    active2: { style: "guard-counter", form: "Mã Bộ Hộ Thân Thế" },
    rage: { style: "supreme-ultimate", form: "Cửu Long Xuất Hải" },
    skill10: { style: "gale-dash", form: "Ảnh Bộ Đột Kích" },
    skill15: { style: "spear-thrust", form: "Hồi Mã Xuất Thương" },
    skill20: { style: "bagua-ward", form: "Thái Cực Thuẫn Ấn" },
    skill30: { style: "earth-quake", form: "Lôi Đình Đạp Địa" },
    skill35: { style: "dragon-descent", form: "Phi Long Giáng Thế" },
    skill40: { style: "iron-break", form: "Bát Quái Phá Giáp Quyền" },
    skill50: { style: "lotus-harmony", form: "Hiệu Lệnh Hùng Sư" },
    rage2: { style: "supreme-ultimate", form: "Thiên Hạ Vô Song Trận" },
  }),
  girl: Object.freeze({
    active1: { style: "crane-fan", form: "Phiến Vũ Mai Hoa" },
    active2: { style: "guard-counter", form: "Bát Quái Phiến Hoàn" },
    rage: { style: "supreme-ultimate", form: "Bách Hoa Loạn Vũ" },
    skill10: { style: "gale-dash", form: "Lăng Ba Vi Bộ" },
    skill15: { style: "spear-thrust", form: "Ngọc Trâm Điểm Huyệt" },
    skill20: { style: "bagua-ward", form: "Tịnh Tâm Liên Hoàn" },
    skill30: { style: "earth-quake", form: "Hoa Vũ Trấn Trận" },
    skill35: { style: "dragon-descent", form: "Yến Tử Phi Không Trảm" },
    skill40: { style: "iron-break", form: "Nhất Chỉ Xuyên Tâm" },
    skill50: { style: "lotus-harmony", form: "Tố Nữ Hoà Âm" },
    rage2: { style: "supreme-ultimate", form: "Cửu Thiên Phượng Vũ" },
  }),
  "ao-dai-woman": Object.freeze({
    active1: { style: "archer-volley", form: "Liên Xạ Xuyên Phong" },
    active2: { style: "guard-counter", form: "Thối Bộ Hồi Nhịp" },
    rage: { style: "supreme-ultimate", form: "Mưa Tên Bạch Liên" },
    skill10: { style: "gale-dash", form: "Lướt Gió Đoạt Ảnh" },
    skill15: { style: "spear-thrust", form: "Tiễn Ngọc Xuyên Tâm" },
    skill20: { style: "bagua-ward", form: "Lụa Nón Thanh Tẩy" },
    skill30: { style: "earth-quake", form: "Bão Phi Nón Trói Chân" },
    skill35: { style: "dragon-descent", form: "Bạch Hạc Không Xạ" },
    skill40: { style: "iron-break", form: "Nhất Tiễn Đoạt Hồn" },
    skill50: { style: "lotus-harmony", form: "Sen Hồng Hợp Kích" },
    rage2: { style: "supreme-ultimate", form: "Cửu Phẩm Thần Tiễn" },
  }),
  scholar: Object.freeze({
    active1: { style: "mage-cast", form: "Linh Bút Phi Họa" },
    active2: { style: "crane-fan", form: "Huyền Phiến Hộ Trận" },
    rage: { style: "supreme-ultimate", form: "Thiên Bút Lạc Ấn" },
    skill10: { style: "gale-dash", form: "Thanh Vân Độn Ảnh" },
    skill15: { style: "spear-thrust", form: "Nghiên Mặc Xuyên Tiễn" },
    skill20: { style: "bagua-ward", form: "Hộ Ấn Kinh Sách" },
    skill30: { style: "earth-quake", form: "Mực Loang Bát Quái" },
    skill35: { style: "dragon-descent", form: "Lăng Không Thiên Thư" },
    skill40: { style: "iron-break", form: "Phán Quan Hủy Diệt" },
    skill50: { style: "lotus-harmony", form: "Văn Võ Song Toàn" },
    rage2: { style: "supreme-ultimate", form: "Thiên Thư Trấn Càn Khôn" },
  }),
  dog: Object.freeze({
    active1: { style: "beast-pounce", form: "Hổ Trảo Xé Gió" },
    active2: { style: "guard-counter", form: "Cuồng Sư Hộ Thân" },
    rage: { style: "supreme-ultimate", form: "Thiên Khuyển Phá Quân" },
    skill10: { style: "gale-dash", form: "Truy Phong Tật Bộ" },
    skill15: { style: "spear-thrust", form: "Nanh Sói Xuyên Tâm" },
    skill20: { style: "bagua-ward", form: "Kim Cương Bất Hoại" },
    skill30: { style: "earth-quake", form: "Sóng Âm Chấn Địa" },
    skill35: { style: "dragon-descent", form: "Phi Khuyển Bổ Thiên" },
    skill40: { style: "iron-break", form: "Toái Cốt Đoạt Hồn" },
    skill50: { style: "lotus-harmony", form: "Bầy Săn Đồng Tâm" },
    rage2: { style: "supreme-ultimate", form: "Bạch Hổ Săn Trận" },
  }),
  cat: Object.freeze({
    active1: { style: "beast-pounce", form: "Linh Miêu Tam Trảo" },
    active2: { style: "guard-counter", form: "Miêu Ảnh Toàn Phong" },
    rage: { style: "supreme-ultimate", form: "Ảnh Sát Cửu Trảo" },
    skill10: { style: "gale-dash", form: "Khinh Công Thiểm Bộ" },
    skill15: { style: "spear-thrust", form: "Ngũ Trảo Xuyên Huyệt" },
    skill20: { style: "bagua-ward", form: "Linh Miêu Thối Ảnh" },
    skill30: { style: "earth-quake", form: "Hoàn Phong Quét Bụi" },
    skill35: { style: "dragon-descent", form: "Nguyệt Ảnh Không Trảm" },
    skill40: { style: "iron-break", form: "Ám Ảnh Đoạt Mệnh" },
    skill50: { style: "lotus-harmony", form: "Miêu Bộ Liên Hoàn" },
    rage2: { style: "supreme-ultimate", form: "Hổ Phách Tu La Trảo" },
  }),
  cow: Object.freeze({
    active1: { style: "spear-thrust", form: "Ngưu Ma Song Giác" },
    active2: { style: "guard-counter", form: "Đồng Chung Chấn Phản" },
    rage: { style: "supreme-ultimate", form: "Kim Ngưu Phá Sơn" },
    skill10: { style: "gale-dash", form: "Thiết Ngưu Xung Trận" },
    skill15: { style: "spear-thrust", form: "Độc Giác Phá Giáp" },
    skill20: { style: "bagua-ward", form: "Kim Chung Tráo" },
    skill30: { style: "earth-quake", form: "Ngưu Vương Chấn Địa" },
    skill35: { style: "dragon-descent", form: "Bình Thiên Đại Thánh" },
    skill40: { style: "iron-break", form: "Lôi Ngưu Xuyên Thành" },
    skill50: { style: "lotus-harmony", form: "Trống Đồng Hùng Tráng" },
    rage2: { style: "supreme-ultimate", form: "Thái Cổ Kim Ngưu" },
  }),
  buffalo: Object.freeze({
    active1: { style: "spear-thrust", form: "Thiết Trâu Xung Kích" },
    active2: { style: "guard-counter", form: "Bàn Thạch Chấn Địa" },
    rage: { style: "supreme-ultimate", form: "Huyền Vũ Phá Trận" },
    skill10: { style: "gale-dash", form: "Bão Tố Trâu Đồng" },
    skill15: { style: "spear-thrust", form: "Sừng Thép Đâm Xuyên" },
    skill20: { style: "bagua-ward", form: "Thiết Bố Sam" },
    skill30: { style: "earth-quake", form: "Sơn Băng Địa Liệt" },
    skill35: { style: "dragon-descent", form: "Vẫn Thạch Giáng Địa" },
    skill40: { style: "iron-break", form: "Toái Sơn Nhất Kích" },
    skill50: { style: "lotus-harmony", form: "Lũy Thép Đồng Đội" },
    rage2: { style: "supreme-ultimate", form: "Huyền Vũ Bất Diệt Trận" },
  }),
});

export function getSkillMartialMeta(avatar, slot) {
  const tier = SLOT_MARTIAL_TIER[slot] || 1;
  const entry = AVATAR_MARTIAL_OVERRIDES[avatar]?.[slot];
  return {
    skillTier: tier,
    martialStyle: entry?.style || DEFAULT_SLOT_MARTIAL_STYLE[slot] || "tiger-palm",
    martialFormName: entry?.form || (slot === "passive" ? "Nội Công Tâm Pháp" : "Võ Học Cố Đô"),
  };
}

export function combatSkillStats(avatar, slot, rank) {
  const safeRank = Math.max(1, Math.min(5, Math.floor(Number(rank) || 1)));
  const heavy = ["cow", "buffalo"].includes(avatar);
  const agile = ["cat", "dog"].includes(avatar);
  const mage = avatar === "scholar";
  const archer = avatar === "ao-dai-woman";
  const ranged = mage || archer;
  const tactician = avatar === "girl";
  const vanguard = avatar === "boy";
  const caster = tactician || mage;
  const martial = getSkillMartialMeta(avatar, slot);
  const cdScale = mage ? 0.8 : 1;
  const scaleCd = (ms) => Math.max(2000, Math.round(ms * cdScale));

  if (slot === "passive") {
    const passives = {
      boy: (r) => ({ atkPct: grow(6, 2, r), defPct: grow(10, 3, r) }),
      girl: (r) => ({ skillPowerPct: grow(8, 3, r), critDmgPct: grow(10, 3, r) }),
      dog: (r) => ({ atkPct: grow(8, 2, r), critRatePct: grow(3, 1, r) }),
      cat: (r) => ({ critRatePct: grow(5, 1.5, r), critDmgPct: grow(12, 3, r) }),
      "ao-dai-woman": (r) => ({
        critRatePct: grow(5, 1.5, r),
        critDmgPct: grow(16, 4, r),
      }),
      cow: (r) => ({ hpPct: grow(8, 2, r), atkPct: grow(8, 2, r) }),
      buffalo: (r) => ({ hpPct: grow(12, 3, r), defPct: grow(6, 2, r) }),
      scholar: (r) => ({
        skillPowerPct: grow(16, 4, r),
        cooldownReducePct: grow(12, 3, r),
      }),
    };
    return (passives[avatar] || passives.boy)(safeRank);
  }

  if (slot === "active1") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: heavy || mage ? "thrust" : "slash",
      rangedCast: ranged,
      cooldownMs: scaleCd(Math.max(3600, 5800 - (safeRank - 1) * 240)),
      castMs: mage ? 480 : archer ? 500 : 560,
      damageMultiplier: mage ? grow(1.42, 0.08, safeRank) : grow(1.6, 0.1, safeRank),
      range: mage ? 14.5 : archer ? 11.5 : tactician ? 4.8 : heavy ? 3.2 : 2.8,
      arc: archer ? 82 : mage ? 95 : tactician ? 100 : 90,
      critRatePct: archer ? grow(10, 2, safeRank) : 0,
      armorPiercePct: mage
        ? grow(16, 3.5, safeRank)
        : heavy
          ? grow(10, 3, safeRank)
          : 0,
    };
  }

  if (slot === "active2") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: ranged ? "slash" : "spin",
      rangedCast: ranged,
      aoeRadius: mage ? 4.5 : archer ? 4.0 : 0,
      cooldownMs: scaleCd(Math.max(4600, 7600 - (safeRank - 1) * 320)),
      castMs: mage ? 540 : 620,
      durationMs: 4000,
      damageMultiplier: mage ? grow(1.05, 0.1, safeRank) : grow(1.1, 0.12, safeRank),
      range: mage ? 13.0 : archer ? 10.5 : 3.1,
      arc: mage ? 125 : archer ? 120 : 360,
      defPct: grow(heavy ? 45 : vanguard ? 34 : mage ? 18 : archer ? 20 : 30, 4.5, safeRank),
      critRatePct: agile || archer ? grow(8, 2, safeRank) : 0,
      healPct: archer ? grow(6, 1, safeRank) : 0,
      knockback: ranged ? grow(1.4, 0.25, safeRank) : 0,
      armorPiercePct: avatar === "buffalo" ? grow(14, 3.5, safeRank) : mage ? grow(10, 2, safeRank) : 0,
    };
  }

  if (slot === "rage") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: ranged ? "jump-slam" : "spin",
      rangedCast: ranged,
      aoeRadius: mage ? 5.5 : archer ? 5.0 : 0,
      castMs: mage ? 720 : 840,
      durationMs: 6000,
      damageMultiplier: mage ? grow(1.52, 0.06, safeRank) : grow(1.75, 0.08, safeRank),
      range: mage ? 15.5 : archer ? 12.5 : tactician ? 5.4 : 4.2,
      arc: mage ? 145 : archer ? 135 : 360,
      atkPct: grow(heavy ? 24 : mage ? 20 : 18, 2.5, safeRank),
      defPct: grow(heavy || vanguard ? 24 : ranged ? 12 : 20, 2.5, safeRank),
      critRatePct: agile || archer ? grow(14, 2, safeRank) : 0,
      armorPiercePct: mage ? grow(20, 3, safeRank) : tactician ? grow(18, 3.5, safeRank) : grow(10, 3, safeRank),
      healPct: archer ? grow(10, 1.5, safeRank) : 0,
    };
  }

  if (slot === "skill10") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: "dash-slash",
      rangedCast: ranged,
      cooldownMs: scaleCd(Math.max(5800, 9400 - (safeRank - 1) * 380)),
      castMs: mage ? 480 : 540,
      dashMeters: agile || archer ? grow(4.6, 0.35, safeRank) : caster ? grow(3.8, 0.25, safeRank) : grow(4.0, 0.3, safeRank),
      damageMultiplier: mage ? grow(1.18, 0.08, safeRank) : grow(1.25, 0.09, safeRank),
      range: mage ? 13.0 : archer ? 10.5 : tactician ? 4.4 : 3.2,
      arc: archer ? 95 : mage ? 110 : 120,
      armorPiercePct: heavy ? grow(10, 2.5, safeRank) : mage ? grow(12, 2.5, safeRank) : 0,
      critRatePct: agile || archer ? grow(8, 1.5, safeRank) : 0,
    };
  }

  if (slot === "skill15") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: "thrust",
      rangedCast: ranged,
      cooldownMs: scaleCd(Math.max(7000, 11000 - (safeRank - 1) * 440)),
      castMs: mage ? 460 : 520,
      dashMeters: ranged ? grow(1.2, 0.1, safeRank) : grow(1.6, 0.15, safeRank),
      damageMultiplier: mage ? grow(1.32, 0.08, safeRank) : grow(1.42, 0.1, safeRank),
      range: mage ? 16.0 : archer ? 13.5 : tactician ? 5.0 : heavy ? 3.8 : 3.6,
      arc: mage ? 78 : archer ? 68 : 70,
      armorPiercePct: mage || heavy ? grow(20, 3, safeRank) : archer ? grow(16, 2.5, safeRank) : grow(12, 2.5, safeRank),
      critRatePct: agile || archer ? grow(12, 2, safeRank) : grow(4, 1, safeRank),
    };
  }

  if (slot === "skill20") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: "spin",
      selfAura: true,
      cooldownMs: scaleCd(Math.max(8200, 12800 - (safeRank - 1) * 500)),
      castMs: mage ? 520 : 600,
      durationMs: 4200,
      damageMultiplier: grow(0.95, 0.1, safeRank),
      range: ranged ? 5.2 : 3.3,
      arc: 360,
      shieldHits: heavy && safeRank >= 4 ? 2 : 1,
      defPct: grow(heavy ? 48 : vanguard ? 38 : ranged ? 18 : 26, 4, safeRank),
      healPct: archer
        ? grow(10, 2, safeRank)
        : vanguard || tactician
          ? grow(6, 1.5, safeRank)
          : 0,
      cleanseAll: archer || mage,
      cleanseHalf: !(archer || mage),
      stunImmune: avatar === "buffalo",
      slowImmune: avatar === "cow",
    };
  }

  if (slot === "skill30") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: heavy || vanguard || ranged ? "jump-slam" : "spin",
      rangedCast: ranged,
      aoeRadius: mage ? 5.0 : archer ? 4.5 : 0,
      cooldownMs: scaleCd(Math.max(9600, 14800 - (safeRank - 1) * 560)),
      castMs: mage ? 580 : 680,
      damageMultiplier: mage ? grow(1.12, 0.08, safeRank) : grow(1.2, 0.1, safeRank),
      range: mage ? 14.5 : archer ? 11.5 : tactician ? 5.2 : heavy ? 4.4 : 4.0,
      arc: mage ? 140 : archer ? 130 : 360,
      enemySlowMs: Math.round(grow(2200, 320, safeRank)),
      knockback: heavy || vanguard ? grow(1.5, 0.25, safeRank) : ranged ? grow(1.4, 0.2, safeRank) : grow(1.0, 0.2, safeRank),
      armorPiercePct: mage ? grow(14, 2.5, safeRank) : tactician ? grow(10, 2.5, safeRank) : 0,
      critRatePct: archer ? grow(8, 1.5, safeRank) : 0,
    };
  }

  if (slot === "skill35") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: "jump-slam",
      rangedCast: ranged,
      aoeRadius: mage ? 4.8 : archer ? 4.4 : 0,
      cooldownMs: scaleCd(Math.max(11000, 16800 - (safeRank - 1) * 620)),
      castMs: mage ? 620 : 720,
      dashMeters: ranged ? grow(1.8, 0.15, safeRank) : grow(2.2, 0.2, safeRank),
      damageMultiplier: mage ? grow(1.42, 0.08, safeRank) : grow(1.62, 0.11, safeRank),
      range: mage ? 15.0 : archer ? 12.0 : tactician ? 4.8 : heavy ? 4.1 : 3.8,
      arc: mage ? 135 : archer ? 130 : 140,
      enemySlowMs: Math.round(grow(1400, 200, safeRank)),
      knockback: heavy || vanguard ? grow(1.2, 0.2, safeRank) : grow(0.8, 0.15, safeRank),
      armorPiercePct: mage ? grow(18, 2.5, safeRank) : grow(14, 2.5, safeRank),
      critRatePct: agile || archer ? grow(14, 2, safeRank) : grow(6, 1.5, safeRank),
    };
  }

  if (slot === "skill40") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: "thrust",
      rangedCast: ranged,
      cooldownMs: scaleCd(Math.max(12500, 19000 - (safeRank - 1) * 700)),
      castMs: mage ? 640 : 760,
      damageMultiplier: mage ? grow(1.38, 0.08, safeRank) : grow(1.5, 0.1, safeRank),
      range: mage ? 16.0 : archer ? 13.5 : tactician ? 5.3 : heavy ? 3.5 : 3.2,
      arc: mage ? 84 : archer ? 74 : tactician ? 85 : 95,
      armorPiercePct:
        avatar === "buffalo" || mage
          ? grow(24, 3, safeRank)
          : archer
            ? grow(20, 3, safeRank)
            : grow(16, 3, safeRank),
      critRatePct: agile || archer ? grow(18, 3, safeRank) : tactician ? grow(10, 2, safeRank) : 0,
      healPct: archer ? grow(5, 1, safeRank) : 0,
    };
  }

  if (slot === "skill50") {
    return {
      combatSkill: true,
      ...martial,
      animStyle: ranged ? "slash" : "spin",
      rangedCast: ranged,
      aoeRadius: mage ? 5.0 : archer ? 4.4 : 0,
      cooldownMs: scaleCd(Math.max(14200, 21500 - (safeRank - 1) * 780)),
      castMs: mage ? 560 : 640,
      durationMs: 4800,
      damageMultiplier: grow(1.0, 0.1, safeRank),
      range: mage ? 13.5 : archer ? 11.0 : 4.0,
      arc: mage ? 135 : archer ? 125 : 360,
      allyRadius: 7.5,
      allySpeedPct: agile || tactician || archer || mage ? grow(12, 2, safeRank) : 0,
      allyHealPct: archer
        ? grow(12, 2, safeRank)
        : vanguard || caster || heavy
          ? grow(7, 1.5, safeRank)
          : 0,
      healPct: archer
        ? grow(11, 2, safeRank)
        : vanguard || caster || heavy
          ? grow(6, 1.25, safeRank)
          : 0,
      cleanseSelfAndAllies: archer || mage,
      atkPct: vanguard || agile ? grow(14, 2.5, safeRank) : 0,
      defPct: heavy || vanguard ? grow(24, 4, safeRank) : 0,
      critRatePct: avatar === "cat" || archer ? grow(10, 2, safeRank) : 0,
    };
  }

  // rage2 (Lv.60 alternate Ultimate)
  return {
    combatSkill: true,
    ...martial,
    animStyle: heavy || vanguard || ranged ? "jump-slam" : "spin",
    rangedCast: ranged,
    aoeRadius: mage ? 6.0 : archer ? 5.4 : 0,
    castMs: mage ? 780 : 920,
    durationMs: 6500,
    damageMultiplier: mage ? grow(1.48, 0.06, safeRank) : grow(1.65, 0.08, safeRank),
    range: mage ? 16.0 : archer ? 13.0 : tactician ? 5.6 : 4.6,
    arc: mage ? 155 : archer ? 145 : 360,
    shieldHits: vanguard || avatar === "cat" || heavy ? 1 : 0,
    enemySlowMs: Math.round(grow(2000, 250, safeRank)),
    knockback: heavy ? grow(1.8, 0.25, safeRank) : 0,
    atkPct: grow(heavy ? 22 : mage ? 20 : 16, 2.5, safeRank),
    defPct: grow(heavy || vanguard ? 28 : ranged ? 14 : 18, 3, safeRank),
    critRatePct: agile || archer || tactician ? grow(15, 2, safeRank) : 0,
    armorPiercePct: mage ? grow(22, 3, safeRank) : archer || tactician ? grow(20, 3, safeRank) : grow(14, 3, safeRank),
    healPct: archer ? grow(12, 2, safeRank) : 0,
    cleanseAll: archer,
    slowImmune: avatar === "dog",
    stunImmune: avatar === "cow",
  };
}

export function getSkillUnlockLevelForSlot(slot) {
  if (slot === "skill10") return 10;
  if (slot === "skill15") return 15;
  if (slot === "skill20") return 20;
  if (slot === "skill30") return 30;
  if (slot === "skill35") return 35;
  if (slot === "skill40") return 40;
  if (slot === "skill50") return 50;
  if (slot === "rage2") return 60;
  return 1;
}

export function asCombatSkill(def) {
  const profile = CLASS_PROFILES[def.avatarId] || CLASS_PROFILES.boy;
  const meta = profile.skills[def.slot] || {};
  const martial = getSkillMartialMeta(def.avatarId, def.slot);
  const unlockLevel = Number(def.unlockLevel) || getSkillUnlockLevelForSlot(def.slot);
  const rankRequiredLevels = Object.freeze([
    ...(def.rankRequiredLevels || RANK_LEVEL_TABLES[unlockLevel] || RANK_LEVEL_TABLES[1]),
  ]);
  const category =
    def.category ||
    (def.slot === "passive"
      ? "passive"
      : def.slot === "rage" || def.slot === "rage2"
        ? "rage"
        : "active");
  const name = meta.name || def.name || def.id;
  const description =
    meta.description ||
    "Kỹ năng chiến đấu theo lớp nhân vật, có thể nâng bậc khi đạt mốc cấp yêu cầu.";
  return Object.freeze({
    ...def,
    category,
    unlockLevel,
    rankRequiredLevels,
    skillTier: martial.skillTier,
    martialStyle: martial.martialStyle,
    martialFormName: martial.martialFormName,
    name,
    roleLabel: meta.roleLabel || def.roleLabel || "",
    shortLabel: name.split(" ").slice(0, 2).join(" "),
    description,
    buildStats: (rank) => combatSkillStats(def.avatarId, def.slot, rank),
  });
}

export function buildExpandedClassSkillEntries() {
  const entries = [];
  for (const [avatarId, profile] of Object.entries(CLASS_PROFILES)) {
    const p = profile.prefix;
    const lateSlots = [
      { slot: "skill10", id: `${p}-skill-10`, unlockLevel: 10 },
      { slot: "skill15", id: `${p}-skill-15`, unlockLevel: 15 },
      { slot: "skill20", id: `${p}-skill-20`, unlockLevel: 20 },
      { slot: "skill30", id: `${p}-skill-30`, unlockLevel: 30 },
      { slot: "skill35", id: `${p}-skill-35`, unlockLevel: 35 },
      { slot: "skill40", id: `${p}-skill-40`, unlockLevel: 40 },
      { slot: "skill50", id: `${p}-skill-50`, unlockLevel: 50 },
      { slot: "rage2", id: `${p}-rage-60`, unlockLevel: 60, category: "rage" },
    ];
    for (const item of lateSlots) {
      const meta = profile.skills[item.slot];
      entries.push({
        id: item.id,
        avatarId,
        slot: item.slot,
        category: item.category || "active",
        unlockLevel: item.unlockLevel,
        rankRequiredLevels: RANK_LEVEL_TABLES[item.unlockLevel],
        keyLabel: "",
        fxType: meta.fxType,
      });
    }
  }
  return entries;
}

export function effectiveCombatStats(base, buff, now = Date.now()) {
  if (!buff || now >= buff.endsAt) return base;
  const active = (buff.effects || [buff]).filter((b) => now < b.endsAt);
  const strongest = (key) => Math.max(0, ...active.map((b) => b[key] || 0));
  return {
    ...base,
    atk: Math.round(base.atk * (1 + strongest("atkPct") / 100)),
    def: Math.round(base.def * (1 + strongest("defPct") / 100)),
    critRate: Math.min(85, base.critRate + strongest("critRatePct")),
  };
}

export function mergeCombatBuff(current, stats, now) {
  const effects = (current?.effects || []).filter((b) => now < b.endsAt);
  if (
    stats.durationMs > 0 &&
    (stats.atkPct || stats.defPct || stats.critRatePct)
  ) {
    effects.push({
      atkPct: stats.atkPct || 0,
      defPct: stats.defPct || 0,
      critRatePct: stats.critRatePct || 0,
      endsAt: now + stats.durationMs,
    });
  }
  return effects.length
    ? {
        endsAt: Math.max(...effects.map((b) => b.endsAt)),
        effects: effects.slice(-4),
      }
    : null;
}
