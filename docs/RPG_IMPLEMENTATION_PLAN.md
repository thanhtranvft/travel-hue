# Kế hoạch Triển khai Từng Giai đoạn (An toàn & Không lỗi hệ thống)

Mỗi giai đoạn dưới đây được thiết kế **độc lập, phạm vi rõ ràng, có thể kiểm thử và deploy ngay sau khi xong từng bước**, bảo đảm giữ ổn định bản game đang chạy và không làm gãy luồng tài khoản, chế độ Dạo phố hay Đuổi Bắt (`tag-chase`).

---

## Nguyên tắc bảo đảm không lỗi hệ thống qua từng giai đoạn

1. **Tương thích ngược & Migration an toàn**: Dữ liệu tài khoản cũ (`level`, `exp`, `coins`, `skills`) tự động chuyển tiếp mượt sang mô hình mới khi khởi động/đăng nhập; toàn bộ bộ test hiện có phải tiếp tục pass ở mọi giai đoạn.
2. **Server là nguồn chân lý (Server-Authoritative)**: Mọi chỉ số chiến đấu, lượng máu (HP), công thức sát thương/chí mạng, né tránh (`i-frames`), hồi chiêu kỹ năng, AI quái/Boss và tiền cược PvP (`Xu`) đều do server kiểm soát và xác thực.
3. **Cổng kiểm tra bắt buộc sau mỗi giai đoạn**:
   - Chạy unit & integration tests (`npm test`).
   - Kiểm tra biên dịch (`npm run build`) và bundle Cloudflare Worker (`esbuild`).
   - Playtest thực tế trên PC và Mobile trước khi bước sang giai đoạn kế tiếp.

---

## Các giai đoạn nền tảng đã hoàn thành

- **Giai đoạn 1 *(Đã xong)* — Tài khoản nhẹ, Mã 10 ký tự & Lưu SQLite Durable Object**: `restoreCode`, `AccountStore` (SQLite DO + Memory), API `/guest`, `/restore`, `/me` và cơ chế Dirty-Flush.
- **Giai đoạn 2 *(Đã xong)* — Giao diện Trang chủ 2 bước**: Luồng Trang 1 (Đăng ký/Khôi phục) → Trang 2 (Sảnh chọn nhân vật & map), lưu phiên tự động đăng nhập.
- **Giai đoạn 3 *(Đã xong)* — Hệ thống Nhặt Ngọc Di Sản, Lên Level & Mở khóa Nhân vật**: Bảng cấu hình EXP, Ngọc Hoa Sen / Đèn Lồng / Ấn Vàng, thưởng EXP từ Sông Hương / Địa danh / Đuổi Bắt.
- **Giai đoạn 4 *(Đã xong)* — Hệ thống Kỹ năng Nhân vật nền tảng**: Bộ 4 kỹ năng cho 8 nhân vật, thanh Nộ `0–100`, nâng cấp Rank 1–5 bằng Xu, đồng bộ FX qua phòng Online và cân bằng riêng cho Đuổi Bắt.

---

## Giai đoạn 5 *(Đã xong)* — Level riêng từng Nhân vật, Chuyển đổi Dữ liệu & Mở khóa bằng Level hoặc Xu

**Mục tiêu**: Chuyển Level/EXP từ cấp tài khoản sang **cày riêng cho từng nhân vật**, nâng mốc yêu cầu mở khóa nhân vật mới, đồng thời hỗ trợ mở khóa sớm bằng **Xu Di Sản** dùng chung.

