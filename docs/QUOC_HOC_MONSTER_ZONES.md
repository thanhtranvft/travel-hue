# Phân vùng quái · Quốc tế – Tràng Tiền

Cấu hình: `src/modules/areas/quoc-hoc/model/monster-zones.json`.

| Khu vực | Quái nhỏ | Boss |
|---|---|---|
| Công viên, bờ sông | 150 con, Lv1–10 | 3 boss Lv10: café Bến Trăng, đài phun nước, gần Gỗ Lim |
| Thanh thiếu nhi | 15 con, Lv1–5 | Không |
| Quốc Học | 50 con, Lv10–15 | Lv20 gần cột cờ |
| Hai Bà Trưng | 30 con, Lv16–20 | Lv25 gần cột cờ |
| Bệnh viện | 18 con, Lv21–25 | Lv30 trong khuôn viên sâu |

Tổng 263 quái nhỏ và 6 boss (tổng cộng 269 quái). `nearSpawn` ưu tiên ít nhất 30 quái nhỏ Lv1–5 trong phạm vi 180 m quanh điểm xuất phát, vẫn giữ khoảng trống an toàn tại điểm vào game và tránh lòng đường. Có thể chỉnh số lượng, bán kính và level ưu tiên trong JSON.

`monsterZones.js` dùng polygon khuôn viên từ dữ liệu enclosures hiện có. Dải ven sông được suy ra từ hình học đường Lê Lợi và bờ sông (không phải polygon công viên OSM đầy đủ), cộng các công viên OSM đã có. Vùng ven sông loại trừ các khuôn viên được quản lý riêng.

Không dùng cơ chế tìm vị trí dự phòng trên toàn map. Điểm sinh cách mép lòng đường ít nhất 3 m; tuần tra, đuổi và lao đánh đều bị giới hạn vào habitat. Người chơi ra đường hoặc rời habitat thì quái ngừng đuổi; đòn đang chờ cũng không gây sát thương ra ngoài habitat.

`sceneExclusions` giữ khoảng trống quanh đài phun nước/bệ tượng và loại các điểm vướng công trình cảnh, quán café, trò chơi thiếu nhi đã được đối chiếu bằng `world.canRide`. Hai polygon nhà phụ bệnh viện được lấy từ `HueCentralHospital.canRide`: Clinic Annex (455.5..500.5, 133.5..156.5) và Security Booth (435.5..448.2, 109.8..117), chuyển qua hệ tọa độ thế giới bằng `toWorld`. Khi di chuyển các công trình này cần cập nhật vùng loại trừ và chạy kiểm tra trình duyệt.

Kiểm tra: `node --test tests/quoc-hoc-monster-zones.test.js tests/stage8-monsters.test.js`; `node tool/browser-test/monster-zones-playtest.mjs`. Bài kiểm tra trình duyệt mở map thật và đối chiếu toàn bộ điểm sinh với `world.canRide`/`groundAt`.
