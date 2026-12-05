# Ý tưởng Hệ thống Tài khoản, Level, Skill & Kho hàng — Cún con đi dạo Huế

Tài liệu này mô tả thiết kế tổng thể cho hệ thống phát triển nhân vật lâu dài (Progression), bổ sung trên nền tảng game hiện tại mà **không làm mất tính đơn giản khi vào chơi** và **không phá vỡ các luồng Online / Khám phá / Tag-Chase đang chạy ổn định**.

---

## 1. Mục tiêu thiết kế & Nguyên tắc cốt lõi

1. **Vào game không rườm rà (Zero-Friction Entry)**:
   - Người chơi mới chỉ cần nhập **Tên hiển thị** và bấm **Tiếp tục** (2 giây) để vào sảnh chọn nhân vật/map.
   - Server tự động tạo tài khoản gắn với **Mã khôi phục 10 ký tự** (Restore Code) và lưu `profileToken` vào `localStorage`.
   - Người chơi quay lại trên cùng trình duyệt sẽ **bỏ qua bước đăng nhập**, vào thẳng Sảnh (Trang 2) với đầy đủ Level, Skill và Kho hàng đang có.
2. **Level đi theo Tài khoản, không khóa cứng theo 1 nhân vật**:
   - Người chơi thoải mái đổi qua lại giữa các nhân vật (`boy`, `girl`, `dog`, `cat`, `cow`, `buffalo`, `scholar`, `ao-dai-woman`, …) mà vẫn giữ nguyên `Level`, `EXP`, `Coins` và `Kho hàng`.
3. **Server là nguồn chân lý (Server-Authoritative)**:
   - Mọi thao tác cộng EXP, lên Level, mở khóa nhân vật, trừ/nhận vật phẩm trong Kho và kiểm tra hồi chiêu Skill đều xác thực trên Server (`Room.js` + `HueOnlineRoom`).
4. **An toàn với bản tĩnh & tương thích ngược**:
   - Nếu chạy ở môi trường không có backend/SQLite (hoặc lỗi kết nối), game vẫn cho phép chơi chế độ một mình như hiện tại, không làm kẹt hay sập luồng chính.

---

## 2. Luồng Trang chủ 2 bước (Lobby Flow)

### Trang 1 — Định danh / Khôi phục *(chỉ hiện khi trình duyệt chưa có phiên lưu hoặc người chơi bấm "Đổi tài khoản")*
- **Tab mặc định — Chơi ngay**:
  - Ô nhập **Tên hiển thị** (1–18 ký tự) → bấm **Tiếp tục**.
  - Server tạo `account`, sinh mã khôi phục 10 ký tự + `sessionToken`, lưu trình duyệt và chuyển sang Trang 2.
- **Tab phụ — Đã có tài khoản (Khôi phục)**:
  - Ô nhập **Mã khôi phục 10 ký tự** (ví dụ `H7K9M-2P4XQ`, tự chuẩn hóa chữ hoa và bỏ dấu `-`).
  - Server kiểm tra mã hợp lệ (có giới hạn số lần nhập sai) → trả về đúng hồ sơ `name`, `level`, `exp`, `coins`, nhân vật/skill/kho đã mở → chuyển sang Trang 2.

### Trang 2 — Sảnh Nhân vật, Trang bị & Chọn Map
- **Thanh Tài khoản trên cùng**:
  - Hiển thị `Tên · Lv.X · thanh EXP · Xu Di Sản`.
  - Nút **`Mã khôi phục`** (ẩn mặc định dạng `•••••-•••••`, bấm để hiện/sao chép 1 chạm).
  - Nút **`Đổi tài khoản / Nhập mã khác`** để quay lại Trang 1.
- **Lưới Chọn Nhân vật**:
  - Hiển thị trạng thái **Đã mở** hoặc **Khóa (Cần Lv.X)** theo đúng Level tài khoản.
  - Xem nhanh **Skill chủ động đặc trưng** của từng nhân vật trước khi chọn.
- **Nút mở nhanh `Kho hàng / Skill`** *(từ Giai đoạn 4–5)*: gắn tối đa 4 vật phẩm ra thanh dùng nhanh (`1–4`) và xem Skill bị động đã mở.
- **Chọn Phương tiện (`Đi bộ` / `Xe đạp`) & Chọn Map khu vực** → **Vào Map**.

---

## 3. Hệ thống Điểm Kinh Nghiệm (EXP) & Level

### 3.1. Nguồn nhận EXP & Xu Di Sản
Tái sử dụng trực tiếp hệ thống tọa độ đường đi, `speedCharms`, sông Hương và công trình di sản:

| Nguồn nhận | EXP | Xu | Cơ chế chống farm ảo |
| --- | --- | --- | --- |
| **Ngọc Di Sản** mọc dọc tuyến (Hoa sen, Đèn lồng, Ấn vàng) | +10 / +25 / +60 | +2 / +5 / +15 | Server kiểm tra bán kính nhặt & cooldown tái tạo 25–45s |
| **Ghé địa danh lần đầu** (Quốc Học, Tràng Tiền, Ga Huế, Nguyễn Chí Diễu…) | +40 / địa danh | +10 | Mỗi địa danh chỉ thưởng 1 lần/ngày hoặc 1 lần/tài khoản |
| **Hoạt động Sông Hương** (Câu cá, Du thuyền) | +15 ~ +50 | +5 ~ +15 | Gắn trực tiếp vào `handleRiverRewardAction` có cooldown |
| **Trò chơi Trung tâm Thanh Thiếu Nhi** | +15 / lượt chơi hoàn tất | +5 | Giới hạn cooldown giữa các lượt |
| **Hoàn thành ván Đuổi Bắt (`tag-chase`)** | +30 ~ +120 | +10 ~ +40 | Tính theo hạng/đóng góp khi hết ván |

