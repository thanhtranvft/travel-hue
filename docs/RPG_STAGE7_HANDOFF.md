# Bàn giao giai đoạn 7 — Chiến đấu cơ bản

Ngày: 06/12/2026. Phạm vi được người dùng xác nhận bằng yêu cầu “hãy hoàn thành hết giai đoạn 7”.

## Tính năng

Cập nhật sau phản hồi về tầm đánh và kỹ năng ngày 06/12/2026: xem [RPG_COMBAT_SKILLS.md](RPG_COMBAT_SKILLS.md). Tầm đánh đã chuyển sang bề mặt mục tiêu, có điểm chạm trên thân; 32 kỹ năng chuyển sang chiến đấu thay cho tăng bùa. Thông số mới tại tài liệu đó thay cho các nhận xét cũ về kỹ năng tham quan.

- Chuột phải trên canvas hoặc J đánh thường; chuột trái kéo camera. Combo ba nhịp có thời gian chuẩn bị, thời điểm hit và hồi đánh theo AGI. Nhịp ba dùng hệ số 1.2, hai nhịp đầu 1.0.
- Shift nhấn mới để lướt né, giữ tiếp để chạy. Né tối đa 3 m trong 350 ms, cửa sổ tránh sát thương chiến đấu 350 ms, cooldown theo AGI. Không tăng quãng né theo bùa tốc độ.
- Mobile: Đánh, Né, Nhảy bên phải; joystick bên trái. Thanh bùa được nâng lên để không đè nút.
- Cả 8 avatar có pose đánh/né/trúng đòn/KO; thầy đồ dùng gậy, thú có động tác vồ/húc. Overlay phục hồi pose nền khi kết thúc.
- Số sát thương, chữ chí mạng/NÉ, chớp sáng, knockback nhỏ được quét va chạm và vệt bóng/bụi khi né. FX dùng pool tối đa 12 lượt hiển thị, cắt theo khoảng cách và theo scene đang tải.
- Online: server quyết định combo, cooldown, thời điểm hit, chí mạng và i-frames. Cả cổng Node lẫn Worker dùng cùng `Room.combatAction`. Snapshot chứa pose combat cho người vào sau; sự kiện dùng cho phản hồi tức thời.
- Chặn hành động khi KO, đang nhảy, bận mini game, menu/ô nhập liệu, load map hoặc server chưa xác nhận ready. Không tự né liên tục khi giữ Shift. Hủy hành động khi đổi map/mất focus không xóa cooldown server.

Không gây sát thương người chơi hoặc NPC công cộng. Quái/Boss thuộc giai đoạn 8, chọn 8–10 kỹ năng thuộc giai đoạn 9, PvP thuộc giai đoạn 10. Bản giai đoạn 7 cho đánh trong không khí và đánh bia tập phát triển.

## Cách chạy và bật bia tập

Chạy bình thường: `npm run dev` hoặc bản production build với `npm start` như trước. Không cần thêm dependency hay migration SQLite.

Để thử riêng giai đoạn 7 tại local:

```shell
node tool/serve-stage7.mjs
```

Mở `http://localhost:5187/?combatTraining=1`, tạo/khôi phục nhân vật, vào map. Bấm **Bia tập (T)** hoặc phím T để đặt bia phía trước tại vị trí có khoảng trống. Đánh bằng chuột phải/J; bia báo trước và phản đòn sau khoảng 1,2 giây, có thể dùng né để tránh. Bia không trao EXP/Xu.

Điều kiện kép: giao diện bia chỉ bật trong Vite DEV với query `combatTraining=1`; server Node chỉ nhận yêu cầu tạo bia khi biến môi trường `COMBAT_TRAINING=1`. Script trên thiết lập biến đó cho riêng tiến trình thử. Worker có tùy chọn `config.combatTrainingEnabled`, mặc định false. Không bật bia tập công khai trên production.

Khi đang online, sát thương bia/HP do server quyết định. Khi chơi đơn, dùng cùng quy tắc timing và công thức chỉ số ở client.

## Cấu trúc code

| Thành phần | File |
| --- | --- |
| Thời gian, combo, vùng đánh, quét đường né | `src/core/combat/rules.js` |
| Nhận chuột phải/J, hàng đợi ngắn | `src/core/input/combatInput.js`, `InputController.js` |
| Điều phối client và bia tập | `src/core/world/CombatController.js` |
| FX pool, chữ sát thương và vệt né | `src/core/world/CombatFx.js` |
| Pose phủ lên rig hiện có | `src/core/vehicle/CombatPose.js`, `TouringBike.js` |
| Xác thực hành động server | `server/combat.js`, `Room.js` |
| Dữ liệu vật cản OSM cho server | `server/areas.js` |
| Đồng bộ và hiển thị remote | `OnlineSession.js`, `RemotePlayers.js` |

Server kiểm tra đường né dựa trên vùng map, đường/cầu, sông, công viên, tòa nhà và hàng rào OSM. Client quét thêm collider hiển thị để chỉ có thể rút ngắn quãng né trước khi gửi, không được tăng quãng né server. Khi bổ sung công trình thủ công mới, cần cung cấp vật cản tương ứng cho server; không coi collider đồ họa client là xác thực chống gian lận.

## Kiểm chứng

- Toàn project: `node --test --test-concurrency=4` — 266/266 đạt tại lượt kiểm tra tổng trước các chỉnh sửa cuối về HUD/scene/cap quãng né.
- Sau chỉnh sửa cuối: nhóm `stage7-combat`, `progression-stage6`, `mobile-hud-polish`, `regional-map` — 21/21 đạt.
- Playtest trình duyệt hai phiên online PC/mobile: chuột phải/J, combo 1–2–3, né, không đánh khi kéo camera, remote thấy hành động, bia nhận sát thương và phản đòn, hai ngón joystick + Đánh, nút không đè thanh bùa. Có kiểm tra chơi đơn qua cùng script.
- Script: `tool/browser-test/stage7-playtest.mjs`. Kết quả và ảnh ở `tool/browser-test/stage7/`.
- Build Vite và bundle Worker được kiểm tra khi chốt giai đoạn. Worker bundle cần external `cloudflare:workers` và `node:crypto`, là module runtime hiện có.

Giới hạn kiểm chứng: mobile được giả lập trong Chromium, chưa đo FPS trên điện thoại thật hoặc thử 10 người chiến đấu đồng thời trên mạng thực. Không có deploy/commit trong phạm vi bàn giao này.

## Điểm tích hợp giai đoạn 8

Thay mục tiêu bia tập bằng danh sách quái hợp lệ trong phòng. Mỗi đòn cần nhớ tập ID mục tiêu đã nhận hit để không gây lặp. Giữ kiểm tra hình nón, cao độ và vật cản; đòn quái gọi luồng sát thương có i-frames và knockback. EXP/Xu cần do server cấp theo luật giai đoạn 8, không dùng logic thưởng phía client.
