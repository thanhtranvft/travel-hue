# Thiết kế Dữ liệu, Lưu trữ Nhân vật, Chiến đấu & Escrow PvP

Tài liệu này quy định kiến trúc dữ liệu bền vững trong **SQLite Durable Object (`HueOnlineRoom`) / `AccountStore`** và giao thức đồng bộ thời gian thực cho hệ thống Action RPG:
- **Level & EXP tách riêng theo từng nhân vật**, không làm mất dữ liệu tài khoản cũ khi nâng cấp schema.
- **Server-authoritative** cho chỉ số, sát thương, trạng thái quái/Boss và tiền cược PvP.
- **Chi phí ghi đĩa tối ưu** nhờ bộ nhớ đệm trên RAM `Room` + cơ chế Dirty-Flush / Immediate Flush.

---

## 1. Bảo mật Tài khoản & Mã Khôi phục 10 ký tự

- **Mã khôi phục 10 ký tự**: Bảng chữ cái 32 ký tự an toàn (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`), chỉ lưu hash tra cứu `restore_lookup = SHA-256(normalizedCode + pepper)` và giới hạn tần suất thử sai (rate limit).
- **Session Token**: Lưu `session_token_hash` để tự động khôi phục phiên an toàn qua `Authorization: Bearer <token>`.
- **Một phiên kết nối duy nhất**: Khi đăng nhập hoặc khôi phục mã ở thiết bị/tab khác, phiên cũ bị đăng xuất và đẩy dữ liệu cuối cùng xuống SQLite ngay lập tức.

---

## 2. Schema SQLite (Durable Object `ctx.storage.sql`)

```sql
-- Tài khoản gốc: giữ ví Xu dùng chung, tên, mã khôi phục và nhân vật đang chọn
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  restore_lookup TEXT NOT NULL UNIQUE,
  session_token_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  exp INTEGER NOT NULL DEFAULT 0,       -- Legacy fallback cho migration
  level INTEGER NOT NULL DEFAULT 1,     -- Legacy fallback cho migration
  coins INTEGER NOT NULL DEFAULT 0,     -- Ví Xu Di Sản dùng chung toàn tài khoản
  selected_avatar TEXT NOT NULL DEFAULT 'boy',
  equipped_json TEXT NOT NULL DEFAULT '{}',
  visited_landmarks_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Giai đoạn 5: Tiến trình Level & mở khóa riêng cho từng nhân vật
CREATE TABLE IF NOT EXISTS account_characters (
  account_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  exp INTEGER NOT NULL DEFAULT 0,
  unlocked INTEGER NOT NULL DEFAULT 0,
  unlocked_via TEXT NOT NULL DEFAULT 'level', -- 'level' | 'coins' | 'migration'
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, avatar_id)
);

-- Giai đoạn 9: Kỹ năng theo từng nhân vật (8–10 skill/nhân vật, slot 1..4 cho Q/E/R/F)
CREATE TABLE IF NOT EXISTS account_skills (
  account_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'boy',
  skill_id TEXT NOT NULL,
  skill_level INTEGER NOT NULL DEFAULT 1,
  slot INTEGER NOT NULL DEFAULT 0,       -- 0 = chưa mang, 1=Q, 2=E, 3=R, 4=F
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, avatar_id, skill_id)
);

-- Kho vật phẩm dùng chung tài khoản (Bùa hồi máu, Bùa tốc độ, Trang bị, Chiến lợi phẩm, Ngoại trang)
CREATE TABLE IF NOT EXISTS account_inventory (
  account_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  unlocked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, item_id)
);