- **Công việc**:
  1. **Lưu Level & EXP theo từng nhân vật (`account_characters`)**:
     - Mỗi cặp `(account_id, avatar_id)` có `level`, `exp`, `unlocked`, `unlocked_via` riêng.
     - **Migration dữ liệu cũ**: Khi chuyển đổi, giữ nguyên `level` và `exp` hiện có của tài khoản cho **nhân vật chính đang được chọn** (`selected_avatar`); 7 nhân vật còn lại khởi đầu ở `Lv.1 / 0 EXP`.
     - **Ví Xu dùng chung**: `coins` (`Xu Di Sản`) giữ nguyên ở cấp tài khoản để tiện tích lũy, nâng cấp kỹ năng, mở khóa nhân vật và cược PvP.
  2. **Nâng mốc mở khóa & Cơ chế Mở khóa Kép (Level hoặc Xu)**:
     - Điều chỉnh lộ trình mốc Level mở khóa mới (ví dụ: `boy` / `girl` Lv.1; `dog` Lv.3; `cat` Lv.5; `ao-dai-woman` Lv.7; `cow` Lv.10; `buffalo` Lv.12; `scholar` Lv.15).
     - Nhân vật tự động mở khóa khi **bất kỳ nhân vật đang sở hữu nào đạt đủ mốc Level**, HOẶC người chơi có thể bấm **Mở khóa sớm bằng Xu** bất kỳ lúc nào (API `POST /api/account/unlock-avatar`).
  3. **Cập nhật UI & Đồng bộ**:
     - Trang 2 (Sảnh nhân vật) hiển thị `Lv.X` riêng của từng nhân vật, thanh EXP của nhân vật đang chọn và nút đôi *"Đạt Lv.Y hoặc Mở sớm Z Xu"*.
     - HUD góc trái cập nhật `Level / EXP` theo nhân vật đang điều khiển; `Room.js` cộng EXP từ Ngọc/Hoạt động vào đúng nhân vật đang chơi.
- **Kiểm chứng Giai đoạn 5**:
  - Test migration: tài khoản cũ Lv.5 đang chọn `boy` sau migration `boy` vẫn Lv.5, `girl`/`dog` là Lv.1.
  - Test đổi nhân vật giữ nguyên `Xu` nhưng đổi `Level/EXP` hiển thị đúng.
  - Test mua mở khóa sớm bằng Xu (trừ Xu chính xác, chặn khi thiếu Xu).

---

## Giai đoạn 6 *(Đã xong)* — Thanh Máu (HP), 6 Chỉ số RPG & Đường Tăng trưởng theo Lớp Nhân vật

**Mục tiêu**: Biến mỗi nhân vật thành một thực thể chiến đấu thực thụ với thanh **HP**, **6 chỉ số RPG** và **4 đường tăng trưởng khác biệt theo lớp**.

- **Công việc**:
  1. **Hệ thống 6 chỉ số cốt lõi**:
     - `HP` (Máu tối đa & hồi phục dần ngoài giao tranh), `ATK` (Tấn công), `DEF` (Phòng thủ), `AGI` (Nhanh nhẹn — tốc độ ra đòn, tốc độ chạy nhẹ & giảm hồi chiêu né), `CRIT_RATE` (Tỉ lệ chí mạng %), `CRIT_DMG` (Hệ số sát thương chí mạng %).
  2. **4 Nhóm Tăng trưởng theo Lớp Nhân vật**:
     - **Nhóm Sức mạnh / Đấu sĩ hạng nặng (`buffalo`, `cow`)**: `HP` và `ATK` cơ bản & tăng mỗi cấp rất cao, nhưng `DEF` và `AGI` tăng thấp (trâu máu, đánh rất đau nhưng xoay trở chậm).
     - **Nhóm Phòng thủ / Tiên phong (`boy`, `ao-dai-woman`)**: `DEF` và `HP` tăng vững vàng, `ATK` và `AGI` ở mức trung bình ổn định (trụ giao tranh bền bỉ).
     - **Nhóm Nhanh nhẹn / Chí mạng (`cat`, `dog`)**: `AGI`, `CRIT_RATE`, `CRIT_DMG` và `ATK` cao (ra đòn nhanh, hay nổ chí mạng), nhưng `DEF` và `HP` mỏng (cần lướt né chuẩn).
     - **Nhóm Chiến thuật / Bùng nổ kỹ năng (`girl`, `scholar`)**: Chỉ số `ATK` & `CRIT_DMG` cân đối, cường hóa sát thương/hiệu ứng kỹ năng và khống chế.
  3. **Công thức chiến đấu & Hồi sinh PvE**:
     - Giảm thương theo giáp: `damage = rawDamage * (100 / (100 + DEF))`, nhân thêm `CRIT_DMG` nếu trúng `CRIT_RATE`.
     - Hiển thị thanh **HP** trên HUD người chơi, thanh HP mini trên đầu nhân vật khi bị thương và bảng **Chi tiết Chỉ số** trong thẻ nhân vật.
     - Khi HP về `0` ngoài PvP: nhân vật choáng ngất `5 giây` rồi tự hồi sinh an toàn ở điểm gần nhất với `100% HP` (không mất Xu hay EXP).
