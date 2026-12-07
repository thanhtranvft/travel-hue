# Quy tắc phát triển level và chỉ số nhân vật

Ngày lập: 05/12/2026. Áp dụng cho Idea 3 — RPG khám phá thành phố Huế.

## 1. Mục đích và trạng thái

Đây là tài liệu chuẩn cho các lần phát triển chỉ số tiếp theo. Mục tiêu là người chơi cảm nhận được tiến bộ, có thời gian né hoặc dùng kỹ năng, vẫn có động lực khám phá Huế. Không tăng sức mạnh tùy ý theo từng lỗi phát sinh.

- **Hiện hành**: các công thức dưới đây mô tả source tại ngày lập.
- **Quy tắc cho thay đổi mới**: ràng buộc và quy trình cần tuân thủ khi bổ sung level, nhân vật, kỹ năng, quái, trang bị.
- **Mục tiêu cần đo trong gameplay**: các khoảng thời gian giao tranh là mục tiêu thiết kế, chưa phải kết quả đo thực tế.

Tài liệu không tự thực thi. Thay đổi code phải đi kèm kiểm thử; khi tài liệu và source khác nhau, cần giải quyết sai lệch trước khi phát hành.

## 2. Nguồn dữ liệu và quyền tính toán

| Thành phần | Nguồn chuẩn |
| --- | --- |
| Chỉ số gốc, tăng theo level, giảm sát thương | `src/core/progression/statsCatalog.js` |
| Kỹ năng, cấp kỹ năng, giới hạn cộng dồn | `src/core/progression/skillsCatalog.js` |
| EXP, mở nhân vật, danh hiệu | `src/data/progression-config.json` và `src/core/progression/progressionCatalog.js` |
| HP, sát thương, hồi phục online | `server/Room.js` |
| HP và hồi phục chơi đơn | `src/core/world/CombatStatsController.js` |

Online: server quyết định level, chỉ số, sát thương và HP. Client gửi hành động, không được tự quyết định kết quả. HUD và trang chủ phải dùng cùng hàm tính chỉ số; không viết lại công thức trong UI.

## 3. Công thức hiện hành

Ký hiệu: `L` là level, `n = L - 1`, `B` là chỉ số gốc, `G` là mức tăng mỗi level.

### Level và EXP

- Chỉ số chiến đấu đang tính trong phạm vi **1–99**; đầu vào lớn hơn 99 bị chặn ở 99.
- EXP cần để lên từ level L sang L+1: `100 + 80 × (L - 1)` với cấu hình mặc định hiện tại.
- EXP tích lũy từ level 1 để đạt L: `100 × n + 40 × n × (n - 1)`.
- EXP thuộc từng nhân vật; việc mở nhân vật không đồng nghĩa mọi nhân vật cùng level.
- **Sai lệch cần lưu ý**: luồng nhận EXP hiện chưa có cùng giới hạn 99 như hàm chỉ số. Không quảng bá tăng sức mạnh sau level 99 trước khi thống nhất cả hai luồng.

### Chỉ số cơ bản

```text
HP tối đa = round((4 × (B_HP + G_HP × n) + n²) × (1 + nội tại HP% / 100) + thưởng HP cộng thẳng)
ATK       = round((B_ATK + G_ATK × n) × (1 + nội tại ATK% / 100) + thưởng ATK cộng thẳng)
DEF       = round((B_DEF + G_DEF × n) × (1 + nội tại DEF% / 100) + thưởng DEF cộng thẳng)
AGI       = round(B_AGI + G_AGI × n + thưởng AGI bị động)
CRIT_RATE = B_CRIT_RATE + G_CRIT_RATE × n + thưởng
CRIT_DMG  = B_CRIT_DMG  + G_CRIT_DMG  × n + thưởng
SKILL_PWR = B_SKILL_PWR + G_SKILL_PWR × n + thưởng
```

Hệ số 4 và `n²` chỉ áp dụng phần HP cơ bản. Thưởng cộng thẳng theo bậc không nhân lại với hệ số 4 hoặc phần trăm nội tại. Hiệu ứng chiến đấu tạm thời áp dụng trên chỉ số nền đã tính xong, không tích lũy ngược vào chỉ số gốc. Công thức HP là bản cân bằng hiện tại của game này, không phải công thức sao chép từ RPG khác.

