# Kế hoạch Chi tiết Giai đoạn 11 — Hệ thống NPC Bán hàng, Kho đồ, Trang bị & Thanh Phím tắt Bùa (`1–4`)

Tài liệu này là bản thiết kế kỹ thuật cho **Giai đoạn 11** của hệ thống Action RPG Khám phá Huế, được xây dựng dựa trên kiến trúc chuẩn RPG hiện đại và khớp trực tiếp với các module hiện có (`AccountStore`, `Room.js`, `combat.js`, `statsCatalog.js`, `CharmController.js`, `monstersCatalog.js`).

> **Trạng thái**: Đã lên kế hoạch chi tiết — **chưa triển khai code**. Tuân thủ các ràng buộc tại [RPG_BALANCE_RULES.md](../RPG_BALANCE_RULES.md) và [RPG_DATA_AND_STORAGE.md](RPG_DATA_AND_STORAGE.md).

---

## 1. Mục tiêu Cốt lõi của Giai đoạn 11

1. **Hệ thống Kho đồ Nhân vật (Shared Bag / Inventory)**: Lưu trữ bền vững trong SQLite Durable Object tất cả vật phẩm người chơi nhặt, mua hoặc đánh rơi: **Bùa Hồi Máu**, **Bùa Tốc Độ** (chuyển từ cơ chế nhặt tạm hiện tại sang kho đồ bền vững), **Trang bị RPG** và **Chiến lợi phẩm**.
2. **Hệ thống Trang bị Nhân vật (5 Ô Trang bị RPG)**: Mỗi nhân vật (`avatarId`) có bộ trang bị riêng gồm **Nón/Mũ, Áo/Giáp, Vũ khí/Pháp bảo, Giày/Bàn đạp, Phụ kiện/Ngọc bội**, cộng trực tiếp vào 6 chỉ số (`HP`, `ATK`, `DEF`, `AGI`, `CRIT_RATE`, `CRIT_DMG`, `SKILL_PWR`) thông qua cùng một công thức chuẩn tại `statsCatalog.js`.
3. **Thanh Phím tắt Dùng nhanh (`1–4`)**: Nâng cấp thanh `#charm-bar` hiện tại thành thanh Quick-Use 4 ô tùy biến (`1`, `2`, `3`, `4`), cho phép gắn tự do **Bùa Hồi Máu** và **Bùa Tốc Độ** từ Kho đồ để sử dụng tức thì trên PC và Mobile.
4. **Hệ thống NPC Bán hàng & Thu mua tại các Khu vực Huế**: Đặt các NPC thương nhân tại các điểm an toàn ven vỉa hè/công viên ở các bản đồ đang hoạt động (`quoc-hoc`, `truong-tien`, `nguyen-chi-dieu`, `quang-trung`), hỗ trợ **Mua bằng Xu Di Sản** và **Bán Chiến lợi phẩm / Đồ dư** thu về Xu.
5. **Hệ thống Xác suất Rơi đồ từ Quái & Boss (`Loot Drops`)**: Quái thường và Boss khổng lồ có bảng tỉ lệ rơi đồ server-authoritative (Personal Loot theo đóng góp sát thương) gồm Bùa Hồi Máu, Bùa Tốc Độ, Chiến lợi phẩm bán Xu và Trang bị Hiếm / Truyền thuyết.

---

## 2. Tham khảo Cấu trúc Game RPG & Nguyên tắc Kiến trúc

Áp dụng mô hình **Shared Account Bag + Per-Character Equipment Loadout** (tương tự *Guild Wars 2 / Diablo / Genshin Impact*):

