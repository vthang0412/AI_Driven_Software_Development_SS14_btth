# Báo cáo agent "Hiểu app" (chỉ đọc, chưa sửa — snapshot tại commit gốc `e4b4927`)

> Đây là kết quả giao việc cho subagent đọc hiểu app (`delegation-log.md` mục STT 1). Agent chỉ đọc code, không chạy server, không sửa file. Phần đối chiếu của ngưởi nhận nằm trong `docs/handover.md`.

## 1. App làm gì, dành cho ai, chạy thế nào

- **Mục đích / đối tượng:** Phần mềm ghi phiếu quản lý tiệm giặt **"Giặt Là Cô Ba"** (`README.md:1-3`, `index.html:6`, `src/App.jsx:51`), dùng cho **nhân viên quầy** ghi đơn, tìm kiếm/lọc phiếu, chuyển trạng thái phiếu, huỷ phiếu và xem doanh thu đã trả trong ngày. Giao diện tiếng Việt, một trang duy nhất không có router.
- **Stack:** React 19.1.1 + Vite 7.1.5 (`package.json:13-20`), backend `node:http` + `node:sqlite` (`server.js:2-4`), `"type": "module"` (`package.json:4`), yêu cầu **Node >= 22.13.0** (`package.json:10-12`).
- **Các lệnh npm thực tế (`package.json:5-9`):**
  - `npm install`: cài dependencies (`README.md:7` đúng).
  - `npm start`: chạy `node server.js` (`package.json:6`) — server production, lắng nghe `PORT` mặc định **4310**, serve `dist/`.
  - `npm run dev`: chạy `vite --port 4311 --strictPort` (`package.json:7`) — Vite dev server cố định cổng **4311**; phải chạy riêng `npm start` song song vì `vite.config.js:3` proxy `'/api'` → `'http://localhost:4310'`.
  - `npm run build`: chạy `vite build` — đóng gói vào `dist/`.
  - `npm run server`: **KHÔNG TỒN TẠI** (`README.md:8` sai).
- **Biến môi trường:**
  - `PORT` (`server.js:9`): `process.env.PORT || 4310`. Console in `Dang chay o http://localhost:<PORT>` (`server.js:134`).
  - `DB_PATH` (`server.js:10`): `process.env.DB_PATH || join(root, 'shop.db')`, `root` là thư mục chứa `server.js` (`server.js:8`).
- **Serve file tĩnh (`server.js:121-131`):** mọi request không bắt đầu bằng `/api/` map tới `dist/`; path chứa `'..'` → **403**; thiếu file → **404** text `Chưa có giao diện. Chạy npm run build trước.`; không có SPA fallback, không cần CORS vì cùng origin.

## 2. Dữ liệu nằm ở đâu

- File DB mặc định `shop.db` cạnh `server.js` (`server.js:10`), đổi được bằng `DB_PATH`. `.gitignore:3` bỏ qua `*.db`. **Không có `data.json`.**
- Bảng duy nhất `orders` (`server.js:12-16`):

| Cột | Kiểu SQLite | Ghi chú |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | khoá chính, tự tăng |
| `customer` | `TEXT` | tên khách |
| `phone` | `TEXT` | SĐT |
| `service` | `TEXT` | `wash` / `wash_dry` / `wash_iron` |
| `weight` | `REAL` | số kg |
| `total` | `INTEGER` | thành tiền do `calc()` tính lúc tạo |
| `status` | `TEXT` | `received` / `washing` / `ready` / `delivered` / `cancelled` |
| `received_date` | `TEXT` | `YYYY-MM-DD` |
| `pickup_date` | `TEXT` | `YYYY-MM-DD` |
| `delivered_date` | `TEXT` | `YYYY-MM-DD` hoặc `NULL` |

- **Seed data (`server.js:24-30`):** chỉ chạy khi `COUNT(*) == 0`. `day(n)` (`server.js:18-22`) cộng ngày local. 4 bản ghi:

| id | customer | phone | service | weight | total | status | received_date | pickup_date | delivered_date |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `Anh Dũng` | `0901000111` | `wash` | 3 | 45000 | `delivered` | `day(-2)` | `day(0)` | `day(0)` |
| 2 | `Chị Mai` | `0901000222` | `wash_iron` | 2 | 60000 | `ready` | `day(-2)` | `day(0)` | `null` |
| 3 | `Bác Tâm` | `0901000333` | `wash_dry` | 7 | 126000 | `washing` | `day(-1)` | `day(1)` | `null` |
| 4 | `Chị Hạnh` | `0901000444` | `wash_dry` | 5 | 100000 | `received` | `day(0)` | `day(2)` | `null` |

- **Mapping snake_case → camelCase (`toJson`, `server.js:37-40`):** `received_date` → `receivedDate`, `pickup_date` → `pickupDate`, `delivered_date` → `deliveredDate`; giữ `id, customer, phone, service, weight, total, status`. API trả `ORDER BY id DESC` (`server.js:68`).

## 3. Danh sách endpoint API

| Method | Path | Query / Body | Response thành công | Lỗi & điều kiện |
|---|---|---|---|---|
| `GET` | `/api/orders` | Query `q`, `status` | **200**: mảng phiếu `toJson`, `ORDER BY id DESC`. `q` khớp `customer` (không phân biệt hoa thường) hoặc `phone`; `status` khớp chính xác (`server.js:67-78`) | Không validate query |
| `POST` | `/api/orders` | JSON `customer`, `phone`, `service`, `weight` | **201**: phiếu mới, `status='received'`, `received_date=day(0)`, `pickup_date=day(2)`, `delivered_date=null` (`server.js:80-90`) | **400** `Thiếu tên khách` / `Số điện thoại phải có 10 số, bắt đầu bằng 0` (regex `/^0\d{9}$/`) / `Chưa chọn dịch vụ` / `Số kg không hợp lệ` (`0 < w <= 100`) |
| `POST` | `/api/orders/:id/status` | JSON `{"status": "..."}` | **200**: phiếu sau cập nhật (`server.js:92-105`) | **404** `Không có phiếu này`; **409** `Không chuyển được trạng thái` |
| `GET` | `/api/report` | Query `date` (mặc định `day(0)`) | **200**: `{"date", "count", "revenue"}` của các phiếu `status='delivered'` và `delivered_date = date` (`server.js:107-113`) | Không validate `date` |
| *(đã bỏ)* | `/api/export` | — | Đã comment tại `server.js:115-117` → rơi vào `server.js:119` trả **404** `{"error":"Không tìm thấy"}` | Commit `e4b4927` bỏ CSV |

- `body(req)` (`server.js:42-50`) nếu JSON rỗng/hỏng trả `{}`; handler tổng không bọc `try/catch`.

## 4. Vòng đờI phiếu giặt & báo cáo doanh thu

- Chuyển trạng thái hợp lệ (`server.js:98-101`, `src/App.jsx:5,76-77`):
  - `received` → `washing` (nút `Chuyển: Đang giặt`) hoặc `cancelled` (nút `Huỷ`, có `window.confirm` tại `src/App.jsx:43`).
  - `washing` → `ready` (`Chuyển: Chờ trả`).
  - `ready` → `delivered` (`Chuyển: Đã trả`).
- Mọi chuyển trạng thái khác (bỏ bước, đi lùi, huỷ sau khi đã giặt, chuyển từ trạng thái cuối `delivered`/`cancelled`) → **409**.
- `delivered_date` chỉ được gán `day(0)` khi sang `delivered`, còn lại `null` (`server.js:102-103`). `received_date` và `pickup_date` không đổi sau tạo.
- Báo cáo ngày: cộng `total` các phiếu `delivered` có `delivered_date` bằng ngày truy vấn (`day(0)` nếu không truyền) — tức tính theo **ngày thực tế trả đồ**, không phải ngày nhận.

