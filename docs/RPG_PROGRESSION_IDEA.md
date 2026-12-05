# Ý tưởng Hệ thống RPG, Chiến đấu & Phát triển Nhân vật — Cún con đi dạo Huế

Tài liệu này mô tả thiết kế tổng thể của hệ thống **Action RPG & Tương tác Cộng đồng** trong thế giới 3D Huế: phát triển **Level riêng cho từng nhân vật**, hệ thống **HP & 6 chỉ số chiến đấu**, **quái thả rông và Boss khổng lồ**, **8–10 kỹ năng chọn 4 ô ra trận** và **PvP 1v1 đặt cược Xu Di Sản**.

---

## 1. Nguyên tắc thiết kế cốt lõi

1. **Vào game nhanh gọn (Zero-Friction Entry)**:
   - Người chơi mới chỉ cần nhập **Tên hiển thị** và bấm **Tiếp tục** để nhận **Mã khôi phục 10 ký tự** và lưu phiên tự động trên trình duyệt.
2. **Level riêng từng Nhân vật, Ví Xu dùng chung toàn Tài khoản**:
   - Mỗi trong 8 nhân vật (`boy`, `girl`, `dog`, `cat`, `cow`, `buffalo`, `scholar`, `ao-dai-woman`) phải được **trực tiếp chơi và cày cấp riêng** để tăng Level và chỉ số sức mạnh.
   - Tài khoản cũ được **giữ nguyên Level/EXP cho nhân vật chính đang chọn**; các nhân vật khác bắt đầu từ **Lv.1**.
   - **Xu Di Sản (`Coins`)** và kho vật phẩm là tài sản chung của tài khoản, dùng để nâng cấp kỹ năng, mở khóa sớm nhân vật hoặc đặt cược PvP.
3. **Mở khóa nhân vật theo Mốc Level hoặc Mua sớm bằng Xu**:
   - Đạt mốc Level yêu cầu trên bất kỳ nhân vật nào đang có sẽ tự động mở khóa nhân vật mới ở mốc đó; người chơi cũng có thể dùng **Xu Di Sản** để mở khóa sớm nhân vật yêu thích.
4. **Server là nguồn chân lý (Server-Authoritative)**:
   - Toàn bộ EXP, HP, sát thương, chí mạng, thời gian bất tử khi né (`i-frames`), AI quái/Boss, hồi chiêu kỹ năng và tiền cược PvP đều do server tính toán và xác thực.

---

## 2. Hệ thống Máu (HP), 6 Chỉ số & 4 Nhóm Tăng trưởng

Mỗi nhân vật có thanh **HP** và **6 chỉ số RPG** tăng dần theo Level riêng:

| Chỉ số | Vai trò trong chiến đấu |
| --- | --- |
| **HP (Máu)** | Lượng máu tối đa; tự hồi dần khi đứng ngoài giao tranh. Về 0 trong PvE sẽ choáng 5s và hồi sinh gần đó. |
| **ATK (Tấn công)** | Sát thương nền cho đòn đánh thường và các kỹ năng gây sát thương. |
| **DEF (Phòng thủ)** | Giảm sát thương nhận vào theo công thức tiệm cận (`100 / (100 + DEF)`). |
| **AGI (Nhanh nhẹn)** | Tăng nhịp ra đòn đánh thường, tốc độ lướt linh hoạt và giảm nhẹ thời gian hồi chiêu né tránh. |
| **CRIT_RATE (Tỉ lệ chí mạng)** | Xác suất đòn đánh thường hoặc kỹ năng nổ chí mạng (%). |
| **CRIT_DMG (Sát thương chí mạng)** | Hệ số nhân sát thương khi nổ chí mạng (ví dụ `150%` → `210%`). |

### Bốn tuyến tăng trưởng đặc trưng theo Nhân vật

- **Tuyến Sức mạnh / Đấu sĩ hạng nặng (`buffalo` Trâu đen, `cow` Bò vàng)**:
  - **Thế mạnh**: `HP` và `ATK` cơ bản lẫn tốc độ tăng mỗi Level cực cao.
  - **Điểm yếu**: `DEF` và `AGI` thấp — chịu đòn bằng lượng máu khổng lồ, đánh chậm mà nặng ký.
- **Tuyến Phòng thủ / Tiên phong cân bằng (`boy` Học sinh nam, `ao-dai-woman` Nữ sinh áo dài)**:
  - **Thế mạnh**: `DEF` và `HP` tăng đều, `ATK` và `AGI` cân bằng ổn định.
  - **Phong cách**: Dễ làm quen, đứng vững trong các pha giao tranh đông quái hoặc Boss.
- **Tuyến Nhanh nhẹn / Sát thủ Chí mạng (`cat` Mèo vàng, `dog` Chú chó con)**:
  - **Thế mạnh**: `AGI`, `CRIT_RATE`, `CRIT_DMG` và `ATK` tăng mạnh; đánh liên hoàn cực nhanh, né đòn thường xuyên.
  - **Điểm yếu**: `DEF` và `HP` mỏng — dễ gục nếu dính trọn đòn Boss mà không lướt né kịp.