Cập nhật 06/12/2026: nội tại chiến đấu có hiệu lực từ bậc 1, phần trăm nội tại áp dụng như công thức trên; thưởng cộng thẳng theo bậc/lớp cộng sau đó. Kỹ năng chủ động dùng chỉ số đã tính, hiệu ứng tạm cùng nhóm lấy mạnh nhất và hết hạn riêng. Xem [bộ kỹ năng chiến đấu](docs/RPG_COMBAT_SKILLS.md). Tài liệu khóa kỹ năng theo level của giai đoạn 9 vẫn chưa áp dụng.

| Nhân vật | HP gốc / tăng | ATK gốc / tăng | DEF gốc / tăng | AGI gốc / tăng |
| --- | --- | --- | --- | --- |
| Trâu | 220 / 34 | 28 / 5.5 | 12 / 1.6 | 8 / 0.5 |
| Bò | 200 / 30 | 25 / 5 | 14 / 1.9 | 10 / 0.7 |
| Học sinh nam | 150 / 21 | 18 / 3.2 | 20 / 4.2 | 15 / 1.5 |
| Nữ sinh áo dài | 155 / 22 | 17 / 3 | 22 / 4.4 | 15 / 1.4 |
| Mèo | 120 / 14 | 22 / 4.3 | 8 / 1 | 26 / 4.2 |
| Cún | 132 / 16 | 21 / 4 | 10 / 1.3 | 24 / 3.8 |
| Học sinh nữ | 138 / 18 | 20 / 3.9 | 13 / 2.2 | 19 / 2.3 |
| Thầy đồ | 142 / 18.5 | 22 / 4.2 | 14 / 2.4 | 17 / 2 |

Đây là tham số đầu vào, chưa phải HP hiển thị. Ví dụ học sinh nam không có thưởng bị động:

| Level | HP tối đa |
| --- | --- |
| 1 | 600 |
| 10 | 1.437 |
| 30 | 3.877 |
| 60 | 9.037 |
| 99 | 18.436 |

### Sát thương, giáp và chí mạng

```text
Raw = ATK × hệ số đòn + sát thương cộng thẳng
Raw kỹ năng = Raw × (1 + (SKILL_PWR + thưởng kỹ năng riêng) / 100)
Hệ số nhận sát thương = 100 / (100 + DEF)
Sát thương = round(Raw × hệ số nhận sát thương × hệ số chí mạng)
Hệ số chí mạng = CRIT_DMG / 100 nếu trúng chí mạng, ngược lại là 1
```

Nếu truyền `rawDamage` trực tiếp, giá trị đó thay cho phần `ATK × hệ số + cộng thẳng`. Không cộng ATK lần thứ hai. Sát thương dương tối thiểu 1; sát thương gốc bằng 0 vẫn bằng 0.

DEF có hiệu quả giảm dần theo tỷ lệ: DEF 100 giảm 50%, DEF 200 giảm khoảng 66,7%. Không dùng phép trừ thẳng DEF khỏi sát thương.

### Giới hạn hiện hành

| Chỉ số | Giới hạn |
| --- | --- |
| HP / ATK / DEF / AGI | tối thiểu 50 / 5 / 0 / 1 |
| Tỷ lệ chí mạng nhân vật | 1–85% |
| Sát thương chí mạng nhân vật | 120–400% |
| Tăng tốc do AGI | tối đa 16% |
| Hồi đánh thường | `max(280, 560 - 3.8 × AGI)` ms |
| Hồi né | `max(900, 1850 - 11 × AGI)` ms |
| Cấp kỹ năng | 1–5 |

Hàm sát thương có lớp chặn tỷ lệ chí mạng đầu vào tới 95%; đây là kiểm soát đầu vào, không phải quyền tăng chỉ số nhân vật từ 85% lên 95%.

### Hồi phục và lên level