- **Kiểm chứng Giai đoạn 6**:
  - Test cùng ở Lv.10: `buffalo` có HP/ATK vượt trội nhưng DEF/AGI thấp hơn `boy`; `cat` có CRIT_RATE/AGI cao nhất nhưng DEF thấp nhất.
  - Test công thức sát thương, chí mạng và hồi sinh PvE đồng bộ qua WebSocket.

---

## Giai đoạn 7 *(Đã xong — 06/12/2026)* — Cử động Tấn công, Lướt Né 3D & Điều khiển Chiến đấu (`Chuột phải / J`, `Shift`)

**Rà soát chuẩn bị ngày 05/12/2026:** xem [RPG_STAGE7_REVIEW.md](RPG_STAGE7_REVIEW.md). Chưa triển khai. Đề xuất tách 7A logic/server, 7B input/animation, 7C FX/bia tập; giải quyết xung đột click kéo camera và Shift chạy nhanh, chưa cho đánh người chơi/NPC công cộng. Tham số chi tiết và phạm vi nghiệm thu tại tài liệu này là bản bổ sung cho mô tả ban đầu bên dưới.

**Kết quả triển khai ngày 06/12/2026:** đã hoàn thành phạm vi 7A–7C được duyệt. Xem [bàn giao giai đoạn 7](RPG_STAGE7_HANDOFF.md) cho cách chạy, kiểm chứng và giới hạn. Phần “rà soát chuẩn bị” trên là lịch sử trước triển khai. Chưa mở quái/Boss hoặc PvP công cộng.

**Mục tiêu**: Nâng cấp cử động 3D sống động cho 8 nhân vật khi chiến đấu: **đánh thường 3 nhịp**, **lướt nhảy né đòn (`i-frames`)**, phản hồi trúng đòn và hiệu ứng sát thương.

- **Công việc**:
  1. **Animation Chiến đấu 3D (`ChibiCharacters` + `TouringBike`)**:
     - Thêm các stance chiến đấu (`attack1`, `attack2`, `attack3`, `dodge`, `hit`, `ko`): vung tay/gậy (`scholar`), húc sừng (`cow`/`buffalo`), vồ/cào (`cat`/`dog`), tung đòn/quạt tay (`boy`/`girl`/`ao-dai-woman`).
     - Động tác **Lướt né (`dodge`)**: vọt nhanh theo hướng di chuyển kèm tư thế lướt/nhảy né, vệt bóng mờ & bụi đất.
     - Phản ứng trúng đòn: chớp sáng, giật lùi nhẹ (`knockback`), hiện số sát thương & chữ **`CHÍ MẠNG!`** bay lên trên màn hình 3D.
  2. **Hệ thống Điều khiển PC & Mobile**:
     - **PC**: **Click chuột phải** (trên canvas 3D) hoặc phím **`J`** để đánh thường; chuột trái kéo camera như hiện tại (nếu đang đi xe đạp sẽ tự xuống xe để vào thế đánh); phím **`Shift`** kích hoạt Lướt né tức thì (`i-frames ~0.35s`, cooldown giảm dần theo `AGI`; giữ tiếp `Shift` sau khi né sẽ nối sang chạy nhanh).
     - **Mobile**: Bố trí cụm nút bên phải gồm nút **Đánh** cỡ lớn, nút **Né** và nút **Nhảy** gọn dưới ngón cái.
  3. **Xác thực trên Server (`Room.js`)**:
     - Kiểm tra cooldown đòn đánh theo `AGI`, vùng quét hình nón trước mặt (`range` + `arc`), và cửa sổ bất tử `i-frames` khi né tránh.
