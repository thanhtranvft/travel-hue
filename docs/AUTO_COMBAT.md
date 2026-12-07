# Tự động đánh quái

Nút **⚔ Tự đánh: BẬT/TẮT** cạnh nút chụp/quay màn hình. Mặc định tắt, không lưu trạng thái qua lần vào game.

- Tìm quái còn sống trong 20 m; giữ mục tiêu cho tới khi chết, ra phạm vi hoặc bị vật cản chắn. Chỉ đi trong bán kính 26 m quanh vị trí bật.
- Tiếp cận bằng hệ thống di chuyển/vật cản hiện có, xoay về quái, dùng kỹ năng chiến đấu đang trang bị khi mở khóa và hồi xong. Kỹ năng Nộ chỉ dùng khi đủ Nộ. Khi không có kỹ năng sẵn sàng thì đánh thường.
- Không tự đánh người chơi hoặc NPC. Không tự tìm đường vòng qua công trình; bỏ qua mục tiêu bị chắn hoặc không tiếp cận được.
- Không tự động tắt tự đánh khi di chuyển, mất focus cửa sổ, chuyển khu vực/nhân vật/phương tiện hay bị KO; chỉ tắt khi người chơi bấm nút Off/On hoặc nhấn `[I]`. Trong lúc đang bật tự đánh, thao tác né và nhảy được khóa. Mở bảng giao diện hoặc bị choáng sẽ tạm dừng đánh.
- Không thay đổi sát thương, hồi chiêu, điều kiện mở khóa hay quyền xác nhận chiến đấu của server.

Logic riêng: `src/core/world/AutoCombatController.js`; các giới hạn trong `AUTO_COMBAT`. `GamePresenter` chỉ nhận đầu vào di chuyển và gọi API `CombatController.request`/`SkillController.useSkill` như điều khiển tay.

Kiểm tra: `node --test tests/auto-combat.test.js tests/stage7-combat.test.js tests/stage9-skills.test.js`; chơi thử với quái thật và kiểm tra nút mobile: `node tool/browser-test/auto-combat-playtest.mjs`.