- Sau 4,5 giây không nhận/gây giao tranh theo luồng combat hiện hành: hồi 6% HP tối đa mỗi giây.
- Từ 0 tới đầy tương đương khoảng 16,7 giây hồi, chưa tính thời gian chờ; KO dùng luồng hồi sinh riêng.
- Khi lên level, tăng HP hiện tại bằng chênh lệch HP tối đa; không tự cộng thêm một lần HP đầy ngoài quy tắc hồi sinh.
- Không chữa sống nhân vật đang KO chỉ vì nhận EXP hoặc tính lại chỉ số.
- Đổi công thức toàn hệ thống phải có chính sách chuyển HP đang bị thương: ưu tiên giữ tỷ lệ HP, không giữ số HP cũ khiến người chơi đột ngột gần chết. Đây là yêu cầu cho migration mới, không khẳng định mọi luồng hiện tại đã thực hiện.

## 4. Vai trò lớp nhân vật phải được giữ

- Hạng nặng — trâu, bò: nhiều HP và công; không đồng thời vượt mọi lớp về giáp, tốc độ đánh và né.
- Tiên phong — học sinh nam, nữ sinh áo dài: giáp và khả năng trụ giao tranh tốt; công vừa phải.
- Nhanh nhẹn — mèo, cún: đánh/né nhanh, chí mạng tốt; ít HP và giáp hơn nhưng vẫn có thời gian phản ứng.
- Chiến thuật — học sinh nữ, thầy đồ: mạnh về kỹ năng; phải trả bằng hồi chiêu, điều kiện dùng hoặc tài nguyên.

Lưu ý: thành phần HP `n²` dùng chung làm tỷ lệ chênh HP giữa các lớp hẹp dần ở level cao. Không tăng thêm số mũ để vá từng trường hợp; phải so cả thời gian sống, giáp và sát thương thực tế.

## 5. Mục tiêu cân bằng cho thay đổi mới

So sánh ở cùng level, cùng cấp kỹ năng, cùng ngân sách trang bị; không lấy nhân vật mới đấu người hơn hàng chục level làm mốc cân bằng.

| Tình huống | Mục tiêu ban đầu cần đo |
| --- | --- |
| Hai đòn kỹ năng chí mạng liên tiếp cùng level, hệ số ATK ×2 | nhân vật đầy HP vẫn sống; đã có kiểm thử tự động |
| Đòn thường cùng level, không hồi máu/không né | khoảng 8–20 đòn để hạ đối phương; cần đo, chưa bảo đảm bởi test hiện tại |
| Giao tranh thường | khoảng 10–25 giây; kiểm tra cả sát thương mỗi đòn và tốc độ đánh |
| Quái thường cùng level | mỗi đòn khoảng 5–12% HP người chơi, có thời gian thoát |
| Boss | đòn mạnh phải báo trước; không hạ tức thì người cùng cấp đầy HP bằng đòn không có tín hiệu |

Các mốc trên là định hướng riêng của game, không phải chuẩn phổ quát của RPG. Nếu kỹ năng đặc biệt vượt ngân sách, cần ghi rõ lý do và cách né/khắc chế. Đánh giá cả tổ hợp buff, chí mạng, đánh nhanh, nhiều nguồn sát thương và khống chế; kiểm thử hai đòn riêng lẻ chưa chứng minh combat đã cân bằng.

## 6. Quy tắc mở rộng level, vật phẩm và kỹ năng

Quy tắc mở khóa/nâng bậc dành riêng cho giai đoạn 9 nằm tại [RPG_STAGE9_SKILL_RULES.md](docs/RPG_STAGE9_SKILL_RULES.md). Đây là tài liệu thiết kế tương lai, chưa phải điều kiện level đang thực thi trong gameplay.