- **Kiểm chứng Giai đoạn 7**:
  - Test `Shift` né đúng khung `i-frames` sẽ né được đòn đánh và hiện chữ `NÉ!`.
  - Test spam click/J không vượt tốc độ đánh tối đa cho phép theo chỉ số `AGI`.

---

## Giai đoạn 8 — Quái Thả rông (`Chó`, `Mèo`) & Boss Khổng lồ (`Bò`, `Trâu`) theo từng Map

**Mục tiêu**: Đưa hệ sinh thái chiến đấu PvE vào mọi bản đồ Huế với **đàn chó/mèo thả rông** và **Boss Bò/Trâu khổng lồ** để người chơi săn EXP, Xu và thử thách né đòn.

- **Công việc**:
  1. **Bộ Sinh & AI Quái trên Server**:
     - Tái sử dụng hệ thống tọa độ đường đi & công trình để đặt điểm spawn quái ở **công viên, vỉa hè rộng, bãi cỏ bờ sông và sân trong** — tuyệt đối tránh lòng đường xe chạy và tường nhà.
     - **Quái thường (`Mèo hoang`, `Chó thả rông`)**: Di chuyển tuần tra theo nhóm nhỏ, tự động truy đuổi & tấn công khi bị đánh hoặc lại quá gần; rớt EXP nhân vật, Xu Di Sản và Nộ khi bị hạ, tự hồi sinh sau 20–35s.
     - **Boss Bản đồ (`Bò Vàng Khổng Lồ`, `Trâu Thủ Lĩnh`)**: Kích thước khổng lồ (`~2.3x–2.6x`), có hào quang riêng, thanh **HP Boss** ghim đầu màn hình khi lại gần, và **đòn đánh có vùng cảnh báo đỏ trên mặt đất (`telegraph` 1.1–1.4s)** (húc lao thẳng, giậm đất AoE) để người chơi dùng `Shift` né tránh.
  2. **Chia thưởng Công bằng & Đồ họa 3D**:
     - Xây dựng mesh 3D riêng cho quái/Boss dựa trên nền Chibi (kích thước lớn hơn, sừng/vệt chiến binh, thanh HP nổi, vòng cảnh báo đỏ phát sáng).
     - Khi Boss bị hạ, mọi người chơi có đóng góp sát thương trong trận đều nhận EXP & Xu thưởng tương xứng.
- **Kiểm chứng Giai đoạn 8**:
  - Test quái không bao giờ spawn kẹt trong công trình hay chắn giữa làn ô tô.
  - Test Boss telegraph đúng thời gian và người né bằng `Shift` không mất máu.

---

## Giai đoạn 9 — Bộ 8–10 Kỹ năng mỗi Nhân vật & Chọn 4 Ô Ra Trận (`Q / E / R / F`)

Tài liệu thiết kế bổ sung: [Quy tắc mở khóa và nâng cấp kỹ năng theo level](RPG_STAGE9_SKILL_RULES.md). Chỉ phục vụ giai đoạn 9, chưa áp dụng vào gameplay. Gồm mốc bậc kỹ năng nền Lv.1/10/20/30/40, lộ trình kỹ năng mở muộn, bảo toàn dữ liệu cũ và điểm cần chốt về nội tại so với 4 nút kích hoạt.

**Mục tiêu**: Mở rộng chiều sâu chiến thuật: mỗi nhân vật sở hữu **8–10 kỹ năng riêng** theo cấp độ nhưng chỉ được chọn **4 kỹ năng** mang vào chiến đấu.

