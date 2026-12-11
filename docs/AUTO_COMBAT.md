# Tự động đánh quái

Nút **⚔ Tự đánh: BẬT/TẮT** cạnh nút chụp/quay màn hình. Mặc định tắt, không lưu trạng thái qua lần vào game.

- Tự động tìm quái còn sống ưu tiên trong 90 m và tự mở rộng phạm vi dò tìm tới 360 m khắp khu vực khi xung quanh hết quái; giữ mục tiêu cho tới khi chết, bị chặn hoàn toàn hoặc chuyển sang mục tiêu gần sát hơn. Tâm giới hạn (`anchor`) tự cập nhật theo vị trí đi săn để di chuyển liên tục qua nhiều bãi quái (tới biên `leashRadius: 420 m` mới tạm dừng).
- Tự động tìm đường vòng qua vật cản/công trình (`AutoNavigateController.computeWaypoints` kết hợp cảm biến né góc hẹp và chạy nhanh `sprint` khi mục tiêu ở xa), ưu tiên quái thường vừa tầm thay vì lao từ xa vào Boss vượt quá cấp, và kiểm tra tầm nhìn thẳng trước khi đánh xa hoặc tung chiêu.
- Tiếp cận bằng hệ thống di chuyển/vật cản hiện có, xoay về quái, dùng kỹ năng chiến đấu đang trang bị khi mở khóa và hồi xong. Kỹ năng Nộ chỉ dùng khi đủ Nộ. Khi không có kỹ năng sẵn sàng thì đánh thường.
- Không tự đánh người chơi hoặc NPC. Bỏ qua mục tiêu bị tường kín/khác tầng chặn hoàn toàn không có đường vòng tới.
- Không tự động tắt tự đánh khi di chuyển, mất focus cửa sổ, chuyển khu vực/nhân vật/phương tiện hay bị KO; chỉ tắt khi người chơi bấm nút Off/On hoặc nhấn `[I]`. Trong lúc đang bật tự đánh, thao tác né và nhảy được khóa. Mở bảng giao diện hoặc bị choáng sẽ tạm dừng đánh.
- Không thay đổi sát thương, hồi chiêu, điều kiện mở khóa hay quyền xác nhận chiến đấu của server.

Logic riêng: `src/core/world/AutoCombatController.js`; các giới hạn trong `AUTO_COMBAT`. `GamePresenter` chỉ nhận đầu vào di chuyển và gọi API `CombatController.request`/`SkillController.useSkill` như điều khiển tay.

Kiểm tra: `node --test tests/auto-combat.test.js tests/stage7-combat.test.js tests/stage9-skills.test.js`; chơi thử với quái thật và kiểm tra nút mobile: `node tool/browser-test/auto-combat-playtest.mjs`.