### 3.2. Công thức Level đề xuất (dễ lên đầu, thử thách dần về sau)
- Công thức tham khảo: `expRequired(level) = 100 + (level - 1) * 80`
  - **Lv.1 → Lv.2**: 100 EXP (~3–5 phút dạo chơi là lên ngay để tạo hứng thú).
  - **Lv.2 → Lv.3**: 180 EXP.
  - **Lv.5**: tổng ~1.300 EXP.
  - **Lv.10**: tổng ~4.140 EXP.

### 3.3. Lộ trình mở khóa theo Level (dự kiến)
- **Lv.1**: Mở sẵn `boy`, `girl`, 4 ô bùa tốc độ cơ bản, 1 ô Skill cơ bản.
- **Lv.2**: Mở nhân vật **`dog` (Cún con)** + Skill bị động **Hút điểm (+15% tầm nhặt)**.
- **Lv.3**: Mở nhân vật **`cat` (Mèo vàng)** + **Huy hiệu tên màu xanh ngọc** + mở thêm ô chứa Kho hàng.
- **Lv.4**: Mở Skill bị động **Tinh thông Bùa (+1.5s thời lượng bùa)** + mở khóa **Emote ăn mừng**.
- **Lv.5**: Mở nhân vật **`ao-dai-woman` (Nữ sinh áo dài)** + mở khóa **Vệt sáng bánh xe (Trail)** trong Kho.
- **Lv.6**: Mở nhân vật **`cow` (Bò vàng)** + Skill bị động **Giảm 40% thời gian choáng va chạm**.
- **Lv.7**: Mở nhân vật **`buffalo` (Trâu đen)** + **Khung tên Ánh Kim**.
- **Lv.8**: Mở nhân vật **`scholar` (Thầy đồ)** + Skill bị động **Mở rộng Balo tối đa**.
- **Lv.10**: Danh hiệu **"Sứ giả Cố Đô"** + hiệu ứng pháo hoa riêng khi di chuyển / ăn mừng.

---

## 4. Hệ thống Skill nhân vật

Chia rõ 2 tầng để **không thêm quá 1–2 nút bấm** trên điện thoại:

1. **Skill Bị động (Passive — theo Level tài khoản)**:
   - Tự kích hoạt, hiển thị gọn trong bảng Thông tin cấp độ: tăng tầm nhặt, tăng thời gian hiệu lực bùa, giảm choáng giao thông, tăng sức chứa Kho.
2. **Skill Chủ động (Active — theo Nhân vật, phím `Q` / nút phụ trên mobile)**:
   - *Học sinh nam / nữ*: **Nước rút sân trường** — tăng +25% tốc độ trong 3s (cooldown 20s).
   - *Cún con / Mèo vàng*: **Đánh hơi báu vật** — chỉ mũi tên hướng về Ngọc Di Sản / Bùa hiếm gần nhất trong 8s (cooldown 18s).
   - *Nữ sinh áo dài*: **Gió Nón Lá** — tăng +15% tốc độ cho bản thân & người chơi đứng gần trong bán kính 8m suốt 4s (cooldown 25s).
   - *Bò / Trâu*: **Vững bước** — miễn nhiễm đẩy lùi/giảm tốc khi va quẹt nhẹ trong 4s (cooldown 25s).
   - *Thầy đồ*: **Định tâm** — tạo lá chắn chặn 1 lần va chạm giao thông trong 6s (cooldown 30s).

> **Quy tắc cân bằng Online**: Trong chế độ **Đuổi Bắt (`tag-chase`)**, dùng bộ thông số chuẩn của chế độ để tránh Level cao lấn át người chơi mới; ưu tiên giữ nguyên **Danh hiệu, Huy hiệu, Ngoại trang & Emote**.

---

## 5. Hệ thống Kho hàng (Inventory & Quick Slots)

1. **Kho tổng (lưu theo tài khoản trên Server)**:
   - **Tab Tiêu hao**: Bùa tốc độ (`+10%..+100%`), *Cà phê muối* (giải choáng), *Khiên Nón Lá* (chặn va chạm), *Pháo hoa Huế* (bắn hiệu ứng).
   - **Tab Ngoại trang & Xe**: Mẫu xe đạp cổ/xe du lịch, màu nón/khăn, vệt sáng bánh xe (`trail`), khung danh hiệu.
   - **Tab Cửa hàng Di sản**: Đổi **Xu Di Sản** nhặt được lấy vật phẩm tiêu hao hoặc ngoại trang (giá vừa phải, không hút máu, không pay-to-win).
2. **Thanh dùng nhanh (HUD 4 ô — phím `1–4`)**:
   - Giữ đúng 4 ô góc dưới như hiện tại; người chơi có thể chọn 4 vật phẩm tiêu hao từ Kho để gắn vào 4 phím này trước khi dạo phố.
