# Quản lý tiệm giặt — Giặt Là Cô Ba

Phần mềm web một trang giúp nhân viên quầy **Tiệm Giặt Là Cô Ba** ghi phiếu giặt, tính tiền tạm tính, theo dõi vòng đời phiếu (nhận → giặt → chờ trả → đã trả / huỷ), nhận **giặt gấp** và xem doanh thu đã giao trong ngày.

- Giao diện: React 19 + Vite 7 (`src/`), build tĩnh ra `dist/`.
- Máy chủ: Node.js thuần dùng `node:http` và `node:sqlite` (`server.js`), không dùng framework Express hay thư viện SQLite ngoài. *(Trong bài này `express` là tên trường API của dịch vụ **giặt gấp**, không phải framework Express.)*
- Cơ sở dữ liệu: SQLite lưu trong file `shop.db` (bảng `orders`), **không phải `data.json`**.

## Yêu cầu môi trường

- **Node.js >= 22.13.0** (cần bản có `node:sqlite` và `node:test`; đã kiểm trên Node v24.18.0).
- Trình duyệt web hiện đại (Chrome/Edge/Firefox).

## Cài đặt và chạy bản chính thức (production)

```bash
npm install
npm run build
npm start
```

Mở trình duyệt tại: **http://localhost:4310**

> Bắt buộc chạy `npm run build` trước `npm start` nếu chưa có thư mục `dist/`. Nếu thiếu `dist/`, server vẫn chạy nhưng trang gốc chỉ trả dòng chữ `Chưa có giao diện. Chạy npm run build trước.` Lệnh chạy đúng là `npm start` — **không có** script `npm run server`.

### Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `4310` | Cổng HTTP mà server lắng nghe |
| `DB_PATH` | `<thư mục chứa server.js>/shop.db` | Đường dẫn tới file cơ sở dữ liệu SQLite |

Ví dụ trên Windows PowerShell:

```powershell
$env:PORT = 4320
$env:DB_PATH = "C:\duong\dan\shop.db"
npm start
```

### Chạy môi trường phát triển (hot reload)

Mở 2 terminal trong thư mục dự án:

- Terminal 1 (chạy API và server chính): `npm start` → lắng nghe cổng `4310`.
- Terminal 2 (chạy Vite dev server có hot reload): `npm run dev` → mở **http://localhost:4311**. Vite ở cổng `4311` tự chuyển tiếp các request `/api` sang `http://localhost:4310` (`vite.config.js`).

> Lưu ý bảo mật khi chạy dev: phiên bản `vite` ghim trong `package.json` (`7.1.5`) đang có cảnh báo lỗ hổng mức critical của **Vite dev server** trong `npm audit`. Chỉ chạy `npm run dev` trên máy cá nhân/mạng tin cậy; bản production `npm start` chỉ phục vụ file tĩnh đã build nên không dùng Vite dev server. Chi tiết và cách xử lý xem mục *Rủi ro và nợ kỹ thuật* trong `docs/handover.md`.

## Kiểm thử và build

```bash
npm test        # node --test tests/*.test.js
npm run build   # vite build -> dist/
```

- `npm test` chạy 10 test trong 2 tệp:
  - `tests/discount.test.js` (3 test): hồi quy lỗi giảm giá 10% từ đúng 5 kg.
  - `tests/express.test.js` (7 test): migration dữ liệu cũ (idempotent, không seed thêm), giá giặt gấp và hẹn trả, giữ `express` qua chuyển trạng thái và tính vào doanh thu, độ khớp giữa hàm giá chung và API, hợp đồng kiểu boolean của `express`.
- Mỗi test tự khởi động server trên một cổng trống với `DB_PATH` trỏ vào thư mục tạm riêng và tự dọn sau khi chạy xong, **không ghi vào file `shop.db` thật**.
- Trên Node v24.18.0 không dùng dạng `node --test tests/` (truyền thư mục sẽ báo `Cannot find module ...\tests`); hãy dùng `npm test` hoặc `node --test tests/*.test.js`.

## Quy tắc tính giá và giặt gấp

Bảng giá niêm yết tại quầy:

| Mã dịch vụ (`service`) | Tên hiển thị | Đơn giá (đ/kg) |
|---|---|---|
| `wash` | Giặt | 15.000 |
| `wash_dry` | Giặt sấy | 20.000 |
| `wash_iron` | Giặt ủi | 30.000 |

Quy tắc chung (hàm dùng chung `calculateOrderTotal` trong `src/pricing.js` cho **cả** tạm tính trên màn hình lẫn tiền lưu xuống DB):

