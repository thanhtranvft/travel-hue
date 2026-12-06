# Rà soát giai đoạn 7 — Đánh thường và lướt né

Ngày: 05/12/2026. Trạng thái: **đã rà soát, đề xuất phạm vi; chưa triển khai giai đoạn 7**.

Cập nhật 06/12/2026: phạm vi 7A–7C đã được xác nhận và triển khai. Xem [RPG_STAGE7_HANDOFF.md](RPG_STAGE7_HANDOFF.md). Nội dung dưới giữ làm hồ sơ rà soát trước triển khai.

## Kết luận

Có thể triển khai trên nền giai đoạn 6, không cần thay kiến trúc toàn game hoặc thêm thư viện. Cần một module điều phối chiến đấu riêng, bổ sung xác thực server và lớp animation phủ lên chuyển động hiện tại. Không triển khai quái/Boss, PvP cược Xu hoặc hệ 8–10 kỹ năng trong đợt này.

## 1. Hiện trạng đã kiểm tra từ source

| Hạng mục | Hiện trạng | Điểm tích hợp |
| --- | --- | --- |
| HP, ATK, DEF, AGI, chí mạng | Đã có công thức dùng chung | `statsCatalog.js` |
| Hồi đánh / hồi né theo AGI | Đã tính ra chỉ số, chưa có hành động đánh/né sử dụng | `attackCooldownMs`, `dodgeCooldownMs` |
| Nhận sát thương, KO, hồi máu | Đã có client chơi đơn và server online | `CombatStatsController.js`, `Room.applyDamageToPlayer` |
| Đồng bộ HP | Đã có `stats_sync`, `combat_hit` | `OnlineSession.js` |
| Né bất tử | Chưa có kiểm tra i-frames trong luồng nhận sát thương | `Room.applyDamageToPlayer` cần bổ sung |
| Combo / vùng đánh | Chưa tìm thấy hành động đánh thường và kiểm tra hình nón | Cần module mới |
| Animation chiến đấu | Chưa có stance chiến đấu trong danh sách protocol | `protocol.js`, `ChibiCharacters.js`, `TouringBike.js` |
| Chuột trái | Đang dùng bắt đầu kéo camera | `TouchControls.bindCamera` |
| Shift | Hiện ánh xạ giữ phím để chạy nhanh | `keyboardInput.js`, `GamePresenter.js` |
| Mobile | Có joystick và nhảy; chưa có cụm đánh/né của giai đoạn 7 | `TouchControls.js`, HUD |
| Cổng online | Node và Worker có cổng xử lý `use_skill` riêng | `server/index.js`, `worker/roomController.js` |

`combat_hit` phía client hiện chủ yếu cập nhật HP bản thân. Cần thêm phản ứng hình ảnh đúng nhân vật trúng đòn, gồm người chơi khác, thay vì chỉ tận dụng listener rồi coi như đã có FX.

## 2. Phạm vi triển khai đề xuất

### 7A — Trạng thái chiến đấu và server

- Thêm module dữ liệu dùng chung cho thời gian ra đòn, combo, tầm đánh, góc đánh, khoảng né và i-frames. Không đặt rải rác các số này trong UI/server.
- Thêm trạng thái runtime: thứ tự combo, thời điểm đòn bắt đầu/trúng/kết thúc, hồi đánh, thời điểm né bắt đầu/kết thúc, hồi né, ID hành động. Không cần thêm bảng tài khoản.
- Server nhận **ý định đánh/né**; server chọn combo hợp lệ, roll chí mạng, kiểm tra target và tính sát thương. Không nhận kết quả sát thương/i-frames từ client.
- Node và Worker cùng gọi xử lý dùng chung trong `Room`, tránh hai bản logic khác nhau.
- Kiểm tra mục tiêu trong cùng map/phòng, còn sống, đúng cao độ, đúng khoảng cách/góc và không cách qua tường. Điểm trúng đòn tính sau phần chuẩn bị, không ngay lúc bấm phím.
- Né dùng thời gian server, khoảng cách hữu hạn và đường quét va chạm; không cho lướt xuyên tường, lan can cầu gỗ, qua sông hoặc sang tầng cầu khác.
- Chặn spam, hành động trùng, thời gian client giả, NaN và hướng không hợp lệ. Không mở rộng vĩnh viễn hạn mức tốc độ anti-cheat để hợp thức hóa né.

### 7B — Input và animation cho 8 nhân vật

