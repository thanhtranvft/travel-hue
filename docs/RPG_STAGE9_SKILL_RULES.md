# Giai đoạn 9 — Quy tắc mở khóa và nâng cấp kỹ năng theo level

Ngày lập: 05/12/2026.

**Trạng thái: tài liệu thiết kế cho giai đoạn 9, chưa áp dụng vào gameplay.** Yêu cầu hiện tại chỉ bổ sung tài liệu. Không thay đổi cơ chế kỹ năng, dữ liệu tài khoản hay Xu đang chạy.

Tài liệu bổ sung cho [kế hoạch RPG](RPG_IMPLEMENTATION_PLAN.md) và [quy tắc chỉ số](../RPG_BALANCE_RULES.md). Các bảng dưới đây là phương án triển khai đề xuất; tên và hiệu ứng của từng kỹ năng mới cần được chốt trước khi viết code giai đoạn 9.

## 1. Phân biệt các trạng thái

- **Mở khóa**: nhân vật đủ level để học/sử dụng kỹ năng bậc 1.
- **Nâng cấp**: tăng bậc của kỹ năng đã mở, cần cả level và Xu.
- **Trang bị**: chọn kỹ năng đã mở vào bộ ra trận. Mở khóa không tự thay kỹ năng đang trang bị.
- **Sử dụng**: ngoài điều kiện mở khóa/trang bị còn phải đủ Nộ, hết hồi chiêu và không bị khóa hành động.

Mọi điều kiện level tính theo **nhân vật sở hữu kỹ năng**, không theo level cao nhất tài khoản. Mở sớm một nhân vật bằng Xu không mở sớm kỹ năng hoặc bậc kỹ năng của nhân vật đó.

## 2. Lộ trình mở khóa 8–10 kỹ năng mỗi nhân vật

Giữ 4 kỹ năng nền hiện có ở Lv.1 để người mới vẫn có bộ chơi cơ bản; bổ sung lựa chọn dần tại các mốc chẵn chục.

| Thứ tự | Level mở | Vai trò dự kiến |
| --- | --- | --- |
| 1–4 | 1 | Bốn kỹ năng nền đang có: bị động, hai kỹ năng chủ động, tuyệt kỹ Nộ |
| 5 | 10 | Lựa chọn tấn công hoặc cơ động đầu tiên |
| 6 | 20 | Lựa chọn phòng ngự/hồi phục hoặc hỗ trợ |
| 7 | 30 | Khống chế hoặc tấn công diện rộng |
| 8 | 40 | Lựa chọn chiến thuật nâng cao theo bản sắc lớp |
| 9, nếu có | 50 | Biến thể hỗ trợ/phối hợp đồng đội |
| 10, nếu có | 60 | Biến thể tuyệt kỹ hoặc lựa chọn hoàn thiện lối chơi |

Đây là khung vai trò, không bắt buộc mọi lớp có cùng hiệu ứng. Nhân vật có 8 kỹ năng dừng ở mục 8; không tạo kỹ năng rỗng cho đủ số lượng. Kỹ năng mở muộn cung cấp lựa chọn mới, không mặc định mạnh hơn toàn diện kỹ năng mở sớm.

Kỹ năng nền có thể dùng ID hiện có để giữ dữ liệu. Việc ánh xạ sang hệ 4 ô `Q/E/R/F` cần danh sách cụ thể cho từng nhân vật ở giai đoạn 9, không suy ra trực tiếp từ số thứ tự trên.

## 3. Mốc nâng cấp bậc 1–5

### Kỹ năng nền mở ở Lv.1

| Bậc đích | Level tối thiểu | Xu nâng từ bậc trước |
| --- | --- | --- |
| 1 | 1 | Miễn phí khi mở |
| 2 | 10 | 30 |
| 3 | 20 | 65 |
| 4 | 30 | 115 |
| 5 | 40 | 185 |

Chi phí trên kế thừa mức nâng bậc hiện có; giai đoạn 9 bổ sung điều kiện level. Đạt level chỉ mở quyền nâng cấp, không tự trừ Xu hay tự tăng bậc. Tổng nâng từ bậc 1 lên 5 là 395 Xu cho một kỹ năng.