-- Giai đoạn 11 (Dự kiến): Trang bị 5 ô riêng cho từng nhân vật
CREATE TABLE IF NOT EXISTS account_character_gear (
  account_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  slot TEXT NOT NULL,           -- 'head' | 'armor' | 'weapon' | 'boots' | 'accessory'
  item_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, avatar_id, slot)
);
-- + Bổ sung cột `quick_slots_json` trên `account_characters` cho 4 ô phím tắt (1–4) mỗi nhân vật
```

### Chiến lược Migration Dữ liệu Cũ (Zero Data Loss)
1. Khi đọc hồ sơ tài khoản lần đầu dưới schema mới (chưa có dòng trong `account_characters`):
   - Lấy `accounts.selected_avatar` (ví dụ `boy` hoặc `cat`), tạo dòng `account_characters` cho nhân vật đó với **`level = accounts.level`, `exp = accounts.exp`, `unlocked = 1`, `unlocked_via = 'migration'`**.
   - Khởi tạo các nhân vật còn lại ở **`level = 1`, `exp = 0`**; nhân vật `boy`, `girl` hoặc những nhân vật đã mở theo mốc Level của nhân vật chính cũ (hoặc được mở trước đó) giữ trạng thái mở hợp lệ.
2. Khi nâng cấp bảng `account_skills` từ khóa `(account_id, skill_id)` sang `(account_id, avatar_id, skill_id)`: suy ra `avatar_id` từ tiền tố `skill_id` (`boy:...` → `boy`) và giữ nguyên cấp độ skill đã nâng bằng Xu trước đó.

---

## 3. Dữ liệu Chiến đấu & Thực thể Thời gian thực (RAM trong `Room`)

Các trạng thái thay đổi liên tục từng khung hình **không ghi liên tục xuống SQLite** mà sống trên RAM của `Room`:

- **Chỉ số Chiến đấu Tính toán (Derived Stats)**:
  - Tính trực tiếp trên Server & Client từ công thức đồng nhất `(avatarId, charLevel, passiveSkills, activeBuffs)`:
    `{ maxHp, hp, atk, def, agi, critRate, critDmg, rage }`
  - Các trạng thái thời gian ngắn: `iFramesUntil`, `attackCooldownUntil`, `lastCombatAt`, `respawnAt`.
- **Trạng thái Quái & Boss theo Khu vực (`regionMobs`)**:
  - `{ mobId, kind ('stray_cat' | 'stray_dog' | 'boss_cow' | 'boss_buffalo'), region, level, hp, maxHp, x, z, heading, aiState ('patrol' | 'aggro' | 'windup' | 'recover' | 'dead'), targetPlayerId, telegraph: { shape, x, z, radius, endsAt }, contributors: Map<playerId, damage> }`.
- **Phiên Đấu PvP 1v1 (`activeDuels`)**:
  - `{ duelId, challengerId, opponentId, wagerCoins, escrowLocked, status ('pending' | 'countdown' | 'active' | 'resolved'), centerX, centerZ, radius, expiresAt }`.
  - **Bảo toàn Tiền cược (Atomic Escrow)**: Khi `pvp_accept` được xác nhận, server trừ `wagerCoins` khỏi cả 2 player trong `Room` và **Flush ngay xuống SQLite** trạng thái đã trừ/escrow; khi trận kết thúc, `singleResolutionGuard` cộng `2 * wagerCoins` cho người thắng (hoặc hoàn trả mỗi bên `wagerCoins` nếu hòa) và Flush ngay lập tức. Nếu server/room đóng bất thường trước khi trận kết thúc, tiền đang escrow không bao giờ bị nhân đôi.

---

## 4. API & Giao thức WebSocket Mở rộng

### HTTP API (`AccountStore` / Worker & Node)
- `GET /api/account/me` *(Bearer)* → trả thêm `characters` (`{ avatarId, level, exp, nextLevelExp, unlocked, stats }`), `skills` theo từng nhân vật; *(Giai đoạn 11 dự kiến: `inventory`, `equippedGearByAvatar`, `quickSlotsByAvatar`)*.
- `POST /api/account/unlock-avatar` *(Bearer)* → `{ avatarId }` → kiểm tra đủ `coins`, trừ Xu và mở khóa vĩnh viễn trong `account_characters` (Flush ngay).
- `POST /api/account/loadout` *(Bearer)* → `{ avatarId, slots: [skillId1, skillId2, skillId3, skillId4] }` → xác thực skill đã mở & tối đa 1 skill Nộ, lưu vào `account_skills`.
- *(Giai đoạn 11 dự kiến)* `POST /api/account/shop/buy` & `POST /api/account/shop/sell` *(Bearer)* → giao dịch nguyên tử tại NPC (kiểm tra Xu, danh mục NPC, khóa bán đồ đang mặc).
- *(Giai đoạn 11 dự kiến)* `POST /api/account/equipment/equip` & `POST /api/account/quick-slots` *(Bearer)* → mặc/tháo 5 ô trang bị và gắn 4 ô dùng nhanh `1–4` theo từng nhân vật.

### WebSocket Messages (Bổ sung theo từng giai đoạn)
- **Client → Server**:
  - `combat_attack`: `{ seq, yaw, targetHintId }` *(Click / `J`)*
  - `combat_dodge`: `{ dx, dz }` *(`Shift`)*
  - `use_skill`: `{ slotIndex (1..4) }` *(`Q / E / R / F`)*
  - `pvp_challenge`: `{ targetId, wagerCoins }`
  - `pvp_respond`: `{ duelId, accept: boolean }`
  - `pvp_forfeit`: `{ duelId }`
  - *(Giai đoạn 11 dự kiến)* `use_quick_item`: `{ slotIndex | itemId }` *(phím `1–4` cho Bùa Hồi Máu & Bùa Tốc Độ; giữ tương thích `use_charm`)*
- **Server → Client**:
  - `stats_sync`: `{ avatarId, level, exp, hp, maxHp, atk, def, agi, critRate, critDmg, rage }`
  - `combat_hit`: `{ attackerId, targetId, targetKind ('player'|'mob'), damage, isCrit, dodged, hpAfter, maxHp }`
  - `mob_snapshot` / `mob_event`: vị trí, trạng thái AI, vòng cảnh báo `telegraph` của Boss và thông báo hạ gục/rớt thưởng.
  - `pvp_invite` / `pvp_state` / `pvp_result`: lời mời cược, vòng đấu, đếm ngược, kết quả thắng/thua và biến động `Xu`.
  - *(Giai đoạn 11 dự kiến)* `inventory_sync`, `quick_item_ack`, `loot_drop`: đồng bộ kho đồ, hồi HP/tốc độ theo ô `1–4` và thông báo vật phẩm rơi từ Quái/Boss.