- PC: `J` hoặc chuột phải trên canvas để đánh; chuột trái chỉ kéo camera. Chặn menu trình duyệt trên canvas, không phát đánh khi bấm UI/gõ chữ. Mất focus xóa input chờ.
- `Shift` nhấn mới kích hoạt né; giữ tiếp chuyển sang chạy khi kết thúc né. Key-repeat không tự né liên tục. Nút Né mobile và phím Shift dùng cùng hành động.
- Hướng né lấy hướng di chuyển hiện tại; đứng yên thì theo hướng mặt nhân vật. Hướng chốt lúc bắt đầu né.
- Mobile giữ joystick trái; bên phải có Đánh lớn, Né và Nhảy. Hỗ trợ nhiều ngón đồng thời, không select chữ hoặc vô tình kéo camera khi bấm nút.
- Giữ Space cho nhảy và thao tác mini game hiện có. Bản đang đi bộ không đưa lựa chọn xe đạp trở lại trang chủ; nếu còn phiên xe đạp cũ, tự xuống xe tại vị trí hợp lệ trước khi đánh.
- Tám nhân vật có động tác đúng cấu tạo: người vung tay, thầy đồ dùng gậy, mèo/cún vồ cào, bò/trâu húc. Gậy phải hiển thị đúng khi đánh; áo dài, tay, chân không bị giữ ở tư thế cuối sau động tác.
- Các trạng thái `attack1/2/3`, `dodge`, `hit`, `ko` cần đồng bộ cho người vào sau và người đang online. Có thể dùng lớp trạng thái combat riêng thay vì làm mất stance hoạt động hiện hành; chốt một cách trước khi sửa protocol.

### 7C — Phản hồi và công cụ nghiệm thu

- Chớp sáng ngắn, phản ứng trúng đòn, số sát thương, chữ CHÍ MẠNG/NÉ và KO; pool hiệu ứng, giới hạn số lượng và khoảng cách trên mobile.
- Knockback có quét vật cản và không tích lũy đẩy nhân vật xuyên lan can/xuống sông. Không tự đổi material dùng chung khiến mọi NPC cùng chớp sáng.
- Bia tập/mục tiêu kiểm thử chỉ bật bằng cấu hình phát triển để xác minh đòn đánh, HP và đòn trả có lịch rõ ràng; không thêm quái thật vào bản đồ công khai trước giai đoạn 8.
- Mục tiêu thử nghiệm không phát EXP/Xu, không đánh NPC văn hóa, người đi bộ, học sinh, người bán hàng hay người chơi khác.

## 3. Tham số ban đầu đề xuất để chơi thử

Các số dưới đây chưa áp dụng, phải điều chỉnh bằng playtest; đây không phải cam kết đã cân bằng.

| Thành phần | Giá trị khởi điểm |
| --- | --- |
| Combo | 3 nhịp; nhập nhịp tiếp trong cửa sổ có hạn, reset khi hết hạn/bị ngắt |
| Hồi đánh | dùng `attackCooldownMs` hiện có, tính từ lúc bắt đầu đòn; không cộng thêm một cooldown cố định lần nữa |
| Chuẩn bị trước hit | khoảng 35% thời gian đòn, bảo đảm người khác thấy động tác trước khi trúng |
| Cửa sổ hit | một lần trúng cho mỗi mục tiêu / ID đòn; không gây damage mỗi frame |
| Hệ số ba nhịp | 1.0 / 1.0 / 1.2 ATK; nhịp 3 phải có phản hồi khác, không tự bỏ qua nhịp |
| Tầm / góc | khoảng 1.8 m / 90°; thử đủ mọi avatar, không dựa đơn thuần vào kích thước mesh |
| Né | khoảng 3 m trong 0.35 giây; i-frames 0.35 giây từ lúc server chấp nhận |
| Hồi né | dùng `dodgeCooldownMs` hiện có, tính từ lúc bắt đầu né |

Nhảy không tự có i-frames. Né không được nhân quãng đường bởi bùa tốc độ; AGI chỉ giảm cooldown theo giới hạn hiện tại. Phải phân biệt né sát thương chiến đấu với va chạm giao thông; đề xuất giữ luật va xe/người đi bộ hiện tại, chưa cấp miễn va chạm cho né.

## 4. Ưu tiên trạng thái và điều kiện chặn

KO ưu tiên cao nhất; sau đó trạng thái hoạt động/khóa điều khiển. Không đánh/né khi menu mở, đang gõ chữ, load khu vực, mất kết nối, chưa ready hoặc đang câu cá/đạp vịt/thuyền rồng/cafe/ăn uống/trò chơi thiếu nhi.

Đề xuất né được ngắt đòn chưa tới hit để phản ứng phòng thủ, nhưng mất đòn đang chuẩn bị; không hoàn cooldown đã tiêu. Đòn đã hit không thể dùng né để gây thêm hit. Đang né không đánh/nhảy/chồng thêm lần né khác. Mọi quyết định ngắt được server xác nhận.

Đổi map, đổi nhân vật, hồi sinh, reconnect và quay lại tab phải xóa/khôi phục trạng thái theo thời gian server, không để kẹt bất tử hoặc đứng ở stance đánh. Action ID phải chống nhận lại sự kiện cũ sau reconnect.