- **Tuyến Chiến thuật / Bùng nổ Kỹ năng (`girl` Học sinh nữ, `scholar` Thầy đồ)**:
  - **Thế mạnh**: Khuếch đại sát thương/hiệu ứng kỹ năng, `CRIT_DMG` và khả năng khống chế/hỗ trợ đồng đội hiệu quả.

---

## 3. Điều khiển Chiến đấu & Cử động 3D

- **Đánh thường (`Click chuột trái` hoặc phím `J` / nút Đánh Mobile)**:
  - Thực hiện chuỗi đánh 3 nhịp có cử động 3D riêng cho từng nhân vật (vung gậy gỗ, húc sừng, vồ cào, tung đòn/quạt tay), vệt sáng chém và đẩy lùi nhẹ. Đang đi xe đạp sẽ tự xuống xe để vào tư thế chiến đấu.
- **Lướt nhảy né đòn (`Shift` / nút Né Mobile)**:
  - Nhấn `Shift` lập tức thực hiện cú lướt nhảy né đòn về phía trước (hoặc hướng di chuyển) với **cửa sổ bất tử ngắn (`i-frames ~0.35s`)** để tránh vòng nguy hiểm của Boss và đòn đánh PvP. Giữ tiếp `Shift` sau khi lướt sẽ tự chuyển sang chạy nhanh.
- **4 Kỹ năng ra trận (`Q / E / R / F` trên PC, vòng cung 4 nút trên Mobile)**:
  - Gắn từ kho 8–10 kỹ năng của nhân vật; trong chế độ Đuổi Bắt (`tag-chase`), phím *Cà Phê Muối* dùng **`C`** để tránh trùng phím kỹ năng `F`.

---

## 4. Quái Thả rông, Boss Bản đồ & Nguồn nhận EXP / Xu

Các điểm xuất hiện quái được neo ở **công viên, bờ sông, vỉa hè rộng và bãi cỏ** (tách khỏi làn xe ô tô/xe máy và công trình):

| Hoạt động / Mục tiêu | Thưởng EXP (Nhân vật) | Thưởng Xu Di Sản | Đặc điểm & Cơ chế |
| --- | --- | --- | --- |
| **Mèo hoang / Chó thả rông** | `+18 ~ +38 EXP` | `+4 ~ +9 Xu` | Đi theo cụm nhỏ, phản kích khi bị đánh; phù hợp cày cấp đầu & giữa. |
| **Boss Bò Vàng / Trâu Thủ Lĩnh** | `+120 ~ +260 EXP` | `+30 ~ +70 Xu` | Thân hình khổng lồ (`~2.5x`), có chiêu **cảnh báo vùng đỏ** trên mặt đất, thanh HP Boss ghim đầu màn hình, chia thưởng theo đóng góp. |
| **Ngọc Di Sản** *(Hoa sen, Đèn lồng, Ấn vàng)* | `+10 / +25 / +60 EXP` | `+2 / +5 / +15 Xu` | Hồi liên tục dọc đường dạo, giúp người chơi mới hoặc đi dạo nhẹ nhàng vẫn lên cấp. |
| **Địa danh, Sông Hương & Đuổi Bắt** | `+15 ~ +120 EXP` | `+5 ~ +40 Xu` | Cộng EXP trực tiếp vào nhân vật đang chọn. |

---

## 5. Bộ 8–10 Kỹ năng & Lựa chọn 4 Ô Ra Trận

- Mỗi nhân vật có **8–10 kỹ năng** đặc trưng cho lớp của mình (bao gồm Bị động cường hóa chỉ số, Chiêu đánh diện rộng, Chiêu áp sát/lá chắn, Chiêu khống chế và Tuyệt kỹ Nộ).
- Kỹ năng mở khóa theo **Level của chính nhân vật đó** và nâng cấp **Rank 1–5** bằng `Xu`.
- Trước hoặc ngoài lúc giao tranh, người chơi chọn **tối đa 4 kỹ năng** đưa vào các phím **`Q - E - R - F`** (giới hạn tối đa 1 Tuyệt kỹ Nộ trong bộ 4 ô).

---

## 6. Giao đấu PvP 1v1 Đặt cược Xu Di Sản

1. **Thách đấu gần nhau**: Tiến lại gần một người chơi khác ở chế độ Dạo phố và chọn **`Thách đấu PvP`**, kèm chọn mức cược (`0 / 20 / 50 / 100 Xu`).
2. **Tạm giữ cược an toàn (Escrow)**: Khi đối thủ chấp nhận, server khóa số Xu cược của cả 2 vào quỹ tạm giữ và dựng **vòng ranh giới PvP phát sáng** quanh 2 người.
3. **Đấu trí & Nhận thưởng**: Sau `3..2..1`, hai bên giao chiến bằng đòn đánh thường, né `Shift` và 4 kỹ năng `Q/E/R/F`. Người đưa HP đối thủ về `0` thắng toàn bộ tiền cược; thoát trận hoặc rời vòng quá hạn bị xử thua, hòa hoặc hết giờ được hoàn trả công bằng.