| Thành phần | Phạm vi Lưu trữ | Lý do Thiết kế |
| --- | --- | --- |
| **Ví `Xu Di Sản` & `Kho đồ (Balo)`** | Dùng chung toàn tài khoản (`account_inventory`) | Người chơi sở hữu nhiều nhân vật (`boy`, `cat`, `buffalo`, `scholar`...) không bị tách rời tài nguyên hay mất đồ nhặt được khi đổi nhân vật. |
| **Trang bị đang mặc (`equippedGear`)** | Riêng theo từng nhân vật (`avatarId`) | Mỗi nhân vật có Level riêng, vai trò lớp khác nhau (Hạng nặng / Tiên phong / Nhanh nhẹn / Chiến thuật) nên cần bộ trang bị tối ưu riêng. |
| **Thanh Dùng nhanh (`quickSlots[1..4]`)** | Riêng theo từng nhân vật (`avatarId`) | Cho phép mỗi nhân vật cài sẵn tổ hợp Bùa Hồi Máu + Bùa Tốc Độ phù hợp lối chơi (VD: Mèo gắn nhiều Bùa Hồi Máu, Trâu gắn thêm Bùa Tốc Độ). |
| **Toàn bộ giao dịch, rơi đồ, hồi máu** | **Server-Authoritative (`Room.js` + `AccountStore`)** | Chống chỉnh sửa số lượng, chống nhân đôi đồ/Xu khi mua bán hoặc ngắt kết nối, đồng bộ tức thời xuống SQLite. |

### Quy tắc Tương thích Chế độ Chơi & Cân bằng (`RPG_BALANCE_RULES.md`)
- **Công thức chỉ số Trang bị**: Tách rõ **thưởng cộng thẳng (`flat`)** và **phần trăm cùng nhóm (`pct`)**; cộng các phần trăm cùng nhóm trước khi nhân vào chỉ số nền, tuyệt đối không nhân nối tiếp từng món để tránh lạm phát chỉ số.
- **Giữ bản sắc 4 Lớp Nhân vật**: Trang bị không xóa nhòa khác biệt lớp; giữ nguyên trần `CRIT_RATE` (`1–85%`), `CRIT_DMG` (`120–400%`) và trần tăng tốc chạy từ `AGI` (`tối đa 16%`).
- **Cân bằng Bùa Hồi Máu trong PvP 1v1**: Trong trận PvP cược Xu, Bùa Hồi Máu bị giới hạn **tối đa 2 lần sử dụng/trận**, hiệu lực hồi còn **65%** so với PvE và dùng hồi chiêu riêng để tránh kéo dài trận đấu vô hạn. Không được dùng Bùa Hồi Máu khi đang bị **Choáng KO (`koUntil > now`)**.
- **Cân bằng Bùa Tốc Độ trong Đuổi Bắt (`tag-chase`)**: Bùa Tốc Độ nhặt hoặc mua vẫn giữ nguyên trong Kho đồ; khi vào chế độ `tag-chase` sẽ tuân theo công tắc/hệ số cân bằng của chế độ (`charmsEnabled` / giới hạn số lần mỗi hiệp) mà không làm mất vật phẩm trong kho.

---

## 3. Danh mục Vật phẩm Chuẩn (`src/core/progression/itemsCatalog.js`)

Tất cả vật phẩm được định nghĩa tập trung trong `itemsCatalog.js`, phân làm **4 nhóm**:

### 3.1. Nhóm Bùa Hồi Máu (`category: "healing_charm"`)

| Mã vật phẩm (`itemId`) | Tên hiển thị | Phẩm chất | Hiệu quả PvE | Hồi chiêu | Stack tối đa | Giá mua NPC | Giá bán lại |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `heal-lotus-s` | Trà Sen Hồi Sinh | Thường | Hồi `22%` HP tối đa (tối thiểu `150`) | `10s` | `99` | `12 Xu` | `4 Xu` |
| `heal-lotus-m` | Bùa Sen Ngọc Huế | Hiếm | Hồi `40%` HP tối đa (tối thiểu `350`) | `12s` | `99` | `28 Xu` | `9 Xu` |
| `heal-royal-l` | Ngự Dược Thái Y Viện | Sử thi | Hồi `65%` HP tối đa (tối thiểu `700`) + giải làm chậm | `15s` | `99` | `60 Xu` | `20 Xu` |
| `heal-elixir-xl` | Linh Đan Cố Đô | Truyền thuyết | Hồi `100%` HP + hồi `+15` Nộ | `20s` | `50` | `130 Xu` | `45 Xu` |