1. Thành tiền ban đầu = `đơn giá × số kg`.
2. **Giảm 10%** nếu số kg **từ 5 kg trở lên** (`weight >= 5`, tức `5 kg` cũng được giảm).
3. Nếu tick **Giặt gấp** (`express: true`): tính thêm **30% sau khi đã giảm giá** (nhân `1.3`).
4. Làm tròn số nguyên `Math.round` **một lần ở cuối**.

Hẹn trả và hiển thị:

- Phiếu **giặt gấp** (`express = true`): hẹn trả **trong ngày** (`pickupDate` = ngày nhận). Trên thẻ phiếu có nhãn **GẤP** màu đỏ ở một dòng riêng ngay dưới tên và SĐT để thợ làm trước; nhãn này vẫn giữ khi phiếu chuyển trạng thái.
- Phiếu **thường** (`express = false`): hẹn trả sau **2 ngày** (`pickupDate` = ngày nhận + 2 ngày), không có nhãn `GẤP`.
- Sau khi lưu thành công, ô **Giặt gấp** tự bỏ tick để tránh phiếu sau bị gấp nhầm.
- Phiếu đã ghi trước đây **giữ nguyên số tiền và ngày hẹn cũ**, không bị tính lại giá và mặc định `express: false`.

Ví dụ đối chiếu nhanh (dịch vụ Giặt sấy 20.000 đ/kg):

| Số kg | Loại | Phép tính | Thành tiền |
|---|---|---|---|
| 3 kg | Gấp | `3 × 20.000 × 1,3` | **78.000 đ** (hẹn trả trong ngày) |
| 5 kg | Gấp | `5 × 20.000 × 0,9 × 1,3` | **117.000 đ** (hẹn trả trong ngày) |
| 5 kg | Thường | `5 × 20.000 × 0,9` | **90.000 đ** (hẹn trả sau 2 ngày) |
| 4,9 kg | Gấp | `4,9 × 20.000 × 1,3` | **127.400 đ** (chưa đủ 5 kg nên không giảm 10%) |

## Vòng đời phiếu giặt và báo cáo doanh thu

Có **5 trạng thái**:

| Mã trạng thái (`status`) | Nhãn trên giao diện |
|---|---|
| `received` | Mới nhận |
| `washing` | Đang giặt |
| `ready` | Chờ trả |
| `delivered` | Đã trả |
| `cancelled` | Đã huỷ |

Các bước chuyển hợp lệ (mọi chuyển bước khác đều bị server từ chối HTTP `409`):

```text
received (Mới nhận) ──> washing (Đang giặt) ──> ready (Chờ trả) ──> delivered (Đã trả)
       │
       └────────────────> cancelled (Đã huỷ)
```

- Chỉ phiếu ở `received` mới huỷ được sang `cancelled` (trên giao diện có hộp thoại xác nhận trước khi huỷ). `cancelled` không tính vào doanh thu.
- Khi chuyển sang `delivered`, server ghi `deliveredDate` là ngày hôm nay (định dạng `YYYY-MM-DD`); các trạng thái trung gian có `deliveredDate` là `null`. Trạng thái `delivered` và `cancelled` là trạng thái kết thúc.
- Dòng báo cáo đầu trang `Hôm nay đã trả N phiếu, thu X đ` lấy từ `GET /api/report`: chỉ cộng `total` của các phiếu `delivered` có `deliveredDate` trùng ngày được xem (mặc định là hôm nay theo giờ máy chạy server) — tức tính theo **ngày giao đồ thực tế**, không phải ngày nhận.

## Các endpoint API

Giữ nguyên đường dẫn và tên trường camelCase của phiếu cũ, chỉ bổ sung trường `express` kiểu boolean.

Một object phiếu trả về từ API có đủ các trường:

```json
{
  "id": 7,
  "customer": "Anh Minh",
  "phone": "0901555666",
  "service": "wash_dry",
  "weight": 3,
  "total": 78000,
  "status": "received",
  "receivedDate": "2026-12-31",
  "pickupDate": "2026-12-31",
  "deliveredDate": null,
  "express": true
}
```

### 1. Lấy danh sách phiếu

`GET /api/orders?q=<tên hoặc SĐT>&status=<mã trạng thái>`

- Cả `q` và `status` đều không bắt buộc. `q` lọc theo tên khách (không phân biệt hoa thường) hoặc chuỗi con của SĐT; `status` lọc đúng mã trạng thái.
- Trả `200` kèm mảng các phiếu, **mới nhất đứng đầu** (`id` giảm dần). Mỗi phần tử có đủ các trường ở mẫu JSON trên (kể cả `express`).

### 2. Tạo phiếu mới

`POST /api/orders` — body JSON:

| Trường | Kiểu | Bắt buộc | Quy tắc |
|---|---|---|---|
| `customer` | string | Có | Không rỗng sau khi trim |
| `phone` | string | Có | Khớp `^0\d{9}$` (10 chữ số, bắt đầu bằng `0`) |
| `service` | string | Có | Một trong `wash`, `wash_dry`, `wash_iron` |
| `weight` | number | Có | `> 0` và `<= 100` (được số thập phân) |
| `express` | boolean | Không | `true` = giặt gấp; bỏ trống hoặc `false` = thường |

Lưu ý tương thích: server kiểm tra nghiêm ngặt `express === true`. Các giá trị không phải boolean `true` (ví dụ `null`, `"true"`, `1`) hiện được coi là `false` chứ không trả lỗi — client tích hợp bên ngoài **phải gửi boolean JSON thật** `true`/`false`. (Rủi ro này đã ghi trong `docs/handover.md`.)

Phản hồi:

- `201`: object phiếu mới vừa tạo (đã gồm `total`, `pickupDate` và `express` tính bởi server).
- `400` kèm `{ "error": "<lý do>" }` với các thông báo tương ứng:
  - `Thiếu tên khách`
  - `Số điện thoại phải có 10 số, bắt đầu bằng 0`
  - `Chưa chọn dịch vụ`
  - `Số kg không hợp lệ`

### 3. Chuyển trạng thái phiếu

`POST /api/orders/:id/status` — body JSON `{ "status": "<trạng thái mới>" }`

- `200`: object phiếu sau khi cập nhật (vẫn có `express` như cũ).
- `404` `{ "error": "Không có phiếu này" }`: không tồn tại `id`.
- `409` `{ "error": "Không chuyển được trạng thái" }`: chuyển sai bước (nhảy cóc, đi lùi, huỷ khi đã giặt, chuyển từ trạng thái kết thúc...).

### 4. Báo cáo doanh thu theo ngày

`GET /api/report?date=YYYY-MM-DD`

- `date` không bắt buộc (mặc định là hôm nay theo giờ máy chủ).
- Trả `200` JSON `{ "date": "YYYY-MM-DD", "count": <số phiếu>, "revenue": <tổng tiền> }` tính trên các phiếu có `status = 'delivered'` và `delivered_date = date`.

### 5. Các đường dẫn khác

- Mọi đường dẫn `/api/...` không khớp các route trên (bao gồm `/api/export` của tính năng xuất CSV đã bị bỏ): trả `404` `{ "error": "Không tìm thấy" }`.
- File tĩnh ngoài `/api/`: phục vụ từ `dist/`; đường dẫn chứa `..` bị chặn `403`; file không tồn tại trả `404` text `Chưa có giao diện. Chạy npm run build trước.`.

## Lưu trữ dữ liệu, migration và dữ liệu mẫu (quan trọng)

Dữ liệu lưu trong **SQLite** tại file `shop.db` (hoặc đường dẫn trong `DB_PATH`), bảng `orders` gồm **11 cột**:

| Cột SQLite | Kiểu | Tên trường JSON tương ứng | Ghi chú |
|---|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | `id` | Khoá tự tăng |
| `customer` | `TEXT` | `customer` | Tên khách |
| `phone` | `TEXT` | `phone` | Số điện thoại |
| `service` | `TEXT` | `service` | Mã dịch vụ |
| `weight` | `REAL` | `weight` | Số kg |
| `total` | `INTEGER` | `total` | Tổng tiền (VNĐ) đã lưu |
| `status` | `TEXT` | `status` | Trạng thái |
| `received_date` | `TEXT` | `receivedDate` | `YYYY-MM-DD` |
| `pickup_date` | `TEXT` | `pickupDate` | `YYYY-MM-DD` |
| `delivered_date` | `TEXT` | `deliveredDate` | `YYYY-MM-DD` hoặc `null` |
| `express` | `INTEGER NOT NULL DEFAULT 0` | `express` | DB lưu `0`/`1`, API trả `false`/`true` |

Khi server khởi động (`server.js:13-24`):

1. Chạy `CREATE TABLE IF NOT EXISTS orders` (đã gồm cột `express`).
2. Kiểm tra `PRAGMA table_info(orders)`: nếu DB cũ chưa có cột `express` thì chạy `ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0`. Bước này chạy **trước** seed và trước mọi truy vấn, chạy lại nhiều lần vẫn an toàn, **không xoá bảng và không sửa giá/ngày của phiếu cũ** — các phiếu cũ tự động có `express = 0` (`express: false`).

**Cảnh báo về dữ liệu mẫu (seed) và phiếu lỗi lịch sử:**