1. Tăng level bằng công thức hiện có; không thêm các bảng HP/ATK riêng rời rạc theo màn hình hoặc theo map.
2. Không tăng đồng thời HP, ATK, chí mạng, tốc độ đánh và hệ số kỹ năng theo cấp số nhân. Đo DPS và số giây sống trước/sau.
3. Thêm vật phẩm & trang bị (Giai đoạn 11): tách thưởng cộng thẳng (`flat`) và tổng phần trăm cộng dồn (`pct`); cộng các phần trăm cùng nhóm trước khi nhân vào chỉ số nền, rồi cộng phần `flat`, không nhân từng món liên tiếp.
4. Cấp kỹ năng dùng bậc giá Xu phân tầng (`core 80/180/320/520`, `mid 110/240/420/680`, `high 145/310/540/860`, `signature 165/350/600/950`) để cân bằng nguồn Xu từ Ngọc/Quái/Chiến lợi phẩm; không tự nhân sát thương thêm theo level nếu ATK và SKILL_PWR đã tăng theo level.
5. Bùa Hồi Máu khi dùng trong PvP 1v1 bị giới hạn tối đa 2 lần/trận và hiệu lực 65%. Xe đạp thuộc hướng mở rộng ngoại trang, không tự tăng chỉ số chiến đấu.
6. Muốn vượt level 99: thống nhất giới hạn EXP/chỉ số/lưu tài khoản/server/HUD, lập bảng chỉ số tới trần mới và kiểm thử trước. Không chỉ bỏ `min(99, ...)`.
7. Cân bằng khám phá và chiến đấu: tiến trình vẫn có phần thưởng từ tham quan/nhiệm vụ Huế; không buộc mọi người cày giao tranh để tiếp tục khám phá.

## 7. Quy trình kiểm chứng bắt buộc

Trước khi đổi hệ số, lập bảng tất cả 8 nhân vật ở level 1, 10, 30, 60, 99; thêm mốc mở rộng nếu có. Ghi HP, ATK, DEF, AGI, chí mạng, DPS kỳ vọng và thời gian hạ đối phương khi không hồi/né. DPS kỳ vọng dùng tỷ lệ chí mạng và hồi chiêu thực tế, không chỉ so ATK.

- Kiểm tra level sau không yếu hơn level trước; chỉ số nằm trong giới hạn; đầu vào sai không gây NaN.
- Chạy mọi cặp lớp ở cùng level; kiểm tra rank kỹ năng 1 và 5, không buff và tổ hợp buff tối đa hợp lệ.
- Kiểm tra lên level khi bị thương/đang KO; đổi nhân vật; đăng nhập lại; server và client trả cùng chỉ số.
- Kiểm tra quái thường, Boss, nhiều kẻ tấn công; chơi thử thực tế sau thay đổi ảnh hưởng nhịp chiến đấu.
- Với tăng máu toàn hệ thống, kiểm tra cả nguy cơ giao tranh quá lâu. Không chỉ tối ưu tránh chết nhanh.

Kiểm thử hiện có liên quan:

```shell
node --test tests/rpg-hp-balance.test.js tests/progression-stage6.test.js tests/session-persistence.test.js
```

`rpg-hp-balance.test.js` hiện kiểm tra mọi cặp avatar tại 5 mốc level, kỹ năng hệ số ×2 có chí mạng và tính tăng HP tại mốc kế tiếp. Chưa kiểm tra toàn bộ rank/buff, quái/Boss, DPS hay thời gian giao tranh; khi mở rộng tương ứng phải bổ sung kiểm thử đó.

Mỗi đợt cân bằng ghi ngày, lý do, hệ số trước/sau, bảng so sánh, kết quả test và chính sách dữ liệu cũ. Giữ một công thức chuẩn, không vá bằng miễn chết hoặc giới hạn sát thương ẩn.

## 8. Tham khảo RPG

- [Guild Wars 2 — Attributes](https://wiki.guildwars2.com/wiki/Attribute): tách thuộc tính như sức mạnh, phòng thủ, sinh lực; sức khỏe cơ bản khác nhau theo nghề. Tham khảo cách tách vai trò chỉ số, không sao chép hệ số.
- [Guild Wars 2 — Vitality](https://wiki.guildwars2.com/wiki/Vitality): mỗi điểm Vitality tăng một lượng HP xác định. Tham khảo việc công khai quan hệ giữa chỉ số và hiệu quả.
- [Guild Wars — tài liệu chính thức](https://legal.guildwars.com/en/docs/gwf-manual.pdf): level gắn với tăng khả năng nhân vật; chỉ số và kỹ năng có cơ chế riêng. Không suy ra công thức của game này từ tài liệu đó.

Các nguồn tham khảo cung cấp ý tưởng thiết kế. Các hệ số HP, khoảng thời gian giao tranh và tiêu chí sống qua hai đòn trong tài liệu này là quyết định cho Idea 3, cần tiếp tục xác minh bằng gameplay.