## 5. Giới hạn phạm vi để giữ bản sắc Huế

- Giai đoạn 7 là nền đánh/né và phản hồi, không mở PvP tự do giữa người tham quan. PvP cần cơ chế đồng thuận giai đoạn 10.
- Quái/Boss và thưởng chiến đấu thuộc giai đoạn 8.
- Bộ kỹ năng 8–10, khóa theo level, chọn bốn ô thuộc giai đoạn 9. Không áp dụng tài liệu khóa kỹ năng trong đợt 7.
- Không đổi công thức HP vừa rà soát nếu chưa có số đo cho thấy cần đổi; dùng [RPG_BALANCE_RULES.md](../RPG_BALANCE_RULES.md).
- Không đổi cấu trúc module khu vực hoặc dữ liệu OSM để triển khai combat.

## 6. File/module dự kiến

| Nhóm | Vị trí dự kiến |
| --- | --- |
| Quy tắc và truy vấn hình học combat | `src/core/combat/` — module mới nhỏ, dùng chung server/client |
| Điều phối trạng thái và FX client | `src/core/world/CombatController.js`, `CombatFx.js` — dự kiến |
| Tích hợp gameplay/input | `GamePresenter.js`, `keyboardInput.js`, `TouchControls.js`, HUD/mobile CSS |
| Pose nhân vật | `ChibiCharacters.js`, `TouringBike.js`, `TraditionalOutfit.js` |
| Online | `protocol.js`, `OnlineClient.js`, `OnlineSession.js`, `RemotePlayers.js` |
| Server | `Room.js`, hai cổng Node/Worker; tái sử dụng `applyDamageToPlayer` |
| Kiểm thử | nhóm test combo, i-frames, hình học, protocol, input/mobile, 8 avatar |

Không cần thêm dependency hoặc dịch vụ server mới. Không cần đổi schema SQLite cho trạng thái combat tạm thời.

## 7. Kiểm chứng và điều kiện hoàn thành

1. Spam click/J không vượt tốc độ đánh theo AGI; một đòn không gây lặp damage; combo đúng thứ tự và reset đúng lúc.
2. Test biên trước/trong/sau 0.35 giây i-frames, cooldown né và thời gian do server quyết định.
3. Không đánh trúng mục tiêu sau lưng, ngoài tầm, qua tường, khác tầng cầu, khác phòng/map hoặc đang KO.
4. Né/knockback bị chặn tại tường và lan can; không bị anti-cheat kéo về khi né hợp lệ và không lợi dụng để tăng tốc kéo dài.
5. Kéo camera không phát đòn; UI/gõ chữ không phát đánh/né; Shift giữ không lặp né. Hai ngón mobile di chuyển + đánh/né không kẹt nút.
6. Hai client online và client vào sau cùng thấy đúng hoạt cảnh, hit, KO; server từ chối message giả/trùng/quá nhanh trên cả Node và Worker.
7. Chạy đủ 8 avatar qua đứng/chạy/nhảy/đánh/né/trúng đòn/KO/hồi sinh, kiểm tra gậy và áo dài.
8. Không gây hồi quy các hoạt động sông, joystick, bước chân bám nền và HP; FX có giới hạn và đo hiệu năng mobile khi nhiều nhân vật gần nhau.
9. Chỉ build/Worker bundle và playtest đầy đủ khi chốt giai đoạn triển khai; không tính unit test là bằng chứng hình ảnh hay độ mượt thực tế.

### Nền đã kiểm tra ở lượt rà soát này

Chạy `progression-stage6`, `foot-jump`, `steering-response`, `rpg-hp-balance`: **14/14 test đạt**. Đây là kiểm tra nền hiện có, không phải test tính năng giai đoạn 7. Chưa chạy gameplay/browser, build hay deploy trong lượt review.

## 8. Phạm vi đề nghị xác nhận

Triển khai lần lượt 7A → 7B → 7C trong cùng giai đoạn; mặc định **không sát thương người chơi/NPC công cộng**, dùng bia tập phát triển để nghiệm thu trước giai đoạn 8. Chấp thuận giai đoạn này không bao gồm giai đoạn 8/9/10.

Có thể xác nhận bằng `/implement idea 3 giai đoạn 7` để bắt đầu phạm vi trên.

### Cập nhật điều khiển đã xác nhận

Người dùng chọn chuột phải/J để đánh, giữ chuột trái kéo camera. Đã thêm bộ nhận yêu cầu input có kiểm thử, chặn khi menu/ô nhập đang mở và xóa khi mất focus. **Chưa có bộ tiêu thụ yêu cầu đánh, combo, sát thương hoặc né trong gameplay**; đây là phần chuẩn bị input cho 7B, không đánh dấu giai đoạn 7 hoàn thành.
