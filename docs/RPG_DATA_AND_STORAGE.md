# Thiết kế Dữ liệu, Mã Khôi phục 10 ký tự & Đồng bộ SQLite

Tài liệu này quy định cấu trúc dữ liệu, bảo mật mã khôi phục và cơ chế đồng bộ xuống SQLite trong **Cloudflare Durable Object (`HueOnlineRoom`)** nhằm bảo đảm:
- **Độ trễ 0ms khi đang chơi** (xử lý trên RAM của `Room`).
- **Không mất EXP khi người chơi tắt tab đột ngột**.
- **Chi phí ghi đĩa thấp**, an toàn trước gian lận client.

---

## 1. Cấu trúc Mã khôi phục 10 ký tự & Bảo mật

### 1.1. Quy ước sinh mã
- **Bảng ký tự an toàn (32 ký tự — Crockford-like)**:
  `23456789ABCDEFGHJKMNPQRSTUVWXYZ` *(loại bỏ `0, O, 1, I, L` để tránh nhìn nhầm khi gõ tay)*.
- **Độ dài**: 10 ký tự ngẫu nhiên từ `crypto.getRandomValues()` (hơn $32^{10} \approx 1.12 \times 10^{15}$ tổ hợp).
- **Hiển thị cho người dùng**: `XXXXX-XXXXX` (ví dụ `H7K9M-2P4XQ`). Khi kiểm tra đầu vào: `trim()`, chuyển chữ hoa, bỏ dấu `-` và khoảng trắng.

### 1.2. Cách lưu trữ & Xác thực
- Server **không lưu bản rõ (plaintext)** của mã khôi phục trong DB; chỉ lưu **`restore_hash = SHA-256(normalizedCode + SERVER_PEPPER_OR_SALT)`** (nếu không đặt env secret thì dùng salt ngẫu nhiên/per-record hoặc deterministic hash theo deployment key để lookup nhanh).
  - *Lưu ý kỹ thuật*: Để vừa lookup trực tiếp bằng `INDEX` vừa không lộ mã rõ nếu DB bị đọc:
    - Lưu `restore_lookup = SHA-256(normalizedCode)` (có `UNIQUE INDEX`) để tìm bản ghi, hoặc kèm kiểm tra an toàn. Không bao giờ trả `restore_hash` về client.
- **Session Token riêng cho trình duyệt (`session_token`)**:
  - Sau khi tạo tài khoản hoặc nhập mã 10 ký tự thành công, server cấp `session_token` (UUID/random 32 bytes) lưu vào `localStorage` để các lần mở trang sau tự đăng nhập lại không cần gõ mã 10 ký tự.
  - Khi người chơi bấm **"Đổi mã / Tạo mã mới"**, mã cũ bị vô hiệu hóa ngay lập tức.
- **Chống dò mã (Rate Limiting)**:
  - API khôi phục (`POST /api/account/restore` hoặc message WS): giới hạn tối đa **5 lần thử sai / phút / IP (hoặc mỗi kết nối)**, trả lỗi nhẹ nhàng `"Bạn nhập sai quá nhiều lần, vui lòng thử lại sau ít phút."`.

---

## 2. Schema SQLite (Durable Object `ctx.storage.sql`)

Chạy trong Durable Object `HueOnlineRoom` (đã cấu hình `new_sqlite_classes` trong `wrangler.jsonc`):

```sql
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  restore_lookup TEXT NOT NULL UNIQUE,
  session_token_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  exp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  coins INTEGER NOT NULL DEFAULT 0,
  selected_avatar TEXT NOT NULL DEFAULT 'boy',
  equipped_json TEXT NOT NULL DEFAULT '{}',
  visited_landmarks_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS account_inventory (
  account_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  unlocked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, item_id)
);

CREATE TABLE IF NOT EXISTS account_skills (
  account_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  skill_level INTEGER NOT NULL DEFAULT 1,
  slot INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, skill_id)
);
```