- **Công việc**:
  1. **Mở rộng `skillsCatalog.js` lên 8–10 Kỹ năng / Nhân vật**:
     - Chia nhóm rõ ràng: *Kỹ năng Bị động/Nội tại*, *Chiêu Tấn công/Diện rộng*, *Chiêu Cơ động/Phòng ngự*, *Chiêu Khống chế/Hỗ trợ*, và *Tuyệt kỹ Nộ* (tối đa 1 Tuyệt kỹ Nộ trong bộ 4 ô ra trận).
     - Kỹ năng mở khóa dần theo **Level của từng nhân vật** và nâng cấp Rank 1–5 bằng `Xu`.
  2. **Bộ Chọn 4 Ô Ra Trận (`Q / E / R / F`)**:
     - Nâng cấp bảng Kỹ năng thành **Kho Kỹ năng Lớp (8–10 skill) + 4 Ô Ra Trận (`Q`, `E`, `R`, `F`)**, tự gán sẵn 4 chiêu mặc định cho người mới.
     - Cập nhật cụm điều khiển: PC dùng **`Q / E / R / F`**, Mobile dùng **vòng cung 4 nút skill**.
     - **Điều chỉnh phím Đuổi Bắt (`tag-chase`)**: Đổi phím dùng *Cà Phê Muối* từ `F` sang **`C`** (cạnh `Z / X`) để phím `F` hoàn toàn dành cho Kỹ năng thứ 4.
  3. **Hiệu ứng 3D & Sát thương Kỹ năng**:
     - Bổ sung FX và hitbox máy chủ cho từng chiêu mới (lướt chém, húc văng, khiên phản đòn, buff tốc/chí mạng, gọi mưa hoa/ấn ký...).
- **Kiểm chứng Giai đoạn 9**:
  - Test lưu/nạp đúng 4 slot `Q/E/R/F` riêng cho từng nhân vật trong SQLite.
  - Test không thể dùng kỹ năng chưa mở khóa hoặc chưa gắn vào 4 ô ra trận.

---

## Giai đoạn 10 — Đấu PvP 1v1 Gần nhau & Đặt cược Xu Di Sản

**Mục tiêu**: Cho phép 2 người chơi gặp nhau trên bản đồ gửi lời thách đấu **PvP 1v1**, đặt cược **Xu Di Sản** và phân thắng bại công bằng.

- **Công việc**:
  1. **Luồng Thách đấu & Tạm giữ Cược (Server Escrow)**:
     - Khi 2 người chơi chế độ Dạo phố đứng gần nhau (cùng không bận hoạt động/du thuyền), hiện nút gợi ý **`Thách đấu PvP`** mở hộp chọn mức cược (`Giao hữu 0 Xu`, `20 Xu`, `50 Xu`, `100 Xu`).
     - Gửi lời mời tới đối thủ (`Chấp nhận` / `Từ chối`, tự hủy sau 15s).
     - Ngay khi đối thủ **Chấp nhận**, server kiểm tra số dư cả 2 bên và **tạm giữ (escrow) tiền cược** trước khi đếm ngược `3 → 2 → 1`.
  2. **Vòng đấu PvP 1v1 Trực tiếp**:
     - Tạo **vòng ranh giới PvP phát sáng** quanh 2 đấu thủ; cả 2 dùng toàn bộ đòn đánh thường, lướt né `Shift` và 4 kỹ năng `Q/E/R/F` để hạ HP đối thủ về `0`.
     - Hiển thị HUD đối kháng đôi (HP & Tên hai đấu thủ) trên màn hình.
  3. **Xử lý Kết thúc & Chống Gian lận**:
     - Người thắng nhận toàn bộ tổng tiền cược trong escrow + thông báo chiến thắng.
     - Nếu 1 người rời vòng quá lâu, ngắt kết nối hoặc đầu hàng → xử thua và trao cược cho người còn lại; nếu cả 2 ngã xuống cùng lúc hoặc hết giờ → hoàn trả đủ Xu cho cả 2.
- **Kiểm chứng Giai đoạn 10**:
  - Test không thể nhận cược nếu số Xu thực tế ít hơn mức cược.
  - Test trường hợp ngắt kết nối giữa trận PvP không bị nhân đôi Xu hay kẹt tiền trong escrow.

---