### 3.2. Nhóm Bùa Tốc Độ (`category: "speed_charm"`) — Hợp nhất từ `speedCharms.js`

Chuyển toàn bộ 4 tier tốc độ hiện tại (`10`, `20`, `30`, `100`) từ kho tạm trên RAM/local sang kho bền vững:

| Mã vật phẩm (`itemId`) | Ánh xạ Tier cũ | Tên hiển thị | Hiệu ứng | Stack tối đa | Nguồn nhận | Giá mua NPC | Giá bán lại |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `speed-10` | `"10"` | Bùa Gió Nhẹ (`+10%`) | `+10%` tốc độ di chuyển trong `6.0s` | `99` | Nhặt trên map, NPC, Quái | `10 Xu` | `3 Xu` |
| `speed-20` | `"20"` | Bùa Lướt Gió (`+20%`) | `+20%` tốc độ di chuyển trong `6.0s` | `99` | Nhặt trên map, NPC, Quái | `22 Xu` | `7 Xu` |
| `speed-30` | `"30"` | Bùa Tia Chớp (`+30%`) | `+30%` tốc độ di chuyển trong `6.0s` | `99` | Nhặt trên map, NPC, Quái/Boss | `45 Xu` | `15 Xu` |
| `speed-100` | `"100"` | Bùa Siêu Tốc (`+100%`) | `+100%` tốc độ di chuyển trong `5.5s` | `99` | Hiếm trên map, NPC, Boss | `110 Xu` | `35 Xu` |

> **Di trú mượt mà**: Khi tài khoản hoặc phiên cũ có `charmInventory: { "10": n1, "20": n2, "30": n3, "100": n4 }`, hệ thống tự động cộng/quy đổi sang `speed-10`, `speed-20`, `speed-30`, `speed-100` trong `account_inventory` ở lần đồng bộ đầu tiên, đảm bảo không mất bùa đã nhặt.

### 3.3. Nhóm Trang bị Nhân vật (`category: "equipment"`) — 5 Ô Mặc

Mỗi nhân vật có **5 ô trang bị (`GEAR_SLOTS`)**:
1. `head` — **Nón / Mũ**: ưu tiên `DEF`, `HP` (ví dụ: *Nón Lá Thường* `Lv.1`, *Mão Thư Sinh* `Lv.5`, *Mũ Đồng Bảo Hộ* `Lv.10`, *Mũ Chiến Tượng Cổ* `Lv.15` drop Boss).
2. `armor` — **Áo / Giáp**: ưu tiên `HP`, `DEF` (ví dụ: *Áo Vải Di Sản* `Lv.1`, *Áo Dài Lụa Đỏ* `Lv.6`, *Giáp Da Trâu Rừng* `Lv.11`, *Thiết Giáp Thủ Lĩnh* `Lv.15` drop Boss).
3. `weapon` — **Vũ khí / Pháp bảo**: ưu tiên `ATK`, `CRIT_RATE`, `SKILL_PWR` (ví dụ: *Nhành Trúc Khởi Đầu* `Lv.1`, *Quạt Giấy Trường Tiền* `Lv.5`, *Bút Lông Nghiên Ngọc* `Lv.9`, *Sừng Đồng Cuồng Nộ* `Lv.12`, *Trảo Hoàng Kim* `Lv.16` drop Boss).
4. `boots` — **Giày / Bàn đạp**: ưu tiên `AGI`, `CRIT_RATE` (ví dụ: *Giày Vải Dạo Phố* `Lv.1`, *Giày Gió Sông Hương* `Lv.6`, *Hài Lướt Bóng Đêm* `Lv.12`).
5. `accessory` — **Phụ kiện / Ngọc bội**: ưu tiên `CRIT_DMG`, `SKILL_PWR`, `HP%` (ví dụ: *Chuông Đồng May Mắn* `Lv.3`, *Ngọc Bội Hoa Sen* `Lv.8`, *Linh Ấn Kỳ Đài* `Lv.14`, *Ngà Voi Hộ Mệnh* `Lv.18` drop Boss).