### Lớp trừu tượng `AccountStore` (Chạy chung cho cả Node local và Cloudflare Worker)
Tách toàn bộ truy vấn qua interface `AccountStore`:
- **`SqliteAccountStore` (Cloudflare Durable Object)**: dùng `this.ctx.storage.sql.exec(...)`.
- **`MemoryAccountStore` / `FileJsonAccountStore` (Node local & Unit Test)**: giữ cùng API (`createAccount`, `restoreByCode`, `resumeByToken`, `flushProfiles`) để test tự động chạy bằng `node --test` 100% không phụ thuộc mạng hay Cloudflare CLI.

---

## 3. Cơ chế Đồng bộ "Dirty-Flush + Lưu tức thì"

Thay vì ghi SQLite mỗi khung hình (tốn I/O) hoặc chỉ lưu mỗi 60s (dễ mất dữ liệu khi tắt tab):

### 3.1. Vòng đời dữ liệu trong RAM
- Khi người chơi vào phòng (`join` kèm `sessionToken`), Server nạp `account` + `inventory` + `skills` vào bộ nhớ của `player` trong `Room`.
- Mọi thao tác cộng EXP, nhặt điểm, dùng vật phẩm cập nhật ngay trên RAM và đánh dấu `player.profileDirty = true`.

### 3.2. Khi nào ghi xuống SQLite?
1. **Ghi tức thì (Immediate Flush)** khi xảy ra các sự kiện quan trọng:
   - Tạo tài khoản mới hoặc khôi phục mã 10 ký tự.
   - **Lên Level (Level-up)** hoặc mở khóa nhân vật / danh hiệu mới.
   - **Mua / Mở khóa đồ vĩnh viễn** trong Kho hàng hoặc nâng cấp Skill.
   - **Rời phòng / Ngắt kết nối** (`ws.close` / `room.disconnect`) — bảo đảm 0% mất điểm vừa nhặt trước khi tắt trình duyệt.
2. **Ghi gom định kỳ mỗi 15–20 giây (Dirty Flush)**:
   - Một bộ đếm chạy mỗi 15–20s kiểm tra danh sách `player.profileDirty === true`.
   - Gom tất cả người chơi có `profileDirty = true` vào **1 transaction duy nhất** ghi xuống SQLite rồi đặt lại `profileDirty = false`.
   - Nếu phòng không có ai nhặt điểm (`profileDirty === false`), chu kỳ này **không ghi câu lệnh SQL nào** (0 chi phí ghi).

---

## 4. API & Giao thức WebSocket mở rộng (Tương thích ngược)

### HTTP API trên Worker & Server Node
- `POST /api/account/guest` — `{ name }` → `{ account, sessionToken, restoreCode }` *(chỉ trả `restoreCode` 1 lần lúc tạo hoặc khi bấm nút xem/đổi mã theo phiên hợp lệ)*.
- `POST /api/account/restore` — `{ restoreCode }` → `{ account, sessionToken }` *(có rate limit)*.
- `GET /api/account/me` *(Bearer `sessionToken`)* → trả `{ account, inventory, skills }` để Trang 2 hiển thị Level & danh sách nhân vật đã mở khóa.
- `POST /api/account/equip` *(Bearer `sessionToken`)* → đổi `selectedAvatar`, `equippedGear`, gắn ô dùng nhanh `1–4`.

### WebSocket Messages (bổ sung, không phá các message cũ)
- Client `join`: thêm trường tùy chọn `sessionToken`. Nếu không có (ví dụ client cũ trong unit test), phòng vẫn chạy bình thường ở chế độ guest tạm thời → **không làm hỏng bất kỳ test cũ nào**.
- Server → Client:
  - `welcome`: kèm `{ profile: { level, exp, nextLevelExp, coins, unlockedAvatars, skills, inventory } }`.
  - `progression`: gửi mỗi khi nhận EXP, Xu, lên Level (`levelUp: true`, `newlyUnlocked: [...]`).
  - `inventory`: đồng bộ số lượng vật phẩm trong kho khi nhặt/dùng/mua.