## Giai đoạn 11 *(Đã lên kế hoạch — Chờ duyệt triển khai)* — NPC Bán hàng, Kho đồ, Trang bị, Thanh Phím tắt (`1–4`) & Rớt đồ Quái/Boss

Tài liệu thiết kế chi tiết: [Kế hoạch Giai đoạn 11 — NPC, Kho đồ, Trang bị & Bùa dùng nhanh](RPG_STAGE11_SHOP_INVENTORY_PLAN.md).

**Mục tiêu**: Hoàn thiện vòng lặp kinh tế & trang bị chuẩn Action RPG: đánh quái/Boss rớt vật phẩm → bán chiến lợi phẩm tại **NPC bán hàng** theo từng khu vực Huế → mua **Bùa Hồi Máu**, **Bùa Tốc Độ**, **Trang bị 5 ô** → gắn **thanh phím tắt `1–4`** dùng nhanh khi chiến đấu và di chuyển.

- **Công việc**:
  1. **Kho đồ Bền vững & Hợp nhất Bùa Tốc Độ (`account_inventory`)**:
     - Lưu bền vững toàn bộ vật phẩm trong SQLite: **Bùa Hồi Máu** (4 cấp + giải làm chậm/hồi Nộ ở cấp cao), **Bùa Tốc Độ** (`10% / 20% / 30% / 100%` chuyển từ kho tạm trên map sang kho đồ chung), **Trang bị** và **Chiến lợi phẩm**.
     - Giữ cân bằng riêng khi vào Đuổi Bắt (`tag-chase`) và giới hạn dùng Bùa Hồi Máu trong PvP 1v1 (tối đa 2 lần/trận, hiệu lực 65%, cấm dùng khi đang KO).
  2. **Trang bị Nhân vật 5 Ô (`head`, `armor`, `weapon`, `boots`, `accessory`)**:
     - Lưu bộ đồ đang mặc riêng cho từng nhân vật (`account_character_gear`), kiểm tra cấp độ/lớp nhân vật và khóa đổi đồ khi đang giao tranh.
     - Tích hợp chỉ số trang bị vào hàm chuẩn `computeCharacterStats` (`statsCatalog.js`) tuân thủ công thức cộng phẳng / cộng tổng phần trăm tại `RPG_BALANCE_RULES.md`.
  3. **Hệ thống NPC Bán hàng & Thu mua theo Quận Huế**:
     - Đặt 4 NPC sạp hàng tại vùng an toàn ngoài lòng đường ở `quoc-hoc`, `truong-tien`, `nguyen-chi-dieu`, `quang-trung`; hiển thị trên minimap, tương tác phím `[G]` hoặc nút chạm Mobile.
     - Hỗ trợ mua vật phẩm theo từng NPC và bán nhanh toàn bộ chiến lợi phẩm / đồ dư để kiếm `Xu Di Sản` (xử lý nguyên tử trên server).
  4. **Thanh Phím tắt Dùng nhanh (`1–4`) & Rớt đồ Quái/Boss (`Personal Loot`)**:
     - Nâng cấp `#charm-bar` thành thanh `1–4` tùy biến tự do cho **Bùa Hồi Máu** và **Bùa Tốc Độ** (kèm vòng cooldown/duration và cụm chạm Mobile).
     - Bổ sung bảng xác suất rơi đồ cho quái thường và Boss trong `server/combat.js` + `monstersCatalog.js`, chia Personal Loot công bằng cho người đóng góp và thông báo `Loot Toast`.
- **Kiểm chứng Giai đoạn 11**:
  - Test giao dịch NPC nguyên tử (chống âm Xu, chống bán đồ đang mặc, chống nhân đôi).
  - Test `computeCharacterStats` khi mặc full trang bị không tạo `NaN` hay phá vỡ vai trò 4 lớp.
  - Test giới hạn hồi máu khi KO/PvP, hợp nhất bùa tốc độ cũ không mất dữ liệu, và playtest luồng nhặt/mua/bán/mặc/dùng phím `1–4` trên PC & Mobile.