**Quy tắc Trang bị**:
- Kiểm tra **`character.level >= item.minLevel`** và **`allowedClasses`** (một số món dùng chung toàn bộ 8 nhân vật; một số món cao cấp tối ưu cho nhóm *Hạng nặng / Tiên phong / Nhanh nhẹn / Chiến thuật*).
- **Chặn đổi đồ khi đang giao tranh**: Không cho mặc/tháo trang bị khi đang trong trận PvP, đang bị choáng KO hoặc vừa giao tranh trong `5 giây` gần nhất (tái sử dụng kiểm tra tương tự bảng Kỹ năng).
- **Đồng bộ Ngoại trang nhẹ (Visual)**: Trang bị cấp Hiếm trở lên ở ô `weapon` hoặc `head` có thể ánh xạ tag hiển thị phụ trợ trên `RemotePlayers` (tùy chọn nâng cấp từng bước mà không phá khung Chibi 8 nhân vật).

### 3.4. Nhóm Chiến lợi phẩm / Vật phẩm Thu mua (`category: "loot_material"`)

Rớt từ Quái thường & Boss, dùng để **bán cho NPC Thu mua** đổi lấy `Xu Di Sản`:

| Mã vật phẩm | Tên vật phẩm | Nguồn rơi chính | Giá bán cho NPC |
| --- | --- | --- | --- |
| `loot-cat-claw` | Vuốt Mèo Hoang | Mèo hoang, Mèo đen | `8 Xu` |
| `loot-dog-fang` | Nanh Chó Rừng | Chó thả rông, Chó đen, Chó sói | `14 Xu` |
| `loot-buffalo-horn` | Sừng Trâu Đồng | Trâu (quái thường Lv.9) | `24 Xu` |
| `loot-cow-emblem` | Chuông Vàng Bò Điên | Boss Bò Vàng Cuồng Nộ | `55 Xu` |
| `loot-tiger-pelt` | Vằn Hổ Sơn Lâm | Boss Hổ Vằn Chúa Sơn Lâm | `70 Xu` |
| `loot-iron-crest` | Giáp Sừng Thiết Trâu | Boss Trâu Thủ Lĩnh Thiết Giáp | `85 Xu` |
| `loot-lion-mane` | Bờm Sư Tử Hoàng Kim | Boss Sư Tử Hoàng Kim | `105 Xu` |
| `loot-ancient-tusk` | Mảnh Ngà Chiến Tượng | Boss Voi Chiến Cổ Đại | `135 Xu` |

---

## 4. Hệ thống NPC Bán hàng & Thu mua theo Bản đồ Huế

### 4.1. Vị trí Đặt NPC (Ngoài Lòng đường, Gần Khu An toàn)

Tái sử dụng phong cách dựng sạp/nhân vật 3D từ `SnackVendors.js` + `NpcFace.js`, kiểm tra tránh hoàn toàn lòng đường xe chạy (`carriagewayWithin` / `roads`) và tường công trình (`combatBuildings`):

| `npcId` | Tên NPC & Cửa tiệm | Khu vực (`region`) | Vị trí định hướng | Mặt hàng Chuyên bán |
| --- | --- | --- | --- | --- |
| `npc-quoc-hoc` | **Bà Tư · Quán Di Sản Quốc Học** | `quoc-hoc` | Vỉa hè rộng công viên đối diện cổng Quốc Học / bờ sông Lê Lợi | Bùa Hồi Máu nhỏ/vừa, Bùa Tốc Độ 10–30%, Trang bị khởi đầu (`Lv.1–8`), **Thu mua tất cả đồ** |
| `npc-truong-tien` | **Ông Bảy · Tiệm Rèn Tràng Tiền** | `truong-tien` | Khoảng sân tiếp cận đầu cầu phía Nam (gần lối vào cầu) | Trang bị Trung & Cao cấp (`Lv.8–18`), Bùa Hồi Máu lớn, Bùa Siêu Tốc `+100%`, **Thu mua đồ Boss** |
| `npc-dong-da` | **Cô Ba · Tạp Hóa Ngã 6** | `nguyen-chi-dieu` | Vỉa hè rộng trục Lý Thường Kiệt / gần nút Ngã 6 | Đủ 4 loại Bùa Tốc Độ, Bùa Hồi Máu, Trang bị Nhanh nhẹn & Chiến thuật, **Thu mua tất cả** |
| `npc-quang-trung` | **Lão Sư · Dược Đường Nguyễn Huệ** | `quang-trung` | Khoảng sân trước tuyến Quang Trung / Nguyễn Huệ | Ngự Dược & Linh Đan Hồi Máu, Phụ kiện Ngọc Bội, Trang bị Phòng thủ/Hạng nặng, **Thu mua tất cả** |