### Kỹ năng mở muộn

Không cho kỹ năng vừa mở ở Lv.40 nhảy ngay lên bậc 5 chỉ vì đã đạt mốc chung. Mỗi kỹ năng có lộ trình riêng từ level mở khóa:

| Level mở kỹ năng | Bậc 1 | Bậc 2 | Bậc 3 | Bậc 4 | Bậc 5 |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | 10 | 20 | 30 | 40 |
| 10 | 10 | 20 | 30 | 40 | 50 |
| 20 | 20 | 30 | 40 | 50 | 60 |
| 30 | 30 | 40 | 50 | 60 | 70 |
| 40 | 40 | 50 | 60 | 70 | 80 |
| 50 | 50 | 60 | 70 | 80 | 90 |
| 60 | 60 | 70 | 80 | 90 | 99 |

Mốc cuối 99 của kỹ năng mở Lv.60 là ngoại lệ có chủ đích để phù hợp trần chỉ số hiện tại. Khi tăng trần level phải xem lại bảng, không tự tạo yêu cầu Lv.100 mà người chơi không đạt được.

Lưu các mốc tường minh theo kỹ năng/nhóm kỹ năng trong cấu hình giai đoạn 9. Không dùng một hàm tăng 10 áp cho mọi trường hợp rồi bỏ qua ngoại lệ Lv.1 và Lv.99.

Ví dụ: nhân vật Lv.19 có kỹ năng nền bậc 2, đủ Xu vẫn chưa nâng bậc 3. Đạt Lv.20 mới được nâng. Kỹ năng mới mở ở Lv.20 có bậc 1, tới Lv.30 mới được nâng bậc 2.

## 4. Bộ 4 ô ra trận và nội tại

- Chỉ trang bị kỹ năng đã mở của đúng nhân vật; không trùng cùng một kỹ năng ở nhiều ô.
- Tối đa một tuyệt kỹ Nộ trong bộ ra trận.
- `Q/E/R/F` là các nút kích hoạt: nội tại không chiếm nút bấm và không được biến thành kỹ năng chủ động chỉ để lấp ô.
- Cần chốt một bảng ánh xạ cho mỗi nhân vật trước triển khai: 4 kỹ năng nền hiện có gồm nội tại nên chưa tương đương 4 kỹ năng bấm được. Đề xuất nội tại nền tự hoạt động, ba kỹ năng chủ động vào ba ô đầu, ô thứ tư trống tới khi có lựa chọn hợp lệ.
- Không tự đặt kỹ năng mới mở vào ô trống mà không thông báo; người chơi chủ động chọn trong kho kỹ năng.
- Đổi bộ ra trận tại vùng an toàn/ngoài giao tranh; thay ô không được xóa hồi chiêu, làm đầy Nộ hoặc nhân đôi buff.

Điểm ánh xạ nội tại này là nội dung cần chốt khi bắt đầu giai đoạn 9, tránh mâu thuẫn giữa “bốn kỹ năng nền” và “bốn nút kích hoạt”.

## 5. Quy tắc tăng sức mạnh

- Giữ bậc tối đa 5. Không tự thêm bậc 6–10 theo level cao hơn.
- Hiệu ứng từng bậc phải có mô tả trước/sau: sát thương, hồi chiêu, thời gian buff, bán kính hoặc số mục tiêu.
- Không tăng mạnh đồng thời tất cả các yếu tố trên trong cùng một bậc.
- Không cộng thêm hệ số level lên kỹ năng nếu ATK và sức mạnh kỹ năng đã tăng theo level; tránh nhân tăng trưởng hai lần.
- Kỹ năng mở ở level cao phải có chi phí/nhược điểm tương ứng: hồi chiêu, Nộ, điều kiện trúng, thời gian báo trước hoặc khả năng bị né.
- Kiểm tra kỹ năng ở bậc 1 và 5 với HP/DEF cùng level, các tổ hợp buff tối đa và cả 4 ô ra trận; tuân thủ mục tiêu sống sót trong tài liệu cân bằng.

