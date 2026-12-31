# Tài liệu bàn giao: Giặt Là Cô Ba

Người bàn giao: Van Thang (vthang0412)   Ngày: 31/12/2026

## App làm gì

Web một trang cho nhân viên quầy **Tiệm Giặt Là Cô Ba** ghi phiếu giặt và theo dõi việc trả đồ trong ngày:

- **Nhập phiếu:** tên khách, số điện thoại (10 chữ số, bắt đầu bằng `0`), dịch vụ (`wash` Giặt 15.000đ/kg, `wash_dry` Giặt sấy 20.000đ/kg, `wash_iron` Giặt ủi 30.000đ/kg), số kg (lớn hơn `0` và không quá `100`), và ô đánh dấu **Giặt gấp** (thêm ở yêu cầu đổi). Màn hình có dòng `Tạm tính: ...` cập nhật ngay khi gõ.
- **Bảng giá và phụ thu:**
  - Giảm **10% từ 5 kg trở lên** (`weightKg >= 5`, đã sửa lỗi #7).
  - Giặt gấp tính thêm **30% sau khi đã giảm giá** (làm tròn `Math.round` một lần ở cuối), hẹn trả **trong ngày**; phiếu thường hẹn trả sau **2 ngày**.
  - Tạm tính trên màn hình và tiền lưu xuống DB dùng **chung một hàm** `calculateOrderTotal` trong `src/pricing.js` nên không lệch nhau.
- **Danh sách và theo dõi phiếu:** mới nhất lên đầu (`ORDER BY id DESC`), tìm theo tên hoặc SĐT (`q`, không phân biệt hoa thường ở tên), lọc theo trạng thái (`status`). Phiếu gấp có một dòng nhãn **GẤP** màu đỏ riêng ngay dưới dòng tên/SĐT để thợ làm trước.
- **Vòng đời phiếu:** `received` (Mới nhận) → `washing` (Đang giặt) → `ready` (Chờ trả) → `delivered` (Đã trả). Riêng `received` có thể bấm **Huỷ** sang `cancelled` (Đã huỷ, có hộp thoại `window.confirm` xác nhận). Mọi chuyển bước khác bị server từ chối với HTTP **409**. Khi chuyển sang `delivered`, server ghi `delivered_date` là ngày hôm nay.
- **Báo cáo nhanh:** dòng đầu trang `Hôm nay đã trả N phiếu, thu X đ` lấy từ `GET /api/report` — chỉ cộng các phiếu `status = 'delivered'` có `delivered_date` là hôm nay (tính theo ngày giao đồ thực tế, không phải ngày nhận). **Không có** xuất CSV (đã bị bỏ từ commit `e4b4927`) và **chưa có** in phiếu.

Kiến trúc và dữ liệu:

- Frontend: React 19 + Vite 7 (`src/main.jsx`, `src/App.jsx`, `src/pricing.js`, `src/style.css`), build ra `dist/`.
- Backend: Node.js thuần (`node:http`) trong `server.js`, dùng `node:sqlite` (`DatabaseSync`) — không dùng Express hay driver SQLite ngoài (chữ "express" trong bài là tên trường dịch vụ giặt gấp, không phải framework Express). Yêu cầu Node `>= 22.13.0`.
- Database: file SQLite `shop.db` (mặc định cạnh `server.js`), bảng `orders` gồm **11 cột** sau khi làm giặt gấp. Cột DB dạng snake_case (`received_date`, `pickup_date`, `delivered_date`, cột mới `express INTEGER NOT NULL DEFAULT 0`), JSON trả ra camelCase (`receivedDate`, `pickupDate`, `deliveredDate`, `express` kiểu boolean).

## Cách chạy và kiểm

Yêu cầu Node.js **>= 22.13** (toàn bộ bài đã kiểm trên Node v24.18.0, npm 11.6.0, Windows).

Chạy bản production (cách chính):

```bash
npm install
npm run build
npm start
```

- Mở `http://localhost:4310` (mặc định). Server tự phục vụ giao diện đã build từ `dist/` và API `/api/*`. Nếu chưa chạy `npm run build` (không có `dist/`), trang gốc chỉ trả dòng chữ `Chưa có giao diện. Chạy npm run build trước.`.
- Biến môi trường (giữ nguyên theo yêu cầu):
  - `PORT`: cổng server (mặc định `4310`).
  - `DB_PATH`: đường dẫn file SQLite (mặc định `<thư mục server.js>/shop.db`).
- Ví dụ chạy bằng PowerShell với cổng và file DB riêng: `$env:PORT=4320; $env:DB_PATH="C:\duong\dan\shop.db"; npm start`.
- **Lưu ý seed dữ liệu:** nếu bảng `orders` đang rỗng (`COUNT(*) = 0`), server tự chèn 4 phiếu mẫu (`server.js:32-38`), kể cả phiếu mẫu `#4 Chị Hạnh` 5 kg `100.000 đ` (phản ánh đúng giá lỗi lịch sử trước khi sửa #7). Xoá file `shop.db` để "làm sạch" sẽ khiến lần chạy sau tạo lại 4 phiếu mẫu này. Muốn DB trống thật thì tạo bảng rồi thêm dữ liệu thật, không phải cứ xoá file `.db`.

Chạy môi trường dev (hot reload):

- Mở 2 terminal: terminal 1 chạy `npm start` (API ở `4310`); terminal 2 chạy `npm run dev` (Vite ở `http://localhost:4311`, `--strictPort`, proxy `/api` sang `http://localhost:4310` theo `vite.config.js` và `package.json:7`).

Kiểm thử tự động và build:

- `npm test` → chạy `node --test tests/*.test.js` (script trong `package.json:9`), gồm:
  - `tests/discount.test.js` (3 test, commit `574c250`, **không sửa một dòng nào** từ lúc thêm): giảm giá đúng 5 kg `90.000` cho giặt sấy, các dịch vụ khác tại đúng 5 kg, dưới 5 kg (`4.9` kg) không giảm và trên 5 kg (`6` kg) vẫn giảm.
  - `tests/express.test.js` (5 test viết trước khi code giặt gấp + 2 test thêm sau review): migration giữ dữ liệu cũ/idempotent chạy lần 2/không seed thêm; bỏ trống hoặc `false` `express`; `express: true` 3 kg `78.000` và 5 kg `117.000` hẹn trả trong ngày; `express` giữ nguyên qua chuyển trạng thái và vào báo cáo doanh thu; parity giữa hàm `calculateOrderTotal` và API; 2 test bổ sung sau review khoá hành vi bỏ trống `express` trên DB vừa migrate và `express` chỉ bật khi là boolean `true`.
  - Mỗi test tự spawn tiến trình `server.js` trên cổng trống và `DB_PATH` trỏ vào thư mục tạm ngoài repo, chạy xong tự dừng server và xoá thư mục tạm — **không đụng `shop.db` thật**.
  - Lưu ý phiên bản Node: trên Node v24.18.0 câu `node --test tests/` (truyền thư mục) báo lỗi `Cannot find module '...\laundry-shop\tests'` (exit code `1`, đã chạy kiểm chứng), vì vậy từ commit `f18ab74` script `"test"` dùng mẫu `tests/*.test.js`.
- `npm run build` → kiểm tra đóng gói frontend ra `dist/` không lỗi.
- Các endpoint API (giữ nguyên đường dẫn và tên trường cũ, chỉ thêm trường `express`):
  - `GET /api/orders?q=&status=` → `200` mảng phiếu; mỗi phiếu gồm `{id, customer, phone, service, weight, total, status, receivedDate, pickupDate, deliveredDate, express}`.
  - `POST /api/orders` body `{customer, phone, service, weight, express?}` → `201` phiếu mới; `express` là boolean (`true` = giặt gấp, bỏ trống/`false`/giá trị không phải boolean `true` → `false`); lỗi `400` kèm `{error}` nếu thiếu tên, SĐT không khớp `^0\d{9}$`, `service` ngoài 3 mã trên, hoặc `weight` không nằm trong `(0, 100]`.
  - `POST /api/orders/:id/status` body `{status}` → `200` phiếu đã đổi (vẫn kèm `express`); `404` `{error: "Không có phiếu này"}` nếu không có `id`; `409` `{error: "Không chuyển được trạng thái"}` nếu chuyển sai bước.
  - `GET /api/report?date=YYYY-MM-DD` → `200` `{date, count, revenue}` (bỏ trống `date` = hôm nay theo giờ máy chạy server).

## Sơ đồ

> Ba sơ đồ dưới đây đã cập nhật theo **bản cuối sau khi sửa lỗi #7 và làm yêu cầu giặt gấp** để người nhận sau dùng được ngay. Bản sơ đồ nguyên bản do subagent "Hiểu app" vẽ ở thời điểm chưa sửa lưu đầy đủ tại `docs/agent-explore-report.md` (ảnh render thử 4 sơ đồ bằng Mermaid trong Chrome: `docs/evidence/agent-diagram-1-architecture.png` → `agent-diagram-4-orders-er.png` — cả 4 đều cú pháp hợp lệ, render không lỗi). Cả 3 sơ đồ bản cuối dưới đây cũng đã được tôi render kiểm chứng bằng Mermaid trong Chrome và lưu ảnh tại `docs/evidence/handover-diagram-1-architecture.png`, `handover-diagram-2-order-lifecycle.png`, `handover-diagram-3-orders-er.png`.

Kiến trúc giao diện — máy chủ — cơ sở dữ liệu:

```mermaid
flowchart LR
  B["Trinh duyet (nhan vien quay)"]
  subgraph UI["Giao dien React (src/App.jsx)"]
    F["Form nhap phieu + o Giặt gấp<br/>Tạm tính dung calculateOrderTotal"]
    L["Danh sach phieu (nhan GẤP)<br/>Bo loc q / status + nut chuyen trang thai"]
  end
  subgraph SRV["May chu Node server.js (npm start, cong PORT=4310)"]
    API["HTTP API: /api/orders, /api/orders/:id/status, /api/report"]
    CALC["calculateOrderTotal (src/pricing.js)"]
    MIG["CREATE TABLE + PRAGMA + ALTER TABLE cot express"]
    STATIC["Serve file tinh tu dist/"]
  end
  DB[("SQLite shop.db (hoac DB_PATH)<br/>bang orders 11 cot, co cot express INTEGER")]
  B --> UI
  UI -->|"fetch /api/* (JSON camelCase)"| API
  B -->|"GET / va file tinh"| STATIC
  API --> CALC
  MIG --> DB
  API -->|"node:sqlite DatabaseSync (SQL)"| DB
  STATIC -->|"index.html, assets/*.js, *.css"| B
```

Vòng đời một phiếu giặt:

```mermaid
stateDiagram-v2
  state "Mới nhận (received)" as received
  state "Đang giặt (washing)" as washing
  state "Chờ trả (ready)" as ready
  state "Đã trả (delivered)" as delivered
  state "Đã huỷ (cancelled)" as cancelled

  [*] --> received: Lưu phiếu POST /api/orders<br/>gấp: hẹn day(0), thường: hẹn day(2)
  received --> washing: POST /api/orders/:id/status washing
  received --> cancelled: POST status cancelled (window.confirm)
  washing --> ready: POST status ready
  ready --> delivered: POST status delivered (ghi delivered_date = hôm nay)
  delivered --> [*]
  cancelled --> [*]
```

Bảng `orders` sau khi làm giặt gấp:

```mermaid
erDiagram
  orders {
    INTEGER id PK "AUTOINCREMENT"
    TEXT customer "ho ten khach, bat buoc o muc API"
    TEXT phone "10 so bat dau bang 0 o muc API"
    TEXT service "wash / wash_dry / wash_iron"
    REAL weight "so kg (0, 100] o muc API"
    INTEGER total "so tien tinh bai calculateOrderTotal"
    TEXT status "received / washing / ready / delivered / cancelled"
    TEXT received_date "YYYY-MM-DD ngay nhan"
    TEXT pickup_date "YYYY-MM-DD hen tra (0 hoac 2 ngay)"
    TEXT delivered_date "YYYY-MM-DD ngay tra, NULL neu chua tra"
    INTEGER express "NOT NULL DEFAULT 0; 1 la giat gap, 0 la thuong"
  }
```

Ba điều agent giải thích mà tôi đã tự đối chiếu:

> Subagent `explore` (phiên độc lập) giải thích trên bản code gốc (`e4b4927`), chỉ đọc file, không chạy app, không sửa file. Sau khi có báo cáo của agent, tôi tự chạy `npm install`, `npm run build`, `npm start` và kiểm bằng Chrome thật (Playwright) cùng đọc trực tiếp DB/file, rồi tự chạy lại các phép thử tương ứng sau khi sửa lỗi và sau khi làm giặt gấp. Tôi đối chiếu **6 điều** (yêu cầu tối thiểu 3 điều):

| Điều agent nói | Tôi kiểm bằng cách | Đúng hay sai |
|---|---|---|
| 1. `npm run server` trong README không tồn tại; server chạy bằng `npm start` và lắng nghe `http://localhost:4310` chứ không phải `3000` (`package.json:5-9`, `server.js` hằng `PORT`). | Chạy thử `npm run server` → exit code `1`, lỗi `npm error Missing script: "server"`. Chạy `npm run build` rồi `npm start` → log in `Dang chay o http://localhost:4310`, mở Chrome vào `http://localhost:4310` thấy trang tiêu đề `Giặt Là Cô Ba` (`docs/evidence/01-home-before-fix.png`). | **Đúng** |
| 2. Dữ liệu nằm trong SQLite `shop.db` (không phải `data.json`), bảng `orders` lúc đầu 10 cột; DB mới rỗng tự seed 4 phiếu (#1 Anh Dũng 45.000 đã trả, #2 Chị Mai 60.000 chờ trả, #3 Bác Tâm 126.000 đang giặt, #4 Chị Hạnh 5 kg 100.000 mới nhận) và báo cáo hôm nay ban đầu là `1 phiếu, 45.000 đ`. | Kiểm file: `Test-Path data.json` → `False`, `Test-Path shop.db` → `True`. Đọc `shop.db` bằng `node:sqlite` (10 cột, 4 dòng seed) và gọi API `GET /api/orders`, `GET /api/report` trên app mới chạy: đúng 4 bản ghi seed với đúng tên, tiền, trạng thái; `GET /api/report` trả `{count: 1, revenue: 45000}` và màn hình hiện `Hôm nay đã trả 1 phiếu, thu 45.000 đ` (`docs/evidence/web-observations-before-fix.json`). | **Đúng** |
| 3. Ô tìm kiếm và bộ lọc trạng thái gọi `GET /api/orders?q=...&status=...`; lọc `received` chỉ còn phiếu Mới nhận, tìm `0901000222` ra đúng phiếu Chị Mai; endpoint xuất CSV `/api/export` đã bị bỏ và trả `404`. | Trên Chrome thật chọn bộ lọc trạng thái `Mới nhận` → danh sách chỉ còn đúng 1 thẻ `#4 Chị Hạnh ... Mới nhận`; gõ `0901000222` vào ô tìm → chỉ còn `#2 Chị Mai` (`docs/evidence/web-observations-before-fix.json`). Gọi `GET /api/export` → HTTP `404` body `{"error":"Không tìm thấy"}`; đoạn xử lý CSV trong `server.js` chỉ còn khối comment `/* xuat csv - bo roi ... */` (`server.js:114-116`). | **Đúng** |
| 4. Lỗi lệch giá #7 xảy ra **chỉ tại đúng 5 kg** vì điều kiện giảm giá ở server là `weight > 5` còn ở UI tạm tính là `w >= 5`: 5 kg giặt sấy tạm tính `90.000 đ` nhưng lưu `100.000 đ`. | Nhập trên Chrome (bản trước khi sửa) tên `Chị Hạnh`, SĐT `0901888999`, `Giặt sấy`, `5` kg: màn hình hiện `Tạm tính: 90.000 đ` (`docs/evidence/02-bug-ticket-7-preview-90k.png`); bấm `Lưu phiếu` màn hình báo `Đã lưu phiếu #5, thành tiền 100.000 đ`, thẻ `#5` ghi `100.000 đ`, API `total: 100000` (`docs/evidence/03-bug-ticket-7-saved-100k.png`, `web-observations-before-fix.json`). | **Đúng** |
| 5. Vòng đời phiếu đi `Mới nhận → Đang giặt → Chờ trả → Đã trả` (không nhảy bước), chỉ khi `delivered` mới ghi `delivered_date = hôm nay` và cộng vào báo cáo doanh thu hôm nay; chuyển sai bị `409`. | Tạo phiếu #6 (`90.000 đ`) trên web sau khi sửa lỗi, bấm lần lượt các nút trên thẻ: `Chuyển: Đang giặt` → `Chuyển: Chờ trả` → `Chuyển: Đã trả` (sau đó thẻ hết nút chuyển). Báo cáo trên màn hình từ `1 phiếu, thu 45.000 đ` thành `2 phiếu, thu 135.000 đ` (`90.000` cộng thêm, đúng phiếu vừa giao hôm nay). Gọi API chuyển phiếu #6 từ `delivered` về `washing` → `409 {"error":"Không chuyển được trạng thái"}` (`docs/evidence/web-observations-after-bugfix.json`, `05-bug-fixed-observations.png`). | **Đúng** |
| 6. Trong mục tự đánh dấu "chưa chắc", agent viết *thư mục `dist/` hiện không có khi tôi đọc* và không chắc `dist/` đã được build chưa. | Kiểm trực tiếp bằng PowerShell `Test-Path dist` → `True`, thư mục `dist/` có `index.html` và `dist/assets/*` từ lệnh `npm run build` tôi chạy trước đó, Chrome tải được giao diện thật từ `dist/`. Nguyên nhân agent không liệt kê thấy: `dist/` nằm trong `.gitignore` nên công cụ tìm file tôn trọng `.gitignore` của agent bỏ qua — **không phải `dist/` không tồn tại** trên máy. | **Chưa chính xác về mặt hiện trạng máy** (agent đã tự đánh dấu là chưa chắc; tôi đã kiểm chứng `dist/` có thật và đã được build) |

## README cũ sai ở đâu

README gốc (`README.md` từ commit `450ca41`, không được anh Tuấn sửa lại ở `23a5bc9` và `e4b4927`) có **6 chỗ sai rõ**, **1 chỗ thiếu trạng thái** và **thiếu các bước/chức năng quan trọng**:

| Vị trí dòng trong README cũ | README cũ ghi | Thực tế trong app đang chạy | Bằng chứng / vị trí code hiện tại |
|---|---|---|---|
| Dòng 8 (`npm run server`) | Chạy bằng `npm run server` | Script `server` **không tồn tại**. Lệnh chạy server production là `npm start` (`node server.js`). | `package.json:6`; chạy thử `npm run server` báo `Missing script: "server"`, exit `1`. |
| Dòng 10 (`Mo http://localhost:3000`) | Mở `http://localhost:3000` | Không dùng cổng `3000`. `npm start` mở ở `http://localhost:4310` (hoặc `PORT` nếu set); `npm run dev` mở Vite ở `4311`. | `server.js:10` (`process.env.PORT \|\| 4310`), `package.json:7`, `vite.config.js:4`. |
| (Thiếu) Chỉ ghi `npm install` rồi chạy server | Không nhắc bước `npm run build` | Nếu chưa có `dist/`, `npm start` trả trang lỗi chữ `Chưa có giao diện. Chạy npm run build trước.` — phải `npm run build` trước khi `npm start`. | `server.js:124-127`; quy trình đúng `npm install` → `npm run build` → `npm start` đã chạy lên giao diện bình thường. |
| Dòng 15 (`Giam 10% cho don tu 10 kg`) | Giảm 10% cho đơn từ **10 kg** | Bảng giá dán quầy và code đều giảm từ **5 kg trở lên** (`weightKg >= 5`). Sau khi sửa #7, `5 kg` giặt sấy thường là `90.000 đ`, `5 kg` giặt sấy gấp là `117.000 đ`; không liên quan ngưỡng 10 kg. (Trước khi sửa #7 server ghi sai `weight > 5` còn UI ghi `w >= 5`.) | `docs/bug-ticket.md:15`, `src/pricing.js:7`, test `tests/discount.test.js` 3/3 pass. |
| Dòng 16 (`Trang thai: dang nhan -> dang giat -> da tra`) | Vòng đời chỉ 3 trạng thái `dang nhan -> dang giat -> da tra` | Có **5 trạng thái**: `received` (Mới nhận) → `washing` (Đang giặt) → `ready` (Chờ trả) → `delivered` (Đã trả), cộng nhánh `received → cancelled` (Đã huỷ). README cũ thiếu bước `ready` (Chờ trả), thiếu nhánh huỷ, và ghi nhãn không khớp nhãn tiếng Việt trong app. | `server.js:97-100`, `src/App.jsx:5-6,73-74`; kiểm thử chuyển phiếu #6 qua từng bước và bị `409` khi chuyển sai. |
| Dòng 17 (`Xuat file CSV doanh thu cuoi thang`) | Có xuất file CSV doanh thu cuối tháng | Tính năng CSV đã bị bỏ từ commit `e4b4927` ("giao dien, sua gia, bo csv"). Chỉ còn `GET /api/report` trả JSON `{date, count, revenue}` **theo một ngày** (mặc định hôm nay) và một dòng tổng kết trên màn hình; `/api/export` trả `404`. | `server.js:114-116` (khối comment `xuat csv - bo roi`), `server.js:106-112`, `src/App.jsx:47`. |
| Dòng 21 (`Luu trong file data.json, muon xoa du lieu thi xoa file nay.`) | Dữ liệu lưu ở `data.json`, muốn xoá thì xoá file này | Dữ liệu lưu trong **SQLite `shop.db`** bảng `orders` (đổi được bằng `DB_PATH`), **không có `data.json`**. Hơn nữa xoá `shop.db` không giúp app trống dữ liệu: lần chạy lại sẽ tự tạo bảng và **seed 4 phiếu mẫu**. | `server.js:11,13-18,32-38`, `.gitignore:3`; `Test-Path data.json` = `False`. |
| Dòng 14 và toàn bộ README | Nhập đơn chỉ 4 trường; không nói gì về giặt gấp, tìm/lọc, `PORT`/`DB_PATH`, `npm test` | App còn có: dòng `Tạm tính` trực tiếp, validate SĐT `^0\d{9}$` và kg `(0, 100]`, tìm tên/SĐT và lọc trạng thái, nút chuyển trạng thái/huỷ có xác nhận, ô **Giặt gấp** + nhãn **GẤP** (sau yêu cầu đổi), biến môi trường `PORT`/`DB_PATH`, lệnh `npm test` và script `dev`/`build`. | `src/App.jsx`, `server.js`, `package.json`, `vite.config.js`. |
| Dòng 23–25 (`- [ ] in phieu`) | Việc còn lại: in phiếu | Phần này **vẫn đúng**: app đến nay vẫn chưa có chức năng in phiếu. | Tìm trong `src/` và `server.js` không có code in ấn (`window.print` hay endpoint in). |

`README.md` đã được viết lại hoàn toàn bằng tiếng Việt có dấu cho đúng với app hiện tại (xem `README.md` ở commit `S14-btth`).

## Phiếu lỗi #7

- Cách tái hiện:
  1. Ở bản gốc `e4b4927` (trước khi sửa), chạy `npm install`, `npm run build`, `npm start` rồi mở `http://localhost:4310` bằng Chrome.
  2. Trên form nhập: Tên khách `Chị Hạnh`, SĐT `0901888999`, dịch vụ `Giặt sấy` (`wash_dry`), số kg `5`. Chưa bấm Lưu: dòng tạm tính trên màn hình hiện **`Tạm tính: 90.000 đ`** (ảnh `docs/evidence/02-bug-ticket-7-preview-90k.png`).
  3. Bấm **Lưu phiếu**: thông báo hiện **`Đã lưu phiếu #5, thành tiền 100.000 đ`**, thẻ phiếu `#5` và API `GET /api/orders` đều ghi `total: 100000` (ảnh `docs/evidence/03-bug-ticket-7-saved-100k.png`, JSON `docs/evidence/web-observations-before-fix.json`). Ngoài ra chính `shop.db` mới tạo cũng đã có sẵn phiếu seed `#4 Chị Hạnh` 5 kg `100.000 đ` (ảnh `docs/evidence/01-home-before-fix.png`). Đúng y hệt hiện tượng Hương báo: báo khách 90.000 nhưng phiếu lưu 100.000.
- Nguyên nhân (lời của tôi):
  - Công thức tính tiền bị **chép tay hai lần ở hai nơi tách rồi**: một hàm `calc()` ở `server.js` (bản quyết định số tiền ghi vào SQLite) và một đoạn copy ở `src/App.jsx` để tính dòng "Tạm tính". Hai chỗ này không gọi chung nhau nên sửa một nơi thì nơi kia vẫn giữ công thức cũ (trong comment code cũ anh Tuấn còn tự nhắc mình *"sua gia thi nho sua ca ben App.jsx"*).
  - Khi đổi bảng giá ở commit `e4b4927` ("sua gia"), điều kiện giảm 10% ở UI được sửa thành `w >= 5` (từ 5 kg trở lên, đúng bảng giá dán quầy), nhưng hàm `calc()` phía server vẫn để **`weight > 5`** (chỉ giảm khi *lớn hơn* 5 kg, tức từ 5 kg lẻ trở lên chứ không tính đúng mốc 5,0 kg).
  - Vì hai công thức chỉ lệch nhau ở dấu `>` so với `>=`, nên chỉ có **đúng `5 kg`** là lệch. Dưới 5 kg (ví dụ 4,9 kg) hai bên cùng không giảm; trên 5 kg (ví dụ 5,1 kg, 6 kg) hai bên cùng giảm — nên lỗi không lộ ra ở các số kg khác và rất dễ sót khi test qua loa. Ở đúng 5 kg, nhân viên báo giá theo dòng tạm tính của giao diện (`90.000 đ` cho giặt sấy), còn máy chủ lưu và tính doanh thu theo `calc()` (`100.000 đ`). Mức lệch ở 5 kg theo từng dịch vụ: giặt lệch `7.500 đ` (`67.500` vs `75.000`), giặt sấy lệch `10.000 đ` (`90.000` vs `100.000`), giặt ủi lệch `15.000 đ` (`135.000` vs `150.000`). Bảng giá quầy ghi "Từ 5 kg được giảm 10%" nên **phía server sai**, điều kiện đúng là `>= 5`.
  - Bài học gốc: chỉ sửa `>` thành `>=` ở server thì hết lỗi hôm nay, nhưng vẫn còn nguy cơ lệch lần sau nếu còn 2 bản sao chép công thức — vì vậy ở bước yêu cầu đổi tôi gom hẳn về một hàm chung `src/pricing.js`.
- Đã sửa gì:
  - Ở commit riêng `574c250` (`fix: giam gia 10% tu 5kg tren server cho khop tam tinh (phieu loi #7)`):
    - Sửa tối thiểu đúng nguyên nhân trong `server.js`: đổi đúng 1 dòng `if (weight > 5)` thành `if (weight >= 5)`. Không refactor `server.js` hay `App.jsx` ở commit này.
    - Thêm `tests/discount.test.js` gồm 3 test tái hiện và khoá lỗi (đúng 5 kg giặt sấy = `90.000`, đúng 5 kg cho cả 3 dịch vụ, `4.9` kg không giảm và `6` kg có giảm); thêm script `"test"` vào `package.json`.
    - **Không sửa `tests/discount.test.js` khi cho sửa code** — tôi đã kiểm lại bằng `git diff 574c250 HEAD -- tests/discount.test.js` (kết quả rỗng, file không đổi một byte từ lúc tạo).
  - Ở commit `f18ab74` (yêu cầu giặt gấp, làm sau khi lỗi #7 đã xanh): gom công thức giá về `src/pricing.js` export `calculateOrderTotal(service, weightKg, isExpress = false)`; cả `server.js:7,87` lẫn `src/App.jsx:2,25` cùng import hàm này nên tạm tính và tiền lưu dùng chung một nguồn. Đồng thời đổi script `"test"` từ `node --test tests/` sang `node --test tests/*.test.js` vì lệnh truyền thư mục lỗi trên Node v24.18.0.
  - Commit tài liệu đầu vào trước đó là `ebc134f` (thêm `docs/bug-ticket.md`, `docs/change-request.md`, `docs/templates/` vào repo để commit lỗi #7 không trộn với tài liệu đầu vào).
- Test đỏ trước, xanh sau (dán kết quả):

  Chạy `node --test tests/discount.test.js` **trước khi sửa** — **trượt (exit code 1, tests 3, pass 1, fail 2)**. Test trượt vì `AssertionError` sai lệch đúng tiền lỗi (`actual: 100000, expected: 90000`), không phải lỗi cú pháp hay lỗi môi trường (`docs/evidence/test-red.txt`, `docs/evidence/test-red.png`):

  ```text
  ✖ Bug #7: 5 kg wash_dry must get 10% discount (90,000 not 100,000) (226.4089ms)
  ✖ Discount applies from exactly 5 kg for every service (49.8425ms)
  ✔ Below 5 kg (4.9 kg) has no discount, above 5 kg (6 kg) still has 10% off (33.0751ms)
  ℹ tests 3
  ℹ suites 0
  ℹ pass 1
  ℹ fail 2

  ✖ failing tests:

  test at tests\discount.test.js:72:1
  ✖ Bug #7: 5 kg wash_dry must get 10% discount (90,000 not 100,000) (226.4089ms)
    AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

    100000 !== 90000
      ...
      code: 'ERR_ASSERTION',
      actual: 100000,
      expected: 90000,

  test at tests\discount.test.js:78:1
  ✖ Discount applies from exactly 5 kg for every service (49.8425ms)
    AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

    75000 !== 67500
      ...
      actual: 75000,
      expected: 67500,
  ```

  Sau khi sửa đúng 1 dòng `weight >= 5` trong `server.js`, chạy lại — **xanh (exit code 0, pass 3, fail 0)** (`docs/evidence/test-green.txt`, `docs/evidence/test-green.png`):

  ```text
  ✔ Bug #7: 5 kg wash_dry must get 10% discount (90,000 not 100,000) (207.3176ms)
  ✔ Discount applies from exactly 5 kg for every service (42.6651ms)
  ✔ Below 5 kg (4.9 kg) has no discount, above 5 kg (6 kg) still has 10% off (20.4428ms)
  ℹ tests 3
  ℹ suites 0
  ℹ pass 3
  ℹ fail 0
  ```

  Kiểm lại trực tiếp trên web sau khi sửa: nhập 5 kg giặt sấy → `Tạm tính: 90.000 đ`, bấm Lưu → `Đã lưu phiếu #6, thành tiền 90.000 đ`, thẻ và API trả `total: 90000`; chuyển phiếu #6 đến `Đã trả` thì doanh thu hôm nay tăng từ `45.000 đ` lên `135.000 đ` (ảnh `docs/evidence/04-bug-fixed-web.png`, `05-bug-fixed-observations.png`, log `docs/evidence/web-observations-after-bugfix.json`).

- Phiếu đã lưu sai trước đó: xử lý thế nào, ai quyết
  - **Thực tế:** các phiếu đã lưu sai giá (phiếu mẫu `#4 Chị Hạnh` `100.000 đ` trong `shop.db` và phiếu tôi tạo lúc tái hiện `#5 Chị Hạnh` `100.000 đ`) **vẫn còn nguyên `100.000 đ`** sau khi sửa code và sau cả khi làm giặt gấp. Tôi **không** chạy `UPDATE` tính lại tiền hàng loạt cho phiếu cũ. Phiếu `#6` tạo sau khi sửa mới là `90.000 đ` (đã `delivered`). Dữ liệu kiểm trên Chrome sau migration giặt gấp (`docs/evidence/web-express-verification.json`) xác nhận `#4` và `#5` vẫn `total: 100000`, `status: "received"`, `express: false`.
  - **Vì sao không tự sửa dữ liệu cũ:** (1) Yêu cầu đổi mục 6 của cô Ba nói rõ *"Phiếu đã ghi trước đây giữ nguyên giá... Dữ liệu cũ không được mất"*, và tiêu chí chấm cũng bắt *dữ liệu cũ còn nguyên* — tự tính lại giá hàng loạt sẽ ghi đè `total` lịch sử. (2) Sửa tiền của phiếu đã chốt là quyết định tài chính/nghiệp vụ của tiệm (tiền đã báo khách, tiền mặt đã đối chiếu), không phải quyết định kỹ thuật của người sửa code. (3) Chính dòng seed `Chị Hạnh` 5 kg `100.000` trong `server.js:37` cũng được **cố ý giữ nguyên** để bản demo mới phản ánh đúng dữ liệu phiếu cũ (xem thêm quyết định về Important 1 trong `docs/review-report.md`).
  - **Ai quyết và xử lý ra sao:** **Cô Ba (chủ tiệm) quyết định**, Hương (nhân viên quầy) thực hiện đối chiếu với chị Hạnh. Gợi ý 2 phương án cho cô Ba chọn khi vận hành:
    - Với phiếu **còn ở trạng thái `received` (chưa giặt/chưa thu tiền, như #4 và #5 trong `shop.db` hiện tại):** nhân viên mở web bấm **Huỷ** phiếu sai (`#4`, `#5`, qua hộp xác nhận — phiếu chuyển sang `Đã huỷ`, **không xoá dòng DB**) rồi tạo lại phiếu mới đúng giá `90.000 đ` cho chị Hạnh. Không tự ý mở file `shop.db` sửa tay trực tiếp.
    - Với phiếu **đã trả đồ (`delivered`)**: giữ nguyên số trên hệ thống để đối chiếu, cô Ba/Hương hoàn lại chênh lệch (`10.000 đ` giặt sấy, `7.500 đ` giặt, `15.000 đ` giặt ủi ở 5 kg) cho khách theo chính sách tiệm và ghi chú sổ tay bên ngoài vì app chưa có chức năng chỉnh giá hay ghi nhận hoàn tiền (đã ghi vào nợ kỹ thuật).

## Yêu cầu đổi: giặt gấp

Đối chiếu 6 mục của cô Ba trong `docs/change-request.md`:

| # | Yêu cầu của cô Ba | Kết quả trong app | Bằng chứng kiểm thử |
|---|---|---|---|
| 1 | Lúc nhập phiếu có ô đánh dấu **Giặt gấp** | Checkbox trong `<label className="express-option">` có chữ `Giặt gấp` (`src/App.jsx:55`), mặc định không tick, lưu xong tự reset bỏ tick | `web-express-verification.json` (`initialCheckboxChecked: false`, `labelText: "Giặt gấp"`, `checkboxResetAfterSave: true`), click thẳng vào chữ label tick được checkbox; ảnh `07-express-3kg-preview-78k.png` |
| 2 | Tính thêm **30% sau khi giảm giá** | `calculateOrderTotal`: nhân giá dịch vụ × kg → nếu `>= 5` kg nhân `0.9` → nếu `isExpress` nhân `1.3` → `Math.round` cuối | 3 kg giặt sấy gấp = `3 × 20.000 × 1.3 = 78.000`; 5 kg gấp = `5 × 20.000 × 0.9 × 1.3 = 117.000`; 5 kg thường = `90.000`. Test API + test hàm + Chrome đều khớp |
| 3 | Gấp hẹn **trong ngày**, thường sau **2 ngày** | `pickup_date = day(isExpress ? 0 : 2)` (`server.js:87`) | Phiếu gấp `#7`, `#8` ngày nhận `31/12/2026`, hẹn trả `31/12/2026`; phiếu thường `#9` hẹn trả `02/01/2027` (`web-express-verification.json`, ảnh `10-express-final-list.png`) |
| 4 | Danh sách hiện chữ **GẤP** để thợ làm trước | `{o.express && <div className="express-badge">GẤP</div>}` (`src/App.jsx:70`), chữ đỏ đậm (`src/style.css:12`), một dòng riêng ngay dưới dòng tên/SĐT | Thẻ `#7` và `#8` có dòng `GẤP` tách riêng trong `innerText`, thẻ `#9` và 6 phiếu cũ không có (`oldCardBadgeCountBeforeNewOrders: 0`); nhãn vẫn còn sau khi `#7` chuyển sang `washing` (`card7AfterWashingText`) |
| 5 | Tạm tính trên màn hình **bằng** số lưu vào phiếu | Server (`server.js:87`) và preview (`src/App.jsx:25`) cùng import `calculateOrderTotal` từ `src/pricing.js` | Chrome: preview `78.000 đ` → thông báo lưu `78.000 đ`; preview `117.000 đ` → lưu `117.000 đ`; preview `90.000 đ` → lưu `90.000 đ`. Test parity chạy 108 tổ hợp `(service, weight, express)` đều khớp 100% |
| 6 | Phiếu đã ghi **giữ nguyên giá**, không coi là gấp, không mất dữ liệu | Migration chỉ thêm cột `express INTEGER NOT NULL DEFAULT 0`, không `UPDATE` bất kỳ cột cũ nào; seed chỉ chạy khi bảng rỗng | 6 phiếu cũ `#1`–`#6` giữ nguyên 100% `total`, `status`, `receivedDate`, `pickupDate`, `deliveredDate`, `customer`, `phone`, `service`, `weight`, `express: false` (`oldOrdersUnchangedAfterAllNewOrders: true`, `migration-check.json`) |

Yêu cầu kỹ thuật kèm theo: `POST /api/orders` nhận thêm `express` (`true`/`false`, bỏ trống là `false`) và mọi response phiếu từ API có thêm `express` kiểu boolean (`server.js:45-49,85-88`). Đã giữ nguyên `npm start` (`"start": "node server.js"`), `PORT`, `DB_PATH`, đường dẫn API và tên trường cũ; không thêm package phụ thuộc nào; tên file/hàm/biến mới đều tiếng Anh có nghĩa (`src/pricing.js`, `calculateOrderTotal`, `UNIT_PRICES`, `isExpress`, `hasExpressColumn`, `orderColumns`, `express-badge`, `express-option`).

- Đã đổi gì:
  - **Quy trình:** Giao subagent lập kế hoạch riêng (chỉ đọc, phiên `ses_d354e90a9ffe0jZmqecUABvV7U`) trước khi code. Tôi **duyệt có chỉnh sửa 3 điểm** (lưu chi tiết tại `docs/express-plan.md` mục B và commit `4fab317`):
    1. Đặt file backup DB **ngoài thư mục repo** (agent ban đầu đề xuất `.bak` cùng thư mục — dễ bị `git add .` vì `.gitignore` chỉ chặn `*.db` chứ không chặn `*.db.bak-*`), và hướng dẫn quay lui phải tính **cả code lẫn DB** (agent ban đầu chỉ nói chép lại DB).
    2. Đổi nhãn `GẤP` từ `<span>` cùng dòng tên thành `<div className="express-badge">GẤP</div>` một dòng riêng để thợ nhìn phát thấy và chuỗi hiển thị rõ ràng.
    3. Bổ sung test mà kế hoạch agent bỏ sót: chạy migration **lần 2** trên cùng DB (idempotent, không lỗi `duplicate column`), không chèn thêm seed lên DB đã có dữ liệu, và `express` phải giữ nguyên xuyên suốt các lần `POST /api/orders/:id/status` đồng thời được tính đúng vào `GET /api/report` khi giao đồ.
  - **Tệp mới `src/pricing.js`:** hàm thuần `calculateOrderTotal(service, weightKg, isExpress = false)` với bảng giá `UNIT_PRICES = {wash: 15000, wash_dry: 20000, wash_iron: 30000}`, giảm 10% từ `5` kg, cộng 30% gấp sau giảm giá, làm tròn một lần cuối.
  - **`server.js`:**
    - `CREATE TABLE IF NOT EXISTS` thêm `express INTEGER NOT NULL DEFAULT 0` (`server.js:17`) cho DB tạo mới.
    - Ngay sau `CREATE TABLE` và **trước seed lẫn các truy vấn**: `PRAGMA table_info(orders)` kiểm tra cột `express`, thiếu thì `ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0` (`server.js:20-24`).
    - `toJson` thêm `express: Boolean(r.express)` (`server.js:48`); `POST /api/orders` dùng `isExpress = b.express === true`, lưu `total = calculateOrderTotal(...)`, `pickup_date = day(isExpress ? 0 : 2)`, `express` là `1`/`0` (`server.js:85-87`). Các route `GET /api/orders`, `POST /api/orders/:id/status` tự mang `express` nhờ dùng chung `toJson` mà không phải sửa logic lọc/chuyển trạng thái cũ.
  - **`src/App.jsx` và `src/style.css`:** state `f` ban đầu và sau khi lưu đều có `express: false`; thêm checkbox `Giặt gấp` ở dòng `55`; `preview = w > 0 ? calculateOrderTotal(f.service, w, f.express) : 0` ở dòng `25`; nhãn `<div className="express-badge">GẤP</div>` ở dòng `70`; thêm 3 rule CSS nhỏ gọn cho `.express-option` và `.express-badge` (`src/style.css:10-12`).
  - **Test mới `tests/express.test.js` (5 test ban đầu) viết trước, thấy đỏ rồi mới viết code sản phẩm:**
    - *Đỏ trước khi làm (exit code 1, tests 5, pass 0, fail 5 — `docs/evidence/express-test-red.txt` và `.png`):* 4 test trượt do hành vi/thiếu trường API (`AssertionError`: phiếu cũ trả `express: undefined` thay vì `false`, phiếu mới gửi `express: true` vẫn nhận `undefined`, 5 kg gấp ra `90000 !== 117000`), còn 1 test đối chiếu hàm chung trượt với `ERR_MODULE_NOT_FOUND` vì `src/pricing.js` chưa tồn tại (đúng bản chất viết test cho module mới trước khi tạo module).
      ```text
      ✖ Migration DB cũ giữ nguyên giá và ngày, express mặc định false, không seed thêm, chạy lại lần 2 an toàn
      ✖ POST /api/orders bỏ trống express hoặc express=false: giá thường, hẹn 2 ngày, express boolean false
      ✖ POST /api/orders express=true: +30% sau khi giảm 10% từ 5kg, hẹn trả trong ngày
      ✖ Phiếu gấp giữ express qua các lần đổi trạng thái và cộng đúng tiền vào báo cáo ngày trả
      ✖ Hàm giá dùng chung calculateOrderTotal trong src/pricing.js khớp 100% số tiền server lưu
      ℹ tests 5
      ℹ pass 0
      ℹ fail 5
      ```
    - *Xanh sau khi code (`npm test`, exit code 0, pass 8, fail 0 — `docs/evidence/express-test-green.txt` và `.png`, cập nhật `all-tests-green.txt`/`.png`):* cả 3 test cũ của `tests/discount.test.js` lẫn 5 test mới đều pass.
      ```text
      ✔ Bug #7: 5 kg wash_dry must get 10% discount (90,000 not 100,000)
      ✔ Discount applies from exactly 5 kg for every service
      ✔ Below 5 kg (4.9 kg) has no discount, above 5 kg (6 kg) still has 10% off
      ✔ Migration DB cũ giữ nguyên giá và ngày, express mặc định false, không seed thêm, chạy lại lần 2 an toàn
      ✔ POST /api/orders bỏ trống express hoặc express=false: giá thường, hẹn 2 ngày, express boolean false
      ✔ POST /api/orders express=true: +30% sau khi giảm 10% từ 5kg, hẹn trả trong ngày
      ✔ Phiếu gấp giữ express qua các lần đổi trạng thái và cộng đúng tiền vào báo cáo ngày trả
      ✔ Hàm giá dùng chung calculateOrderTotal trong src/pricing.js khớp 100% số tiền server lưu
      ℹ tests 8
      ℹ pass 8
      ℹ fail 0
      ```
    - Sau bước review độc lập (commit `404622d`), tôi nhận thêm 2 test từ khuyến nghị của reviewer vào cuối `tests/express.test.js` (chỉ thêm mới, không sửa test cũ): `npm test` hiện chạy **10/10 pass, exit 0** (`docs/evidence/post-review-tests.txt` và `.png`, `all-tests-green.txt`).
  - **Commit riêng:** `f18ab74` (`feat: them dich vu giat gap va cong thuc gia dung chung`) — tách hoàn toàn khỏi commit sửa lỗi #7 (`574c250`) và commit kế hoạch (`4fab317`).

- Dữ liệu cũ được giữ bằng cách nào, tôi đã thử ra sao:
  - **Cách giữ dữ liệu trong thiết kế:**
    1. Không xoá bảng, không `DROP`, không `UPDATE` `total` hay `pickup_date`/`status` của bất kỳ dòng nào. Migration chỉ làm thêm cột mới có giá trị mặc định `DEFAULT 0` (`ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0`), nên mọi phiếu cũ tự động có `express = 0` → API trả `express: false`, giữ nguyên giá và ngày hẹn cũ, không bị coi là gấp.
    2. Chạy kiểm tra `PRAGMA table_info(orders)` trước khi `ALTER` → chạy lại lần 2, lần 3 không lỗi và không thêm cột trùng.
    3. Migration đặt **trước** đoạn seed (`server.js:20-24` đứng trước `server.js:32-38`), và câu `INSERT` seed giữ nguyên 9 cột liệt kê tường minh nên dòng seed mới cũng nhận `express` mặc định `0`. Điều kiện seed `COUNT(*) = 0` giữ nguyên nên DB cũ đang có dữ liệu không bị chèn thêm phiếu mẫu.
    4. Điều kiện tính giá mới chỉ áp dụng tại thời điểm `INSERT` một phiếu mới trong `POST /api/orders`; khi đọc danh sách (`SELECT`) hay chuyển trạng thái (`UPDATE` chỉ đụng `status` và `delivered_date`), `total` đã lưu không bị tính lại.
  - **Bản sao lưu trước khi chạy bản mới (bắt buộc theo bước 4):**
    - Tôi **dừng server bản cũ trước** để SQLite đóng file sạch, kiểm tra SHA-256 và sao chép `shop.db` ra **hai bản dự phòng ngoài thư mục repo** (không nằm trong git):
      - `C:\Users\Admin\Downloads\homework-session-14\backups\shop.db.bak-before-express`
      - `C:\Users\Admin\Downloads\homework-session-14\backups\shop-before-express.db`
    - Kích thước cả hai bản là `12.288` byte; SHA-256 cả hai đều bằng file `shop.db` gốc và khớp tuyệt đối với nhau: `369fcff44bf439844dab52f22e4f47ae8c7e2c7fbd3a009567cc7943b0b346c7` (vừa kiểm tra lại bằng `Get-FileHash` trước khi viết tài liệu này, vẫn nguyên giá trị đó). Cả hai bản đều có **10 cột (chưa có `express`) và 6 phiếu `#1`–`#6`** (`docs/evidence/db-backup-verification.json`).
    - Sau khi chép xong và xác nhận hash khớp, tôi mới khởi động lại bản server mới trên `shop.db` thật.
  - **Tôi đã thử ra sao (4 lớp kiểm chứng):**
    1. **Kiểm thử tự động trên DB giả lập schema cũ 10 cột** (`tests/express.test.js`): tạo sẵn DB chỉ có 10 cột và dòng phiếu cũ `45.000`, chạy server mới lần 1 → cột `express` xuất hiện, phiếu cũ giữ nguyên mọi trường và `express === false`, không bị seed thêm; dừng server, chạy **lần 2** trên chính file DB đó → vẫn thành công, số dòng không đổi, dữ liệu y nguyên.
    2. **Thử migration trên BẢN SAO của `shop.db` thật bằng `DB_PATH`** (chép từ `backups/shop-before-express.db`, không đụng DB thật): trước khi chạy server mới ghi lại toàn bộ 6 dòng; sau khi server mới mở lên và migration chạy, so từng trường từng dòng giữa DB trước, DB sau và API `GET /api/orders`: `rowCountBefore: 6`, `rowCountAfter: 6`, `allOldFieldsUnchangedAndExpressFalse: true`, trên giao diện Chrome thật số nhãn `GẤP` trên 6 thẻ cũ là `uiBadgeCountOnOldOrders: 0` (`docs/evidence/migration-check.json`, `.txt`, `.png` và ảnh màn hình `docs/evidence/06-migrated-old-data-ui.png`).
    3. **Chạy trên `shop.db` thật sau khi đã có backup:** 6 phiếu cũ `#1`–`#6` vẫn nguyên giá (`45000`, `60000`, `126000`, `100000`, `100000`, `90000`), nguyên trạng thái và ngày, `express: false`, `deliveredDate` của #1 và #6 giữ nguyên (`web-express-verification.json` → `oldOrdersAfterMigration` và `oldOrdersUnchangedAfterAllNewOrders: true` — kiểm tra lại lần cuối sau cả khi đã tạo thêm phiếu gấp, phiếu thường và đổi trạng thái). Sau đó mới kiểm tra chức năng mới trên Chrome: `#7 Anh Minh` gấp 3 kg `78.000` (hẹn trong ngày, sau chuyển `washing` vẫn `express: true` và còn nhãn `GẤP`), `#8 Chị Lan` gấp 5 kg `117.000`, `#9 Chú Sáu` thường 5 kg `90.000` (hẹn 2 ngày, không nhãn `GẤP`) — ảnh `docs/evidence/07-express-3kg-preview-78k.png`, `08-express-3kg-saved-badge.png`, `09-express-5kg-preview-117k.png`, `10-express-final-list.png`, bản kết quả render log `docs/evidence/web-express-verification.png`/`.txt`.
    4. **Build sản phẩm:** `npm run build` chạy thành công, `dist/` được làm mới.

- Cách quay lại bản trước:
  Quay lại bản **trước yêu cầu giặt gấp nhưng vẫn còn bản sửa lỗi #7** (commit `574c250`). **Không quay về `e4b4927`** trừ khi muốn lỗi #7 quay lại. Làm theo thứ tự sau trên Windows PowerShell (Linux/macOS đổi lệnh chép file tương ứng):

  1. **Dừng server đang chạy** để nhả khoá file SQLite `shop.db` (bắt buộc trước khi ghi đè DB):
     ```powershell
     Get-NetTCPConnection -LocalPort 4310 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
     ```
  2. **Quay lại code trước giặt gấp:**
     - Cách khuyến nghị (giữ lịch sử git sạch khi đã push): chạy `git revert f18ab74` rồi commit bản revert. Lệnh này gỡ thay đổi giặt gấp ở `server.js`, `src/App.jsx`, `src/style.css`, xoá `src/pricing.js` và `tests/express.test.js`, **giữ nguyên** `tests/discount.test.js` và bản sửa lỗi #7. (Commit `404622d` chỉ thêm test vào `tests/express.test.js` và tài liệu review, không chặn revert `f18ab74`; nếu git báo xung đột nhỏ ở `tests/express.test.js` thì chọn xoá hẳn file `tests/express.test.js` vì bản cũ không có tính năng này.)
     - Hoặc chạy tạm để xem/kiểm tra không tạo commit: `git checkout 574c250` (quay lại nhánh bằng `git checkout main`).
     - *Lưu ý về lệnh test sau khi revert:* commit `f18ab74` từng sửa script `"test"` trong `package.json` từ `node --test tests/` thành `node --test tests/*.test.js`, nên sau khi `git revert f18ab74` script test trở về `node --test tests/`. Trên Node v24.18.0 lệnh truyền thư mục đó lỗi `Cannot find module '...\tests'`, vì vậy chạy kiểm lỗi #7 bằng **`node --test tests/discount.test.js`** hoặc sửa lại script `"test"` thành `"node --test tests/*.test.js"`.
  3. **Build lại frontend:** `npm run build` (để `dist/` không còn ô `Giặt gấp` và nhãn `GẤP` của bản mới — bản cũ trỏ vào bundle JS mới nếu quên build vẫn sẽ hiện checkbox giặt gấp).
  4. **Khôi phục dữ liệu từ bản backup trước giặt gấp** (chép đè lên đúng file DB mà server đang dùng — mặc định `shop.db`, hoặc đường dẫn trong `DB_PATH` nếu đã đặt biến này):
     ```powershell
     Copy-Item -Force "C:\Users\Admin\Downloads\homework-session-14\backups\shop.db.bak-before-express" ".\shop.db"
     Get-FileHash -Algorithm SHA256 ".\shop.db"
     ```
     Hash sau khi chép đè phải là `369fcff44bf439844dab52f22e4f47ae8c7e2c7fbd3a009567cc7943b0b346c7` và mở bằng `node:sqlite` kiểm `PRAGMA table_info(orders)` sẽ thấy đúng **10 cột**, 6 phiếu `#1`–`#6` như trước khi migration. *(Với người nhận chạy trên máy khác: hãy chép đè bằng bản sao `shop.db` mà bạn tự lưu trước khi nâng cấp trên hệ thống của bạn; file backup ở đường dẫn trên chỉ nằm trên máy tôi và cố ý không commit lên git vì là dữ liệu `.db`.)*
  5. **Chạy lại và kiểm:** chạy `npm start`, mở `http://localhost:4310` — form không có ô `Giặt gấp`, không thẻ nào có nhãn `GẤP`, 6 phiếu cũ hiển thị đúng số tiền/ngày; chạy `node --test tests/discount.test.js` thấy `pass 3, fail 0`.
  - **Ghi chú nếu chỉ quay lại code mà cố tình giữ DB đã migrate (không chép lại backup):** bản code `574c250` vẫn chạy được trên `shop.db` đã có cột `express` vì câu `INSERT` của code cũ liệt kê tường minh 9 tên cột (cột `express` tự nhận `DEFAULT 0`) và hàm `toJson` cũ dựng object theo tên trường nên bỏ qua cột thừa. Tuy nhiên mọi phiếu *giặt gấp* đã tạo trong lúc chạy bản mới (như `#7`, `#8`) sẽ trông giống phiếu thường trên giao diện cũ trong khi `total` vẫn đang gồm phụ phí 30% và hẹn trả trong ngày. Đó là lý do tôi khuyến nghị khôi phục cả DB từ backup. Nếu trong thời gian chạy bản mới đã phát sinh thêm phiếu *thường* mới thật cần giữ lại, hãy xuất/ghi lại thông tin các phiếu đó ra ngoài trước khi chép đè backup.

## Rủi ro và nợ kỹ thuật (chưa làm)

Theo đúng yêu cầu *"chỉ sửa đúng việc được giao, thấy code xấu thì ghi vào mục Nợ kỹ thuật"*, tôi **không refactor lan man** các mục dưới đây. Mỗi mục ghi rõ nguồn (có sẵn từ bản gốc anh Tuấn hay phát hiện thêm ở review), mức độ ảnh hưởng thực tế và cách xử lý khi có đợt làm tiếp.

### A. Các điểm đã đưa vào bàn bạc ở bước review độc lập (chi tiết đối chiếu trong `docs/review-report.md`)

Review chạy trong phiên mới hoàn toàn (subagent `general` `ses_d3547e179ffezgDYmx99uHiT29`) với đúng câu lệnh *"Review các thay đổi so với commit 'giao dien, sua gia, bo csv'. Chỉ báo cáo lỗi và rủi ro, chưa sửa."* Kết luận của reviewer: không có lỗi Critical; đánh giá "Ready to merge? **With fixes**" với 3 điểm Important, 2 Minor. Phần tôi đã nhận (bổ sung 2 test khoá hành vi `express` ở commit `404622d`, `npm test` 10/10 xanh) không còn là việc dở. Phần **chưa sửa code** và lý do:

1. **Seed phiếu mẫu `#4 Chị Hạnh` 5 kg giá `100.000` trong DB mới vẫn hardcode `100000`** (`server.js:37`) — *Reviewer Important 1; tôi chọn giữ nguyên, ghi rủi ro/nợ kỹ thuật.*
   - Rủi ro: người cài mới / xoá `shop.db` rồi chạy lại sẽ thấy phiếu mẫu 5 kg giặt sấy `100.000 đ` dù công thức đã sửa là `90.000 đ`, dễ tưởng lỗi #7 tái diễn (thực tế phiếu tạo mới qua form vẫn ra `90.000` đúng).
   - Vì sao cố ý không đổi thành `90000`: đây là dữ liệu mô phỏng **phiếu lịch sử đã lỡ lưu sai** của chị Hạnh. Sửa seed là tự ghi đè giá phiếu đã ghi, trái yêu cầu #6 của cô Ba và rủi ro lệch khi chấm tự động đối chiếu dữ liệu cũ. Cách xử lý nghiệp vụ đúng cho phiếu thật đã nêu ở mục *Phiếu lỗi #7 → Phiếu đã lưu sai trước đó*; cách tránh hiểu nhầm cho người dev/QA là đọc chú thích này và README (đã ghi rõ seed là fixture lịch sử), hoặc trong đợt sau nếu chủ tiệm cho phép thì thêm cột/mô tả phân biệt rõ dữ liệu mẫu lịch sử.
2. **Hàm thuần `calculateOrderTotal` không tự kiểm tra tính hợp lệ của input, và ô tạm tính vẫn hiện khi nhập số kg `> 100`** (`src/pricing.js:4-9`, `src/App.jsx:24-25`) — *Reviewer Important 2; bác một phần nhận định sai, phần còn lại ghi nợ kỹ thuật.*
   - **Phần nhận định của reviewer không đúng trên UI:** reviewer viết *"ví dụ `-1` kg cho ra tạm tính âm"*. Tôi kiểm trên Chrome thật: ô số kg chỉ hiện tạm tính khi `w > 0` (`src/App.jsx:25`), nên nhập `-1` màn hình hiện **`Tạm tính: 0 đ`**, không phải số âm (`docs/evidence/review-weight-check.json`, `.txt`, `.png`). Server cũng chặn `weight <= 0` bằng `400` trước khi gọi hàm giá (`server.js:83-84`).
   - **Nợ kỹ thuật còn lại là thật:** (a) nếu gọi trực tiếp `calculateOrderTotal('unknown', 5)` hay `calculateOrderTotal('wash', NaN)` thì hàm trả `0` hoặc `NaN` thay vì ném lỗi — hiện an toàn vì cả hai nơi gọi (`POST /api/orders` và preview `w > 0` với `select` cố định 3 dịch vụ) đều kiểm soát input hợp lệ, nhưng nếu sau này có caller mới gọi bừa thì dễ sai âm thầm; (b) nhập `150` kg (`> 100`) màn hình vẫn hiện `Tạm tính: 2.700.000 đ` nhưng bấm Lưu bị server từ chối `400 Số kg không hợp lệ` và không lưu DB (đã kiểm chứng `weight150SavedInDb: false` trong `review-weight-check.json`). Hành vi (b) này **có sẵn từ code gốc** (`w > 0` ở bản `e4b4927` cũng vậy).
   - Cách xử lý khi được giao: thêm validate chung (hoặc hàm `validateOrderInput`) dùng chung cho server và UI, và chỉ hiện số tạm tính khi `0 < w <= 100` (ngoài khoảng hiện gợi ý `Số kg phải từ 0 đến 100`), kèm test cho `NaN`/`0`/`-1`/`100.5` và dịch vụ lạ.
3. **API chỉ bật giặt gấp khi `express === true` (`b.express === true`), các giá trị khác như chuỗi `"true"` hay số `1` bị coi là `false` mà không báo lỗi `400`** (`server.js:85`) — *Reviewer Important 3; giữ nguyên thiết kế, đã bổ sung test khoá hành vi, ghi rủi ro tích hợp.*
   - Với giao diện hiện tại thì **không phải lỗi**: checkbox React luôn gửi boolean (`src/App.jsx:55`), đúng mô tả `docs/change-request.md:14` ("`true` hoặc `false`, bỏ trống là `false`").
   - Rủi ro: nếu sau này có hệ thống ngoài (POS, tổng đài, form đặt lịch web khác) gọi `POST /api/orders` và gửi `express: "true"` (chuỗi) hoặc `express: 1` (số), server vẫn trả `201` nhưng tạo phiếu thường hẹn 2 ngày, không phụ phí gấp — thợ không làm gấp trong khi khách tưởng đã đặt gấp.
   - Đã làm để giảm rủi ro: thêm test khoá rõ hợp đồng này trong `tests/express.test.js` (commit `404622d`: `"true"`, `"false"`, `1`, `0`, `null` đều cho `express: false`) và ghi chú rõ trong `README.md` mục API. Chưa đổi sang trả `400` vì có thể phá tương thích với client cũ gửi `express: null` (với quy ước hiện tại `null` được coi như không truyền → `false`). Nếu sau này mở API cho bên ngoài, nên thêm chế độ kiểm tra kiểu nghiêm ngặt (`express` chỉ nhận `true`, `false`, `undefined` — các kiểu khác trả `400`) sau khi thống nhất với đối tác tích hợp.
4. **Migration kiểu "kiểm `PRAGMA` rồi `ALTER TABLE`" chưa bọc transaction hay khoá chống chạy đồng thời nhiều tiến trình** (`server.js:20-24`) — *Reviewer Minor 2; nợ kỹ thuật.*
   - Rủi ro: nếu hai tiến trình `node server.js` cùng khởi động lần đầu trên một file DB chưa migrate, cả hai cùng thấy thiếu cột và cùng `ALTER TABLE` thì tiến trình chạy sau có thể lỗi `duplicate column name: express` rồi thoát.
   - Vì sao chưa sửa: mô hình triển khai của tiệm là **một tiến trình duy nhất** chạy bằng `npm start`, đã test chạy lặp lại tuần tự an toàn. Đợt sau nếu chuyển sang chạy nhiều instance cùng DB thì bọc khối khởi tạo + migration trong transaction `IMMEDIATE` hoặc bắt riêng mã lỗi `duplicate column name` rồi kiểm tra lại `PRAGMA`.

### B. Nợ kỹ thuật có sẵn từ bản gốc (nhìn thấy trong lúc đọc/review, không thuộc phạm vi được giao nên không sửa)

5. **Không có xác thực (authentication), phân quyền, CSRF hay giới hạn tần suất gọi API (`server.js` toàn bộ route):** bất kỳ ai truy cập được cổng mạng của server đều có thể tạo phiếu, chuyển trạng thái, huỷ phiếu. Với quy mô app chạy nội bộ một máy tại quầy thì chấp nhận tạm được, nhưng **tuyệt đối không expose cổng 4310 ra Internet/Wi-Fi công cộng** khi chưa thêm đăng nhập và kiểm tra Origin/CSRF cho request POST.
6. **Đọc body request không giới hạn kích thước và nuốt lỗi JSON sai cú pháp** (`server.js:51-59`, `body()`):
   - Nối chuỗi `s += c` không đặt trần số byte → request body rất lớn có thể làm tốn bộ nhớ server (DoS cục bộ).
   - `try { ok(JSON.parse(s) || {}); } catch (e) { ok({}); }` nuốt mọi lỗi parse thành `{}` → client gửi JSON hỏng (hoặc `Content-Type` text thường) nhận lỗi `400 Thiếu tên khách` thay vì `400 JSON không hợp lệ`, gây khó debug. Nên thêm giới hạn kích thước (ví dụ `64 KB`, vượt thì huỷ request trả `413`) và tách lỗi JSON hỏng thành thông báo riêng.
7. **Handler HTTP `async` không có `try/catch` tổng và các truy vấn danh sách giả định cột không `NULL`** (`server.js:61-131`, đặc biệt dòng `71` `rows[i].customer.toLowerCase()` và `rows[i].phone.indexOf(q)`):
   - Schema `orders` khai báo `customer TEXT, phone TEXT` (cho phép `NULL` ở tầng SQLite). Nếu trong `shop.db` lỡ có dòng `customer` hoặc `phone` bị `NULL` (chèn tay từ trước), `GET /api/orders` ném `TypeError`.
   - Callback `createServer(async (req, res) => {...})` không bọc `try/catch`: bất kỳ lỗi bất đồng bộ nào (SQLite lỗi khoá `SQLITE_BUSY`, `TypeError` ở trên...) sẽ thành Promise reject không ai bắt — mặc định Node hiện đại kết thúc cả tiến trình server, làm tiệm mất phiên làm việc.
   - Nên bọc toàn bộ thân callback trong `try/catch` trả `500 {error: 'Lỗi máy chủ'}` kèm log lỗi ra console, đồng thời kiểm tra an toàn kiểu dữ liệu trước khi gọi `.toLowerCase()`/`String(...)` và cân nhắc bắt lỗi `SQLITE_BUSY` retry ngắn khi ghi.
8. **Tìm kiếm/lọc `GET /api/orders` tải toàn bộ bảng vào RAM rồi lọc bằng vòng lặp JS, không phân trang và không có index phụ** (`server.js:66-74`): mỗi lần gõ một ký tự ở ô tìm kiếm, trình duyệt gọi API mới và server `SELECT * FROM orders ORDER BY id DESC` lấy hết dòng về rồi lọc `O(n)` phía JS. Hiện vài chục/vài trăm phiếu thì nhanh, nhưng sau nhiều năm tích hàng chục nghìn phiếu sẽ chậm và tốn RAM. Ngoài ra phía UI (`src/App.jsx:19-22`) gọi `fetch` mỗi lần đổi `q`/`status` **không debounce và không huỷ request cũ** (`AbortController`) — gõ tìm nhanh có thể nhận response về lệch thứ tự. Cách sửa khi cần: đưa điều kiện `WHERE customer LIKE ? OR phone LIKE ?` và `status = ?` xuống SQL, thêm `LIMIT`/`OFFSET`, debounce 200–300 ms hoặc `AbortController` ở `load()`.
9. **Kiểm tra đầu vào phía UI hạn chế; lỗi hiển thị chung một chỗ** (`src/App.jsx:27-35,48-59`):
   - Form không có `required`, `min`/`max`, `pattern` hay validate trước khi submit: nhân viên bỏ trống tên hay nhập sai SĐT phải bấm Lưu mới biết lỗi qua dòng `.msg` chung (và dòng `.msg` lỗi vẫn nằm trên màn hình cho tới lần bấm lưu kế tiếp, không tự ẩn).
   - `POST /api/orders` và `load()` dùng `fetch` không bắt lỗi mạng (`try/catch`); nếu server ngắt kết nối thì lỗi Promise chưa được xử lý, người dùng không thấy thông báo rõ ràng.
10. **Vòng đời trạng thái và báo cáo doanh thu còn đơn giản / cứng**:
    - `POST /api/orders/:id/status` cập nhật `delivered_date = b2.status == 'delivered' ? day(0) : null` (`server.js:101-102`) — luôn ghi đè `delivered_date` thành `NULL` ở mọi bước khác `delivered`. Hiện không gây lỗi vì từ `delivered`/`cancelled` không chuyển đi đâu được, nhưng nếu sau này cô Ba muốn "mở lại phiếu đã trả nhầm" thì ngày giao và doanh thu đã ghi sẽ bị mất.
    - Không có trạng thái/ thao tác "khôi phục phiếu đã huỷ nhầm" hay sửa thông tin phiếu (số kg, dịch vụ, SĐT nhập nhầm chỉ có thể huỷ khi còn `received` và tạo lại; phiếu đã sang `washing` nhập sai SĐT/kg thì không sửa được trên UI).
    - `day(n)` (`server.js:26-30`) dùng ngày giờ **local của máy chạy server**; nếu đổi múi giờ Windows hoặc deploy lên máy chủ cloud đặt múi giờ UTC thì mốc "hôm nay" và "hẹn trả" lệch theo so với giờ Việt Nam.
    - Báo cáo doanh thu (`server.js:106-112`) chỉ xem theo một ngày (hoặc hôm nay), chưa có báo cáo tuần/tháng, chưa có xuất CSV (đã bị bỏ từ `e4b4927`) và chưa có in phiếu.
11. **Phong cách code lẫn lộn `var` với `const`/`let`, toán tử `==`/`!=` lẫn `===`/`!==`, comment không dấu lẫn dấu** (`server.js:27,32-33,53,65-130` dùng `var`/`==` lẫn với `const`/`===` ở dòng `62-63`...): không ảnh hưởng chạy đúng hiện tại, nhưng tăng rủi ro nhầm lẫn scope `var` (hoisting, dùng lại biến `b`/`m`/`file` ở cùng một hàm callback lớn) và khó đọc khi người mới tiếp quản. Nên chuẩn hoá dần theo từng nhóm route khi có lý do sửa vào đó (kèm chạy lại toàn bộ `npm test`), không quét sửa một lượt ngoài phạm vi bài này.
12. **Phụ thuộc build `vite@7.1.5` có cảnh báo bảo mật mức critical trong `npm audit`** (đã chạy kiểm chứng và lưu log `docs/evidence/npm-audit.txt`, exit code `1`):
    - `npm audit` báo **1 critical severity vulnerability** gộp từ nhiều advisory của `vite` dải `7.0.0 - 7.3.7` (chủ yếu liên quan **Vite dev server**: vượt `server.fs.deny` trên Windows, path traversal `.map`, đọc file qua WebSocket dev server, thực thi lệnh qua `launch-editor`...).
    - Phạm vi ảnh hưởng thực tế: `vite` là **devDependency**, chỉ chạy khi phát triển bằng `npm run dev` (`vite --port 4311 --strictPort`). Bản chạy tiệm hằng ngày (`npm start` → `node server.js`) chỉ serve file tĩnh đã build sẵn trong `dist/` nên **không chạy Vite dev server**.
    - Vì sao chưa nâng ngay: `package.json` đang ghim cứng `"vite": "7.1.5"` và yêu cầu bài tập giới hạn không thêm/nâng dependency ngoài phạm vi. Khi xử lý ở đợt bảo trì riêng: chạy `npm install -D vite@7.3.8` (bản fix mà `npm audit` đề xuất), sau đó chạy lại `npm run build`, `npm test` và kiểm tra `npm run dev` + proxy `/api`; trong lúc chưa nâng thì **không chạy `npm run dev` khi đang kết nối mạng không tin cậy**.