### 4.2. Cơ chế Tương tác NPC (PC & Mobile)
- **Đánh dấu trên Minimap**: Mỗi NPC có biểu tượng riêng (`🏪`) trên `#minimap` để người chơi dễ tìm thấy khi cần mua bùa hoặc bán chiến lợi phẩm.
- **Tương tác tại chỗ (`[G]` trên PC / nút chạm trên Mobile)**:
  - Khi người chơi đứng trong bán kính `<= 4.2m` quanh NPC (không ở trạng thái lái thuyền/cafe/snack hoặc đang combat/PvP), hiển thị thẻ gợi ý `#npc-shop-prompt`: *"Nói chuyện với [Tên NPC] — Mua Bùa & Bán Chiến lợi phẩm [G]"*.
  - *Lưu ý xung đột phím*: **Không dùng phím `E`** để mở NPC vì phím `E` đã dành cho **Kỹ năng 2 (`Q/E/R/F`)**. Thống nhất dùng phím **`G`** (hoặc click vào thẻ gợi ý / chạm nút trên Mobile).
- **Tính năng Bán nhanh (Quick Sell)**: Trong tab Bán hàng của NPC, có nút **"Bán tất cả Chiến lợi phẩm (+X Xu)"** để người chơi thanh lý toàn bộ vật phẩm nhóm `loot_material` chỉ với 1 chạm, đồng thời vẫn cho chọn bán lẻ từng món Trang bị dư không dùng.

---

## 5. Thanh Phím tắt Dùng nhanh (`1–4`) & Hợp nhất Bùa

Nâng cấp `#charm-bar` (hiện đang khóa cứng 4 tier tốc độ) thành **Thanh Dùng nhanh 4 ô (`#quick-bar`, phím `1`, `2`, `3`, `4`)**:

1. **Tùy biến Ô Phím tắt (`quickSlots: [slot1, slot2, slot3, slot4]`)**:
   - Mỗi ô có thể gắn **bất kỳ vật phẩm tiêu hao nào** (`healing_charm` hoặc `speed_charm`), không trùng nhau.
   - **Cấu hình mặc định khi khởi tạo**:
     - Phím `1`: `heal-lotus-s` (Bùa Hồi Máu đầu tiên — hoặc tự nhận diện bình hồi máu nếu có)
     - Phím `2`: `speed-10` (Bùa Gió Nhẹ `+10%`)
     - Phím `3`: `speed-20` (Bùa Lướt Gió `+20%`)
     - Phím `4`: `speed-30` (Bùa Tia Chớp `+30%`)
   - Người chơi mở **Balo (`[B]` / nút `🎒 Balo`)** để đổi ô `1–4` bất cứ lúc nào (ví dụ gắn `heal-royal-l` vào phím `1`, `speed-100` vào phím `4`).
2. **Thao tác & Phản hồi Trực quan**:
   - **PC**: Nhấn phím **`1`, `2`, `3`, `4`** (khi không mở modal nhập liệu) hoặc click trực tiếp vào ô.
   - **Mobile**: Giữ bố trí 4 nút nhỏ gọn trên cụm điều khiển góc dưới phải/trên vòng kỹ năng (`touch-layout.css`), bảo đảm không đè lên nút **Đánh**, **Né**, **Nhảy** hay **4 nút Kỹ năng vòng cung**.
   - **Hiển thị từng ô**:
     - Badge số lượng tồn kho (`qty`) cập nhật realtime; làm mờ khi `qty === 0`.
     - Ô Bùa Hồi Máu hiển thị vòng SVG đếm ngược hồi chiêu (`10–20s`) và nháy hiệu ứng xanh ngọc + chữ nổi `+XXX HP` trên đầu nhân vật khi sử dụng.
     - Ô Bùa Tốc Độ hiển thị vòng SVG thời gian hiệu lực (`5.5–6s`) kèm `#boost-banner` và hiệu ứng gió chạy (`speed-vignette`).