## 6. Dữ liệu và xác thực cho giai đoạn 9

Cấu hình dự kiến cần chứa `skillId`, `avatarId`, nhóm/chức năng, `unlockLevel`, danh sách `rankRequiredLevels`, `upgradeCosts`, bậc tối đa, có phải nội tại/tuyệt kỹ hay không. Đây là thiết kế dữ liệu, chưa phải file config đã được sử dụng trong game.

Server kiểm tra tuần tự: phiên hợp lệ → nhân vật đã mở → kỹ năng thuộc nhân vật → kỹ năng đã mở theo level → bậc đích bằng bậc hiện tại + 1 → đủ level bậc đích → đủ Xu → cập nhật bậc và trừ Xu cùng giao dịch.

- Không tin level, bậc, chi phí hoặc trạng thái mở khóa do client gửi.
- Gửi lặp/nhấp liên tục không được trừ Xu hai lần hoặc bỏ qua bậc.
- Thất bại không thay Xu, bậc kỹ năng hay bộ ra trận.
- Kiểm tra lại khi trang bị và khi dùng kỹ năng, không chỉ khi mua nâng cấp.
- Chỉ mục Xu có thể dùng chung tài khoản; điều kiện level luôn thuộc đúng nhân vật.

## 7. Giao diện dự kiến

- Kỹ năng chưa mở: hiển thị tên, vai trò, mốc “Mở ở Lv.20”; không hiển thị như đã sử dụng được.
- Đã mở nhưng chưa đủ level nâng: “Bậc 3 cần Lv.20 · Hiện tại Lv.19”.
- Đủ level nhưng thiếu Xu: hiển thị số Xu cần và số hiện có.
- Mỗi kỹ năng có dòng lộ trình level cho cả 5 bậc, xem được hiệu ứng bậc tiếp theo.
- Khi lên level: thông báo rõ mở kỹ năng mới hay chỉ đủ điều kiện nâng bậc; không làm người chơi hiểu nhầm đã được nâng miễn phí.

## 8. Dữ liệu kỹ năng đã nâng trước giai đoạn 9

Đề xuất giữ nguyên bậc đã mua hợp lệ và Xu đã chi, không tự hạ bậc hoặc xóa kỹ năng. Áp điều kiện level cho các lần nâng tiếp theo. Kỹ năng mới bổ sung phải tuân thủ đầy đủ mốc mở.

Nếu muốn khóa lại cả quyền sử dụng bậc cũ vượt level, cần quyết định riêng về bồi hoàn và thông báo trước khi triển khai; tài liệu này chưa cho phép tự thực hiện việc đó. Dữ liệu lỗi hoặc chỉnh sửa bất hợp lệ xử lý riêng, không coi là quyền lợi cũ hợp lệ.

## 9. Tiêu chí nghiệm thu khi triển khai

1. Mỗi mốc được kiểm tra ở level ngay trước/đúng/ngay sau; bao gồm 1, 10, 20, 30, 40 và các mốc mở muộn tới 99.
2. Cùng tài khoản: nhân vật A Lv.40 không giúp nhân vật B Lv.1 nâng vượt mốc.
3. Đủ Xu nhưng thiếu level bị từ chối; đủ level nhưng thiếu Xu cũng bị từ chối; số dư không đổi.
4. Không nhảy bậc, không nâng vượt bậc 5, không dùng hoặc trang bị kỹ năng còn khóa.
5. Hai yêu cầu nâng đồng thời không nhân đôi chi phí/kết quả; mất kết nối và đăng nhập lại giữ đúng dữ liệu.
6. Memory, SQLite/Durable Object và giao diện cùng dùng một bộ điều kiện.
7. Migration giữ đúng kỹ năng cũ; bộ ra trận không có ID lỗi, kỹ năng khác nhân vật hoặc hơn một tuyệt kỹ.
8. Thử trên PC/mobile: thông báo khóa rõ ràng, nút bị khóa không kích hoạt được, thao tác đổi ô không xóa hồi chiêu.

Chỉ sau khi có yêu cầu triển khai giai đoạn 9 mới chuyển các quy tắc này thành source/config/test chạy thực tế.