- Khi **bảng `orders` rỗng** (`COUNT(*) = 0`), server tự chèn **4 phiếu mẫu** (`Anh Dũng`, `Chị Mai`, `Bác Tâm`, `Chị Hạnh`). Vì vậy **xoá file `shop.db` không làm app trống phiếu** mà sẽ tạo lại 4 phiếu mẫu này ở lần chạy kế tiếp.
- Phiếu mẫu `#4 Chị Hạnh` (giặt sấy 5 kg) được **cố ý giữ giá lịch sử `100.000 đ`** (giá lỗi trước khi sửa phiếu lỗi #7) để mô phỏng đúng dữ liệu phiếu cũ đã lỡ lưu. Các phiếu **đã lưu sai trước khi sửa lỗi #7** cũng không được tự động sửa thành `90.000` — cách xử lý và người quyết định (cô Ba) xem tại `docs/handover.md` mục *Phiếu lỗi #7 → Phiếu đã lưu sai trước đó*.
- Luôn **chép file `shop.db` ra bản dự phòng bên ngoài thư mục repo** trước khi nâng cấp hoặc thử lệnh can thiệp DB (và nên dừng server trước khi chép). Hướng dẫn quay lại phiên bản trước giặt gấp nằm tại `docs/handover.md` mục *Yêu cầu đổi: giặt gấp → Cách quay lại bản trước*.
- File `*.db` đã nằm trong `.gitignore` nên không bị đẩy lên git.

## Chức năng đã bỏ và việc còn lại

- **Đã bỏ:** xuất file CSV doanh thu cuối tháng (đã loại bỏ từ commit `e4b4927`, `/api/export` nay trả `404`; hiện chỉ có báo cáo JSON theo ngày và dòng tổng kết trên màn hình).
- **Chưa làm (còn trong danh sách việc sau):**
  - [ ] In phiếu giặt.
  - [ ] Chỉnh sửa thông tin/giá phiếu đã lưu, ghi nhận hoàn tiền, hoặc khôi phục phiếu huỷ nhầm.
  - [ ] Báo cáo doanh thu theo tuần/tháng (hiện chỉ xem theo một ngày).
  - [ ] Đăng nhập / phân quyền người dùng (app dành cho quầy nội bộ, không nên mở cổng server ra Internet công cộng).
  - [ ] Các mục nợ kỹ thuật chi tiết khác: xem đầy đủ 12 nhóm vấn đề và hướng xử lý trong `docs/handover.md` mục *Rủi ro và nợ kỹ thuật (chưa làm)*.

## Cấu trúc thư mục chính

```text
laundry-shop/
├── server.js              # Máy chủ HTTP + SQLite + migration cot express + API
├── package.json           # Scripts: start, dev, build, test
├── vite.config.js         # Cau hinh Vite + proxy /api sang 4310
├── src/
│   ├── main.jsx           # Diem vao React
│   ├── App.jsx            # Giao dien quay: form, tam tinh, loc, the phieu, GẤP
│   ├── pricing.js         # Cong thuc gia dung chung calculateOrderTotal
│   └── style.css          # Kieu giao dien
├── tests/
│   ├── discount.test.js   # Test hoi quy loi giam gia 5 kg (phieu #7)
│   └── express.test.js    # Test giat gap, migration DB cu va hop dong express
├── docs/
│   ├── handover.md        # Tai lieu ban giao day du (mo ta, so do, loi #7, giat gap, no ky thuat)
│   ├── delegation-log.md  # Nhat ky giao viec cho AI va phan khong chap nhan
│   ├── review-report.md   # Bao cao review doc lap va quyet dinh xu ly
│   ├── bug-ticket.md      # Phieu bao loi #7 goc
│   ├── change-request.md  # Yeu cau doi giat gap cua co Ba
│   ├── express-plan.md    # Ke hoach giat gap da duyet kem chinh sua
│   └── evidence/          # Anh chup man hinh Chrome, log test do/xanh, log kiem chung JSON
└── README.md              # Tep nay
```

## Tài liệu bàn giao thêm

- `docs/handover.md`: giải thích app, sơ đồ kiến trúc/vòng đời/cơ sở dữ liệu đã đối chiếu, các chỗ README cũ sai, nguyên nhân và cách xử lý lỗi #7, chi tiết yêu cầu giặt gấp, cách quay lui bản cũ và danh sách rủi ro/nợ kỹ thuật.
- `docs/delegation-log.md`: nhật ký giao việc cho các agent (lời giao, kết quả, phần không chấp nhận/sửa lại và commit tương ứng).
- `docs/evidence/`: ảnh chụp màn hình tái hiện lỗi, sửa lỗi, migration dữ liệu cũ, tính năng giặt gấp và log test từ đỏ sang xanh.