---

## 6. Bảng Xác suất Rơi đồ Quái & Boss (`Loot Tables`)

Xử lý hoàn toàn trên **Server (`server/combat.js`)** trong callback `onDefeated(mob, rewards)` sau khi `computeMonsterRewards` xác định danh sách người đóng góp hợp lệ:

### 6.1. Cơ chế Personal Loot (Không Tranh Cướp)
- Mỗi người chơi tham gia hạ quái đạt điều kiện tối thiểu (`damage >= 1` với quái thường; `damageShare >= 5%` hoặc tối thiểu `150` sát thương với Boss) sẽ được Server **roll độc lập** bảng rơi đồ riêng và cộng thẳng vào `account_inventory` của người đó.
- Kèm theo thông điệp `loot_drop` gửi về client để hiện **Loot Toast** (*"+1 Bùa Sen Ngọc · +1 Nanh Chó Rừng"*) và hiệu ứng lấp lánh tại vị trí quái ngã xuống.

### 6.2. Tỉ lệ Rơi dự kiến theo Cấp Quái (`monstersCatalog.js`)

| Nhóm Quái / Boss | Chiến lợi phẩm (`loot_material`) | Bùa Hồi Máu (`healing_charm`) | Bùa Tốc Độ (`speed_charm`) | Trang bị (`equipment`) |
| --- | --- | --- | --- | --- |
| **Mèo hoang / Mèo đen** *(Lv.2–3)* | `40%` (`loot-cat-claw`) | `18%` (`heal-lotus-s`) | `12%` (`speed-10`) | `3%` (Thường Lv.1–5) |
| **Chó thả rông / Chó đen** *(Lv.4–5)* | `45%` (`loot-dog-fang`) | `22%` (`heal-lotus-s`) | `14%` (`speed-10` / `20`) | `4%` (Thường/Hiếm Lv.3–6) |
| **Chó sói / Trâu thường** *(Lv.7–9)* | `55%` (`loot-dog-fang` / `loot-buffalo-horn`) | `26%` (`heal-lotus-s` hoặc `heal-lotus-m`) | `16%` (`speed-20` / `30`) | `7%` (Hiếm Lv.5–9) |
| **Boss Bò Vàng / Boss Hổ Vằn** *(Lv.10–12)* | `100%` (1–2 món Boss tương ứng) | `85%` (`heal-lotus-m` ×1–2 hoặc `heal-royal-l` ×1) | `65%` (`speed-30` ×1 hoặc `speed-100` `20%`) | `40%` (Trang bị Hiếm/Sử thi theo chủ đề Boss) |
| **Boss Trâu Thiết Giáp / Sư Tử** *(Lv.14–16)* | `100%` (1–2 món Boss tương ứng) | `90%` (`heal-royal-l` ×1–2) | `75%` (`speed-30` / `speed-100` `35%`) | `52%` (Trang bị Sử thi/Truyền thuyết theo chủ đề Boss) |
| **Boss Voi Chiến Cổ Đại** *(Lv.18)* | `100%` (2 món `loot-ancient-tusk`) | `100%` (`heal-royal-l` ×2 + `35%` thêm `heal-elixir-xl`) | `85%` (`speed-100` `50%`) | `65%` (Trang bị Truyền thuyết độc quyền Boss) |

---

## 7. Thiết kế Dữ liệu, SQLite, API & WebSocket

### 7.1. Mở rộng Schema SQLite (`server/progression/AccountStore.js`)

Tái sử dụng bảng `account_inventory` sẵn có và bổ sung tối thiểu schema cho trang bị theo nhân vật + quickSlots:

```sql
-- Tái sử dụng bảng có sẵn cho toàn bộ vật phẩm dùng chung (bùa, trang bị sở hữu, chiến lợi phẩm)
-- (account_id, item_id, qty, unlocked, updated_at)

-- Thêm bảng lưu 5 ô trang bị đang mặc riêng cho từng nhân vật
CREATE TABLE IF NOT EXISTS account_character_gear (
  account_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  slot TEXT NOT NULL,           -- 'head' | 'armor' | 'weapon' | 'boots' | 'accessory'
  item_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, avatar_id, slot)
);

-- Bổ sung cột quick_slots_json vào account_characters (Migration ADD COLUMN an toàn)
ALTER TABLE account_characters ADD COLUMN quick_slots_json TEXT NOT NULL DEFAULT '[]';
```

> **Lưu ý an toàn SQLite**: Mọi câu truy vấn sử dụng **prepared statements có tham số**; thao tác mua/bán/rơi đồ/dùng bùa chạy trong `_withAccountLock(accountId, ...)` và **transaction nguyên tử (`BEGIN / COMMIT`)** để không bao giờ bị trừ Xu mà không nhận đồ hoặc ngược lại.

### 7.2. HTTP API Mở rộng (`server/progression/accountApi.js`)

Tất cả endpoint yêu cầu `Authorization: Bearer <sessionToken>`, kiểm tra `sessionHooks?.flushAccountProfile?.(accountId)` trước khi thao tác và đồng bộ ngược lại `Room` đang kết nối:

- `GET /api/account/me` → bổ sung trả về `inventory` (map/list chuẩn hóa các item đang có `qty > 0`), `equippedGearByAvatar` (hoặc `gear` của các nhân vật), `quickSlotsByAvatar`.
- `POST /api/account/shop/buy` → `{ npcId, itemId, qty }`
  - Kiểm tra `npcId` hợp lệ, `itemId` nằm trong danh sách bán của NPC đó, `1 <= qty <= 50`.
  - Kiểm tra `coins >= buyPrice * qty` và không vượt `maxStack` (`99`).
  - Trừ `coins`, tăng `qty` trong `account_inventory`, cập nhật trạng thái trong `Room` nếu đang online, trả `{ ok, coins, inventory }`.
- `POST /api/account/shop/sell` → `{ npcId, itemId, qty }` *(hoặc `mode: "quick-sell-loot"` để bán toàn bộ `loot_material`)*
  - Kiểm tra sở hữu đủ số lượng chưa bị khóa đang mặc trên các nhân vật (số lượng tối thiểu cần giữ = số nhân vật đang mặc `itemId` đó, hoặc yêu cầu tháo trước).
  - Cộng `sellPrice * qty` vào `coins`, trừ `qty` trong `account_inventory`.
- `POST /api/account/equipment/equip` → `{ avatarId, slot, itemId }` *(truyền `itemId: null` để tháo)*
  - Kiểm tra không đang giao tranh (`inCombat` / PvP đang diễn ra).
  - Kiểm tra sở hữu `itemId` trong `account_inventory` (`qty >= 1`), đúng `slot`, đạt `character.level >= minLevel`, phù hợp `allowedClasses`.
  - Lưu vào `account_character_gear`, tính lại `stats` qua `computeCharacterStats`, cập nhật ngay `Room` và `sendStatsSync`.
- `POST /api/account/quick-slots` → `{ avatarId, slots: [itemId1, itemId2, itemId3, itemId4] }`
  - Kiểm tra mỗi `itemId` thuộc nhóm tiêu hao (`healing_charm` hoặc `speed_charm`), không trùng lặp trong 4 ô. Lưu vào `account_characters.quick_slots_json`.

### 7.3. Giao thức WebSocket (`server/Room.js`)

- **Client → Server**:
  - `use_quick_item`: `{ slotIndex (0..3) | itemId }` *(giữ tương thích ngược cho `use_charm` bằng cách map `tier` → `speed-<tier>`)*.
  - `npc_shop_open` *(tùy chọn ghi nhận trạng thái đang mua bán để tránh quái/PvP quấy nhiễu ngắn nếu cần, không bắt buộc khóa chuyển động)*.
