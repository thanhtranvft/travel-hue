# Kế hoạch Triển khai Từng Giai đoạn (An toàn & Không lỗi hệ thống)

Mỗi giai đoạn dưới đây được thiết kế **độc lập, phạm vi nhỏ, có thể kiểm thử và deploy ngay sau khi xong từng bước**, bảo đảm không ảnh hưởng đến bản game đang chạy trên Cloudflare Workers (`https://travel-hue.thanhtran-470.workers.dev`) hay bộ kiểm thử hiện có (`npm test`).

---

## Nguyên tắc bảo đảm không lỗi hệ thống qua từng giai đoạn

1. **Backward-Compatible 100%**: Các field mới (`sessionToken`, `profile`, `progression`) luôn là tùy chọn; toàn bộ 228 test hiện tại (`online.test.js`, `session-persistence.test.js`, `tag-chase-mode.test.js`, …) phải tiếp tục pass ở mọi giai đoạn.
2. **Feature Flag kiểm soát từng phần**: Có thể bật/tắt `progressionEnabled` trong `online-config.json` hoặc từng module để rollback trong 1 dòng nếu phát hiện bất thường.
3. **Cổng kiểm tra bắt buộc sau mỗi giai đoạn**:
   - `npm run test:online` (kiểm thử server, worker, tài khoản, đồng bộ).
   - `npm test` (toàn bộ bộ test).
   - `npm run build` + kiểm tra bundle Worker bằng `esbuild` (dung lượng gzip luôn dưới ngưỡng Free Plan).

---

## Giai đoạn 1 — Tài khoản nhẹ, Mã 10 ký tự & Lưu SQLite Durable Object
**Mục tiêu**: Người chơi có tài khoản lưu tên + `Level 1 / 0 EXP` + mã khôi phục 10 ký tự, đồng bộ bền vững trong SQLite Durable Object và Node local mà chưa đụng tới gameplay trên bản đồ.

