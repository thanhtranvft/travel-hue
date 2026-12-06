# Bộ kỹ năng chiến đấu và điểm chạm đòn đánh

Cập nhật 06/12/2026 theo yêu cầu chuyển kỹ năng sang PvE/PvP, bỏ trọng tâm tăng bùa.

## Đòn đánh thường

- Tính tầm đến **bề mặt mục tiêu**, không chỉ khoảng cách hai điểm tâm. Mục tiêu mặc định có bán kính thân 0,35 m; phải ở phía trước, đúng cao độ và không bị vật cản che.
- Tầm tay cơ bản 2,6 m; cún/mèo 2,4 m; bò/trâu 2,8 m; thầy đồ dùng gậy 3,2 m. Nhịp cuối combo thêm 0,2 m.
- Animation duỗi cẳng tay và vươn thân về trước, có vệt đánh biểu thị hướng/tầm. Hiệu ứng trúng chỉ xuất hiện khi server xác nhận hit, đặt trên thân mục tiêu ở điểm gần người đánh, không đặt dưới nền.
- `combat_contact` đồng bộ điểm chạm cho người chơi khác. Số sát thương và hiệu ứng trúng tách khỏi vệt đánh hụt.

Đây là khoảng cách game phục vụ điều khiển chibi, không khẳng định là chiều dài cánh tay người thật.

## Bộ 4 kỹ năng của mỗi nhân vật

Giữ toàn bộ `skillId` và bậc đã mua; thay tên, mô tả và tác dụng bằng cơ chế chiến đấu. Không áp dụng khóa kỹ năng theo level của giai đoạn 9 trong bản sửa này.

| Nhân vật | Nội tại chính | Q | E | R |
| --- | --- | --- | --- | --- |
| Học sinh nam | Công và giáp | Quyền trước mặt | Phản kích, tăng giáp | Sát thương vòng quanh, tăng công/giáp |
| Học sinh nữ | Sức mạnh kỹ năng, sát thương chí mạng | Đòn hoa mai tầm trung | Phản kích, hộ thể | Sát thương hoa mai diện rộng, tăng công/giáp |
| Cún | Công, tỷ lệ chí mạng | Trảo kích | Phản kích, tăng giáp/chí mạng | Cuồng nha diện rộng, tăng chiến lực |
| Mèo | Tỷ lệ và sát thương chí mạng | Trảo kích nhanh | Phản kích, tăng giáp/chí mạng | Trảo diện rộng, tăng chiến lực |
| Nữ sinh áo dài | Giáp và sức mạnh kỹ năng | Liên chưởng | Phản kích, tăng giáp, hồi HP | Bạch liên diện rộng, tăng chiến lực, hồi HP |
| Bò | HP và công | Sừng xuyên giáp | Phản kích, tăng giáp mạnh | Chấn địa diện rộng, tăng công/giáp |
| Trâu | HP và giáp | Sừng xuyên giáp | Giậm đất xuyên giáp, tăng giáp | Chấn địa diện rộng, tăng công/giáp |
| Thầy đồ | Sức mạnh kỹ năng, giảm hồi chiêu | Côn pháp xuyên giáp | Phản kích, hộ thể | Tuyệt kỹ diện rộng xuyên giáp, tăng chiến lực |

Tất cả nội tại có hiệu lực từ bậc 1; bậc cao tăng dần tác dụng. Không còn cộng tầm hút ngọc, tự nhặt, thưởng Xu/EXP khi bấm skill hoặc kéo dài bùa trong các định nghĩa kỹ năng RPG.

## Thông số và thứ tự áp dụng

- Q: 160–200% ATK qua bậc 1–5, cộng sức mạnh kỹ năng; tầm 2,8 m, hạng nặng 3,2 m, pháp/kỹ năng 4,8 m. Hồi cơ bản 8,5 giây giảm theo bậc và nội tại.
- E: 110–158% ATK vòng quanh trong 3,1 m, cộng giáp tạm thời 4 giây; lớp nhanh nhẹn thêm chí mạng, áo dài có hồi HP. Hồi cơ bản 13 giây giảm theo bậc.
- R: cần 100% Nộ, 180–220% ATK diện rộng; tầm 4,2 m hoặc 5,5 m với nhóm kỹ năng, tăng công/giáp tạm thời 6 giây. Không phải nhiều lần hit mỗi frame.
- Công thức sát thương vẫn dùng ATK, sức mạnh kỹ năng, DEF và chí mạng dùng chung. Xuyên giáp chỉ giảm phần DEF của mục tiêu khi tính đòn tương ứng.
- Các hiệu ứng công/giáp/chí mạng cùng nhóm lấy **giá trị lớn nhất**, không nhân chồng liên tiếp. Mỗi hiệu ứng hết hạn riêng. Bấm Q không xóa hiệu ứng E hoặc kéo dài hiệu ứng R.
- HP hồi bằng kỹ năng thay đổi HP thật và chặn ở HP tối đa. Giáp tạm thời giảm sát thương nhận thật, không chỉ đổi chữ/FX.
- Không chuyển hiệu ứng tạm của nhân vật cũ sang nhân vật mới khi đổi avatar.

Nguồn chính: `src/core/progression/combatSkills.js` (hành vi), `skillsCatalog.js` (ID/ô kỹ năng/chi phí), `statsCatalog.js` (chỉ số nền và nội tại). Server quyết định cooldown, Nộ, hit và HP online; client chỉ gửi ô kỹ năng.

## Phạm vi PvE/PvP

Bộ kỹ năng được thiết kế theo vai trò chiến đấu, có tầm, hướng, sát thương, xuyên giáp và phòng thủ để tái sử dụng trong PvE/PvP. **Không mở sát thương lên người chơi/NPC công cộng trong bản sửa này.** Mục tiêu chạy thực tế hiện tại là bia tập; quái và luật chọn mục tiêu PvP vẫn thuộc các giai đoạn tương ứng. Khi thêm nhiều mục tiêu phải giữ kiểm tra phòng/map, vật cản, cao độ và một lần trúng mỗi mục tiêu mỗi đòn.

## Kiểm chứng

- `tests/combat-skills.test.js`: 32 kỹ năng không có thưởng bùa/nhặt đồ; nội tại từ bậc 1; tầm đến bề mặt/điểm chạm; Q damage thật; E giảm thương tạm; hồi HP; hết hạn độc lập; R không trừ Nộ khi cast không hợp lệ.
- Mọi cặp 8 lớp tại level 1/10/30/60/99: kỹ năng bậc 5 có buff công của R và chí mạng không hạ người cùng level đang đầy HP bằng một đòn. Không dùng giới hạn sát thương ẩn theo HP để đạt tiêu chí này.
- Playtest online: lùi ra khoảng 2,52–2,57 m vẫn đánh trúng; ghi nhận `combat_contact` tại cao độ thân bia; Q giảm HP bia, E tăng giáp từ 22 lên 29, không tăng hút ngọc/tốc độ bùa.
- Script và ảnh: `tool/browser-test/combat-refinement-playtest.mjs`, `tool/browser-test/combat-refinement/`.

Các tỷ lệ trên là khởi điểm để tiếp tục cân bằng khi có quái/PvP thực tế, không phải bằng chứng đã cân bằng mọi tổ hợp giao tranh nhiều người.