- **Server → Client**:
  - `inventory_sync`: `{ coins, inventory, equippedGear, quickSlots, reason }`.
  - `quick_item_ack`: `{ rejected, reason, slotIndex, itemId, category, qtyAfter, hp, maxHp, healAmount, boostTier, remainingMs, cooldownUntil, inventory }`.
  - `loot_drop`: `{ monsterId, monsterName, isBoss, x, y, z, drops: [{ itemId, name, rarity, category, qty }] }`.

---

## 8. Thứ tự Triển khai An toàn & Cổng Kiểm thử

Chia làm **4 bước nhỏ (11A → 11D)** để dễ rà soát và giữ ổn định bản game sau từng bước:

1. **Giai đoạn 11A — Catalogs & Công thức Chỉ số (`itemsCatalog.js`, `statsCatalog.js`, `monstersCatalog.js`)**:
   - Tạo `src/core/progression/itemsCatalog.js` và `src/core/progression/npcShopCatalog.js`.
   - Mở rộng `computeCharacterStats` trong `src/core/progression/statsCatalog.js` nhận `equippedGear` theo đúng quy tắc cộng phẳng / cộng dồn phần trăm tại `RPG_BALANCE_RULES.md`.
   - Bổ sung bảng `lootTable` vào `monstersCatalog.js` + hàm helper roll `rollMonsterLoot(spec, rng)`.
   - **Kiểm thử 11A**: Unit test kiểm tra mọi item hợp lệ, không NaN, không phá ngưỡng trần chỉ số ở Lv.1–99, bảng cân bằng DPS/HP khi mặc full đồ vẫn bảo toàn vai trò 4 lớp.
2. **Giai đoạn 11B — Lưu trữ, API Kinh tế & Logic Server (`AccountStore.js`, `accountApi.js`, `Room.js`, `combat.js`)**:
   - Nâng cấp `MemoryAccountStore` & `SqliteAccountStore` với `account_character_gear`, `quick_slots_json`, di trú `speedCharms` cũ, mua/bán nguyên tử và trang bị.
   - Tích hợp `use_quick_item` (Hồi máu + Tốc độ + giới hạn PvP/KO) và `loot_drop` vào `Room.js` + `server/combat.js`.
   - **Kiểm thử 11B**: Unit & integration test mua thiếu Xu, bán quá số lượng/đồ đang mặc, không nhân đôi khi gọi đồng thời, hồi máu khi KO bị từ chối, giới hạn 2 bình hồi máu trong PvP, loot boss chia đúng người đóng góp.
3. **Giai đoạn 11C — Thế giới NPC 3D, Thanh `1–4` & Giao diện Balo/Cửa hàng**:
   - Xây dựng `NpcMerchantController.js` đặt 4 NPC tại `quoc-hoc`, `truong-tien`, `nguyen-chi-dieu`, `quang-trung` (đánh dấu trên minimap, gợi ý phím `[G]`).
   - Xây dựng `InventoryShopUI.js` (nút `🎒 Balo [B]`, 3 tab: *Trang bị & Chỉ số*, *Kho đồ & Gắn phím 1–4*, *Cửa hàng NPC*).
   - Nâng cấp `CharmController.js` + `GameView.js` + `src/main.js` hợp nhất `#charm-bar` thành thanh dùng nhanh `1–4` hỗ trợ cả Bùa Hồi Máu và Bùa Tốc Độ, thêm `Loot Toast` khi nhặt đồ từ quái/Boss.
4. **Giai đoạn 11D — Kiểm thử Toàn diện & Playtest**:
   - Chạy `npm test`, `npm run build` và bundle Worker.
   - Playtest trực tiếp trên trình duyệt (Desktop + Mobile ngang): đánh quái/boss nhặt bùa + nguyên liệu → tới NPC bán chiến lợi phẩm lấy Xu → mua Bùa Hồi Máu & Trang bị → mặc trang bị kiểm tra tăng chỉ số → gắn phím `1–4` dùng hồi máu & tốc độ → tải lại trang xác nhận dữ liệu lưu đủ 100%.
