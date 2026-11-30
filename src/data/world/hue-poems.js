export const HUE_POEMS = [
  {
    id: "phin-ca-phe-ben-dong-huong-giang",
    title: "Phin Cà Phê Bên Dòng Hương Giang",
    subtitle: "Giọt đắng bên hiên vắng nhìn dòng Hương lững lờ",
    audioUrl: new URL(
      "../../assets/audio/verse/Phin Cà Phê Bên Dòng Hương Giang.mp3",
      import.meta.url,
    ).href,
    stanzaBreakAfter: [3],
    verses: [
      "Giọt đắng rơi chậm bên hiên vắng,",
      "Sông Hương lững lờ trôi qua cầu.",
      "Nắng trải vàng ươm hàng phượng thắm,",
      "Gió khẽ ru hồn, mộng về đâu?",
      "Một tách cà phê, chiều rất Huế,",
      "Ngắm con thuyền nhỏ rẽ làn mây.",
      "Thời gian dường như ngừng lại khẽ,",
      "Để lòng lắng đọng chút hương say.",
    ],
  },
  {
    id: "chieu-trang-tien-nghieng-bong",
    title: "Chiều Tràng Tiền Nghiêng Bóng",
    subtitle: "Sáu nhịp nối đôi bờ trong chiều dịu dàng xứ Huế",
    audioUrl: new URL(
      "../../assets/audio/verse/Chiều Tràng Tiền Nghiêng Bóng.mp3",
      import.meta.url,
    ).href,
    stanzaBreakAfter: [3],
    verses: [
      "Tràng Tiền sáu nhịp nối đôi bờ,",
      "Soi bóng nước xanh đẹp tựa thơ.",
      "Góc quán ven sông người lặng lẽ,",
      "Thả hồn theo khói thuốc bâng quơ.",
      "Áo trắng ai bay tà lụa mỏng,",
      "Nghiêng vành nón lá dưới hàng cây.",
      "Huế dịu dàng như lời ru mộng,",
      "Chạm khẽ vào tim một buổi này.",
    ],
  },
  {
    id: "lang-yen-nghe-hue-tho",
    title: "Lặng Yên Nghe Huế Thở",
    subtitle: "Cà phê muối đậm vị thương nhớ giữa sương chiều",
    audioUrl: new URL(
      "../../assets/audio/verse/Lặng Yên Nghe Huế Thở.mp3",
      import.meta.url,
    ).href,
    stanzaBreakAfter: [3],
    verses: [
      "Chẳng cần vội vã giữa dòng đời,",
      "Chỉ cần ngồi xuống, ngắm sông trôi.",
      "Cà phê muối đậm vị thương nhớ,",
      "Hòa lẫn sương giăng phía cuối trời.",
      "Tiếng chuông Thiên Mụ ngân xa vắng,",
      "Loang nhẹ mặt hồ gợn sóng lăn.",
      "Xứ Huế tình như trang thư cũ,",
      "Mở ra là thấy cả mùa trăng.",
    ],
  },
  {
    id: "khuc-tinh-ben-ben-ngu",
    title: "Khúc Tình Bên Bến Ngự",
    subtitle: "Mưa bụi giăng mờ bên ly cà phê còn ấm nóng",
    audioUrl: new URL(
      "../../assets/audio/verse/Khúc Tình Bên Bến Ngự.mp3",
      import.meta.url,
    ).href,
    stanzaBreakAfter: [3],
    verses: [
      "Mưa bụi giăng mờ trên phố cũ,",
      "Hàng me xanh biếc rủ bên đường.",
      "Bên ly cà phê còn ấm nóng,",
      "Nghe lòng man mác chuyện yêu thương.",
      "Dòng Hương vẫn chảy, êm đềm thế,",
      "Chở nặng bao mùa hoa phượng rơi.",
      "Ai đến Huế rồi sao nỡ bước,",
      "Khi tình đã lỡ gửi cho người.",
    ],
  },
  {
    id: "khoanh-khac-hue",
    title: "Khoảnh Khắc Huế",
    subtitle: "Hoàng hôn nhuộm tím góc ban công nhìn ra bến",
    audioUrl: new URL(
      "../../assets/audio/verse/Khoảnh Khắc Huế.mp3",
      import.meta.url,
    ).href,
    stanzaBreakAfter: [3],
    verses: [
      "Một góc ban công nhìn ra bến,",
      "Gió từ Ngự Bình thổi qua đây.",
      "Sông nước hiền hòa như ánh mắt,",
      "Khiến kẻ lãng du bỗng đắm say.",
      "Cà phê tan chậm trong chiều muộn,",
      "Hoàng hôn nhuộm tím cả không gian.",
      "Huế chẳng ồn ào, không rực rỡ,",
      "Mà giữ chân người suốt dặm ngàn.",
    ],
  },
];

export function pickHuePoemIndex(seedText = "", currentIndex = -1) {
  if (!HUE_POEMS.length) return 0;
  let hash = 0;
  const text = String(seedText || "");
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  let idx = hash % HUE_POEMS.length;
  if (idx === currentIndex && HUE_POEMS.length > 1) {
    idx = (idx + 1) % HUE_POEMS.length;
  }
  return idx;
}