- **Công việc**:
  1. Tạo `server/progression/restoreCode.js`: sinh mã 10 ký tự an toàn (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`), chuẩn hóa đầu vào, hash tra cứu (`SHA-256`) và rate limiter chống dò mã.
  2. Tạo `server/progression/AccountStore.js`: interface lưu trữ + 2 implementation:
     - `SqliteAccountStore` dùng `ctx.storage.sql` trong Cloudflare Durable Object (`worker/roomController.js`).
     - `MemoryAccountStore` (tùy chọn lưu JSON file nhẹ) cho Node server & unit tests.
  3. Bổ sung 3 endpoint HTTP an toàn: `POST /api/account/guest`, `POST /api/account/restore`, `GET /api/account/me` trên cả `worker/roomController.js` và `server/index.js` (kèm CORS đúng chuẩn `isAllowedOrigin`).
  4. Tạo cơ chế **Dirty-Flush 20s + Lưu tức thì khi ngắt kết nối/cập nhật quan trọng**.
- **Kiểm chứng Giai đoạn 1**:
  - Test tạo tài khoản → nhận mã 10 ký tự → restart `HueOnlineRoomController` (hoặc tạo instance mới cùng SQL mock) → nhập mã 10 ký tự khôi phục đúng `account` & `level`.
  - Test rate limit khi nhập sai mã quá 5 lần.
  - Xác nhận toàn bộ 228 test cũ vẫn pass.

---

## Giai đoạn 2 — Giao diện Trang chủ 2 bước (Login/Restore → Sảnh Chọn Nhân vật & Map)
**Mục tiêu**: Tách mượt luồng Trang 1 (chỉ hiện lần đầu hoặc khi đổi tài khoản) và Trang 2 (chọn nhân vật theo Level + xem/chép mã 10 ký tự + chọn map), giữ người chơi cũ vào thẳng Trang 2.

- **Công việc**:
  1. Tạo module client `src/core/network/accountClient.js`: lưu `sessionToken` trong `localStorage`, gọi `/api/account/me`, `/guest`, `/restore`, tự fallback an toàn nếu chạy tĩnh không có API.
  2. Cập nhật `src/ui/SessionUI.js` & `src/ui/session.css`:
     - **Trang 1**: Nhập tên chơi ngay / Tab nhập mã khôi phục 10 ký tự.
     - **Trang 2**: Hiển thị Badge tài khoản (`Tên · Lv.X · thanh EXP`), nút hiện/sao chép mã 10 ký tự, nút `Đổi tài khoản`, lưới chọn nhân vật (hỗ trợ trạng thái khóa/mở khóa theo `minLevel` — ở Giai đoạn 2 có thể đặt mặc định mở hoặc khóa thử nghiệm theo cấu hình), chọn xe/đi bộ và map.
  3. Hiển thị thêm **Badge Level nhỏ gọn** trên HUD góc trái trong game (`src/main.js`).
- **Kiểm chứng Giai đoạn 2**:
  - Người dùng mới: qua Trang 1 → Trang 2 → vào map mượt (2 cú bấm).
  - F5 tải lại trang: vào thẳng Trang 2 hoặc khôi phục phiên đang chơi mà không phải gõ lại tên/mã.
  - Responsive tốt trên cả desktop và màn hình ngang mobile.

---

## Giai đoạn 3 — Hệ thống Nhặt điểm EXP, Lên Level & Mở khóa Nhân vật
**Mục tiêu**: Thêm điểm EXP trên bản đồ + thưởng EXP từ hoạt động có sẵn để người chơi cày lên Level thật và mở khóa nhân vật dần theo cấp.

- **Công việc**:
  1. Tạo bảng cấu hình `src/data/progression-config.json`: công thức EXP mỗi Level, danh sách mốc mở khóa nhân vật (`minLevel`), danh hiệu và thông số Ngọc Di Sản.
  2. Tạo `src/core/world/expOrbs.js` & `src/core/world/ExpOrbController.js`:
     - Sinh **Ngọc Di Sản** dọc đường đi (tái sử dụng thuật toán an toàn đường đi từ `speedCharms.js`, không đặt giữa lòng đường xe đông hay trong tường nhà).
     - Hiệu ứng thu nhặt gọn nhẹ (InstancedMesh / pool để không rớt FPS trên mobile).
  3. Tích hợp xác thực nhặt EXP + cộng EXP từ Sông Hương (`river_reward`), Đuổi Bắt (`tag-chase`) và ghé địa danh lần đầu vào `server/Room.js`.
  4. Đồng bộ sự kiện `progression` qua WebSocket (`OnlineClient`/`OnlineSession`), phát toast chúc mừng lên Level trên HUD (`LevelUpToast`), và kích hoạt khóa/mở nhân vật thật trên Trang 2.
- **Kiểm chứng Giai đoạn 3**:
  - Server từ chối nhặt điểm ở khoảng cách quá xa hoặc nhặt lặp cooldown.
  - Lên Level kích hoạt lưu SQLite ngay lập tức; đổi sang thiết bị/trình duyệt khác nhập mã 10 ký tự thấy đúng Level và nhân vật vừa mở khóa.
  - Đảm bảo FPS mobile không giảm (giới hạn số lượng mesh & draw call).

---

## Giai đoạn 4 — Hệ thống Skill Nhân vật (Bị động + 1 Skill Chủ động)
**Mục tiêu**: Mỗi nhân vật có 1 Skill chủ động riêng (cùng Skill bị động theo Level) giúp việc lựa chọn nhân vật mang ý nghĩa chiến thuật rõ rệt.

- **Công việc**:
  1. Tạo `src/core/progression/skillsCatalog.js`: định nghĩa thông số Skill bị động theo Level (tầm nhặt, thời lượng bùa, giảm choáng) và Skill chủ động cho từng nhân vật (hiệu ứng, thời lượng, cooldown).
  2. Server (`server/Room.js`): kiểm tra cooldown Skill chủ động (`use_skill`), áp dụng buff hợp lệ (ví dụ buff tốc độ ngắn, khiên chống choáng, chia sẻ buff quanh 8m) và gửi trạng thái hiệu ứng cho người chơi khác nhìn thấy (`skill_fx`).
  3. Client (`GamePresenter.js` + HUD + TouchControls):
     - Gắn phím `Q` (PC) và 1 nút tròn có vòng đếm cooldown cạnh nút `NHẢY` (Mobile).
     - Skill *Đánh hơi báu vật* của Cún/Mèo vẽ mũi tên định hướng nhẹ tới Ngọc Di Sản gần nhất.
  4. Tách quy tắc cân bằng: trong phòng `tag-chase`, tắt buff tốc độ/hút từ Level để giữ công bằng giữa người mới và người chơi cũ.
- **Kiểm chứng Giai đoạn 4**:
  - Test cooldown trên server (spam bấm phím `Q` liên tục không kích hoạt trước khi hồi xong).
  - Kiểm tra HUD mobile không bị che khuất nút nhảy/cần lái.

---

## Giai đoạn 5 — Hệ thống Kho hàng, Cửa hàng Di sản & Thanh Dùng nhanh
**Mục tiêu**: Hoàn thiện Kho hàng gắn với tài khoản (tiêu hao + ngoại trang + đổi Xu Di Sản) và đồng bộ 4 ô dùng nhanh ra bản đồ.

- **Công việc**:
  1. Tạo `src/core/progression/itemsCatalog.js`: danh sách vật phẩm tiêu hao (*Bùa gió*, *Cà phê muối*, *Khiên Nón Lá*, *Pháo hoa Huế*) và ngoại trang (*Vệt sáng bánh xe*, *Khung tên màu*, *Mẫu xe đặc biệt*).
  2. Server (`server/Room.js` + `AccountStore`):
     - API/WS `buy_item` (trừ Xu hợp lệ, chống số âm/race condition), `equip_item` (gắn vào `equipped_json` hoặc 4 ô phím `1–4`), `consume_item` (trừ số lượng khi dùng trong map và đồng bộ vào `account_inventory`).
  3. Giao diện **Kho hàng / Cửa hàng** dạng modal gọn đẹp mở từ Trang 2 hoặc nút `Balo` ở Sảnh nghỉ (không mở giữa lúc đang chạy xe ngoài đường để tránh che tầm nhìn).
  4. Hiển thị ngoại trang trang bị (Vệt sáng bánh xe, Huy hiệu Level, Khung tên) cho cả bản thân và người chơi Online xung quanh (`RemotePlayers.js` & `RiderIdentity.js`).
- **Kiểm chứng Giai đoạn 5**:
  - Test không thể mua quá số Xu hiện có hoặc dùng vật phẩm khi `qty === 0`.
  - Test đồng bộ ngoại trang giữa 2 người chơi cùng phòng trên Cloudflare Workers.
  - Kiểm tra dung lượng bundle cuối cùng trên Cloudflare Workers vẫn an toàn dưới giới hạn.

---

## 6. Thứ tự ưu tiên đề xuất

Nếu triển khai ngay, nên đi tuần tự **Giai đoạn 1 → Giai đoạn 2 → Giai đoạn 3** để người chơi sớm có **Mã 10 ký tự + Giao diện 2 bước + Nhặt EXP lên Level** hoàn chỉnh rồi mới mở tiếp **Giai đoạn 4 (Skill)** và **Giai đoạn 5 (Kho hàng)**. Sau mỗi giai đoạn đều chạy đầy đủ test và deploy thử lên Cloudflare để xác nhận ổn định tuyệt đối trước khi sang giai đoạn sau.