## 5. Cách tính giá: `server.js` vs `src/App.jsx` (trước khi sửa #7)

- `server.js:53-61` `calc`: đơn giá `wash` 15.000, `wash_dry` 20.000, `wash_iron` 30.000; `if (weight > 5) t = t - t * 0.1;` (`server.js:59`); `Math.round(t)`.
- `src/App.jsx:23-30` preview: cùng đơn giá; `if (w >= 5) preview = preview * 0.9;` (`src/App.jsx:28`); `Math.round(preview)`.
- **Khác biệt cốt lõi:** tại đúng `5 kg`, UI giảm 10% (`w >= 5`) còn server không giảm (`weight > 5`):
  - 5 kg giặt (`wash`): UI 67.500, server lưu 75.000.
  - 5 kg giặt sấy (`wash_dry`): UI 90.000, server lưu 100.000 (đúng phiếu #7).
  - 5 kg giặt ủi (`wash_iron`): UI 135.000, server lưu 150.000.
- Khác biệt phụ: `calc` server không tự chặn `> 100 kg` nhưng route `POST` chặn (`w <= 100`), còn preview UI không chặn trên 100 kg nên nhập `> 100 kg` UI vẫn hiện tạm tính rồi bấm Lưu mới báo 400.

## 6. Sơ đồ Mermaid

### 6.1 Kiến trúc tổng thể (giao diện — máy chủ — cơ sở dữ liệu, dev & production)

```mermaid
flowchart LR
  subgraph DEV["Che do dev"]
    B["Trinh duyet cong 4311"]
    V["Vite dev server cong 4311<br/>proxy /api"]
    S["Node HTTP server cong 4310<br/>server.js"]
  end
  subgraph PROD["Che do production"]
    B2["Trinh duyet cong 4310"]
    N["Node HTTP server cong 4310<br/>serve dist/"]
  end
  DB[("SQLite shop.db")]

  B -->|"UI React tu src/"| V
  V -->|"proxy /api sang 4310"| S
  B2 -->|"UI React tu dist/"| N
  S -->|"node:sqlite"| DB
  N -->|"node:sqlite"| DB
```

### 6.2 Vòng đờI phiếu giặt

```mermaid
stateDiagram-v2
  state "Mới nhận" as received
  state "Đang giặt" as washing
  state "Chờ trả" as ready
  state "Đã trả" as delivered
  state "Đã huỷ" as cancelled

  [*] --> received: Bấm Lưu phiếu
  received --> washing: Nút Chuyển Đang giặt
  received --> cancelled: Nút Huỷ sau xác nhận
  washing --> ready: Nút Chuyển Chờ trả
  ready --> delivered: Nút Chuyển Đã trả
  delivered --> [*]
  cancelled --> [*]
```

### 6.3 Luồng tạo phiếu và xem tạm tính

```mermaid
sequenceDiagram
  actor NV as Nhân viên
  participant UI as React App.jsx
  participant API as Node HTTP server.js
  participant DB as SQLite shop.db

  NV->>UI: Gõ tên, SĐT, chọn dịch vụ, nhập số kg
  UI->>UI: Tính preview theo công thức riêng
  UI-->>NV: Hiển thị Tạm tính
  NV->>UI: Bấm Lưu phiếu
  UI->>API: POST /api/orders kèm JSON form
  API->>API: Validate rồi gọi calc
  API->>DB: INSERT INTO orders
  DB-->>API: lastInsertRowid
  API->>DB: SELECT bản ghi theo id mới
  DB-->>API: row vừa tạo
  API-->>UI: 201 kèm JSON toJson
  UI-->>NV: Hiện Đã lưu phiếu kèm thành tiền
  UI->>API: GET /api/orders và GET /api/report
  API->>DB: SELECT orders lọc và SELECT delivered theo ngày
  DB-->>API: danh sách phiếu và tổng doanh thu
  API-->>UI: JSON danh sách cùng báo cáo
  UI-->>NV: Vẽ lại danh sách và doanh thu hôm nay
```

### 6.4 Cấu trúc bảng `orders`

```mermaid
erDiagram
  orders {
    INTEGER id PK
    TEXT customer
    TEXT phone
    TEXT service
    REAL weight
    INTEGER total
    TEXT status
    TEXT received_date
    TEXT pickup_date
    TEXT delivered_date
  }
```

## 7. README cũ sai hoặc thiếu ở đâu

| # | Trích nguyên văn `README.md` (kèm dòng) | Thực tế trong code (file:dòng) | Đánh giá |
|---|---|---|---|
| 1 | Dòng 8: `npm run server` | `package.json:5-9` chỉ có `start`, `dev`, `build`; chạy server là `npm start` (`"node server.js"`, `package.json:6`) | **SAI** — thiếu script `server` |
| 2 | Dòng 10: `Mo http://localhost:3000` | `server.js:9` cổng mặc định `4310`; `package.json:7` dev cổng `4311` | **SAI** — không có cổng 3000 |
| 3 | Dòng 15: `Giam 10% cho don tu 10 kg` | `server.js:59` (`> 5`), `src/App.jsx:28` (`>= 5`) | **SAI** — thực tế quanh 5 kg, không phải 10 kg (và gây lệch giá ở 5 kg trước khi sửa) |
| 4 | Dòng 16: `Trang thai: dang nhan -> dang giat -> da tra` | `server.js:98-101`, `src/App.jsx:4-5` | **SAI/THIẾU** — thiếu `ready` (Chờ trả) và `cancelled` (Đã huỷ) |
| 5 | Dòng 17: `Xuat file CSV doanh thu cuoi thang` | `server.js:115-117` comment bỏ CSV; chỉ còn `GET /api/report` theo ngày (`server.js:107-113`) | **SAI** — CSV đã bị bỏ, không có báo cáo tháng |
| 6 | Dòng 21: `Luu trong file data.json...` | `server.js:10-16` SQLite `shop.db` bảng `orders`; `.gitignore:3` | **SAI** — lưu SQLite `shop.db`, xoá DB sẽ bị seed lại 4 phiếu |
| 7 | Dòng 14: `Nhap don: ten khach, so dien thoai, so kg, loai dich vu` | `src/App.jsx:53-62`, `server.js:82-88` | **THIẾU** — chưa nhắc validate SĐT/kg, tạm tính, tìm kiếm/lọc, báo cáo ngày |
| 8 | Dòng 24-25: `- [ ] in phieu` | Không có code in phiếu | **ĐÚNG** — tính năng vẫn chưa làm |
| 9 | Toàn README | `npm run build`, `dist/`, `PORT`/`DB_PATH`, proxy `4311`, seed data | **THIẾU** hướng dẫn vận hành |

## 8. Điều agent nói chưa chắc

- Không biết server đang chạy cổng/`DB_PATH` nào, chạy `npm start` hay `npm run dev`, `dist/` đã build từ source mới nhất chưa. (Agent ghi "thư mục `dist/` hiện không có trong repo khi tôi đọc" — thực tế do `dist/` nằm trong `.gitignore` nên công cụ tìm file của agent bỏ qua).
- Không mở `shop.db` nên chưa khẳng định số bản ghi thực tế trong DB đang dùng.
- Chưa biết code đang chạy đã có `express` hay đã sửa `>= 5` chưa.
- Định dạng `toLocaleString('vi-VN')` (dấu chấm hay khoảng trắng không gãy NBSP) và `node:sqlite` warning cần chạy thật mới xác nhận.
- `GET /api/orders` có thể ném lỗi nếu DB có `customer = NULL` (không có `try/catch`); hộp `window.confirm` cần kiểm trên trình duyệt thật.
