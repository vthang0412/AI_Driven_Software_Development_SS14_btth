# Kế hoạch yêu cầu đổi: Nhận giặt gấp

- Nguồn yêu cầu: `docs/change-request.md`
- LờI giao cho agent lập kế hoạch: *"Đọc `docs/change-request.md` ... Lập kế hoạch ngắn, nêu rõ cách giữ dữ liệu đang có trong shop.db. Chờ tôi duyệt rồi mới làm."* (Agent chỉ được đọc, chưa sửa code.)
- Ngưởi lập kế hoạch: subagent lập kế hoạch (phiên độc lập, chỉ đọc).
- Ngưởi duyệt: Van Thang (ngưởi nhận bàn giao).
- Ngày duyệt: 31/12/2026.
- **Quyết định: DUYỆT CÓ CHỈNH SỬA (3 điểm chỉnh sửa bên dưới). Chưa sửa code cho tới khi bản duyệt này được commit.**

## A. Tóm tắt kế hoạch agent đề xuất

1. **DB & migration (`server.js`):**
   - Thêm cột `express INTEGER NOT NULL DEFAULT 0` vào `CREATE TABLE IF NOT EXISTS orders`.
   - Migration cho DB cũ: sau `CREATE TABLE IF NOT EXISTS` và **trước** cả đoạn seed lẫn các truy vấn, chạy `PRAGMA table_info(orders)`; nếu chưa có cột `express` thì `ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0` (idempotent, chạy lại an toàn).
   - Không `UPDATE` giá hay ngày của dòng cũ; giữ nguyên điều kiện seed `COUNT(*) = 0` và câu INSERT seed cũ (dùng `DEFAULT 0` cho `express`).
2. **Công thức giá & hẹn trả dùng chung:**
   - Tạo `src/pricing.js` (ESM thuần JS, không JSX) export `calculateOrderTotal(service, weightKg, isExpress = false)`:
     - Đơn giá: `wash` 15.000, `wash_dry` 20.000, `wash_iron` 30.000.
     - Giảm 10% khi `weightKg >= 5` (`total * 0.9`).
     - Cộng thêm 30% sau giảm khi `isExpress` (`total * 1.3`).
     - Làm tròn `Math.round(total)` **một lần ở cuối**.
   - `server.js` import từ `./src/pricing.js`; `src/App.jsx` import từ `./pricing.js` → tạm tính và tiền lưu dùng cùng một hàm.
   - Hẹn trả: gấp `day(0)` (trong ngày), thường `day(2)`.
3. **API:**
   - `POST /api/orders`: `const isExpress = b.express === true;` (bỏ trống/false → `false`), giữ nguyên mọi validate cũ. INSERT thêm cột `express` (`1`/`0`), `total = calculateOrderTotal(...)`, `pickup_date = day(isExpress ? 0 : 2)`. Response `201` trả `toJson` có thêm `express`.
   - `toJson` thêm `express` dạng boolean từ `r.express` (SQLite `0/1`).
   - Giữ nguyên đường dẫn và tên trường cũ ở mọi endpoint; `GET /api/orders`, `/api/orders/:id/status`, `/api/report` không đổi logic.
4. **UI (`src/App.jsx`, `src/style.css`):**
   - State `f` ban đầu và reset sau khi lưu đều có `express: false`.
   - Checkbox `<label className="express-option"><input type="checkbox" ... /> Giặt gấp</label>`.
   - `preview` dùng `calculateOrderTotal(f.service, w, f.express)` khi `w > 0` (ngược lại `0`), giữ nguyên cấu trúc `<span>Tạm tính: <b>{money(preview)}</b></span>`.
   - Danh sách phiếu hiện chữ `GẤP` khi `o.express` là `true`; style CSS nhỏ gọn cho `.express-option` và `.express-badge`.
5. **Test viết trước trong file mới `tests/express.test.js`** (không sửa `tests/discount.test.js`):
   - Chạy trên DB schema cũ chưa có `express` đã chèn sẵn phiếu → sau khi server khởi động: các phiếu còn nguyên `total`, `pickupDate`, `status`, ngày, mỗi phiếu có `express === false`.
   - POST bỏ trống `express` → `express === false`, giá thường, hẹn `day(2)`.
   - POST `express: false` 5 kg giặt sấy → `90.000`, hẹn `day(2)`.
   - POST `express: true` 3 kg giặt sấy → `78.000`, hẹn `day(0)`.
   - POST `express: true` 5 kg giặt sấy → `117.000`, hẹn `day(0)`.
   - Chạy test thấy đỏ trước → implement → chạy toàn bộ `npm test` xanh sau.

## B. Phần tôi (ngưởi duyệt) đánh giá và chỉnh sửa trước khi cho làm

Những điểm **đồng ý ngay**: thứ tự migration trước seed (tránh lỗi `no such column: express`), migration nằm ngoài nhánh seed (DB cũ `COUNT(*) > 0` vẫn được thêm cột), `ALTER TABLE ... DEFAULT 0` không đụng `total` cũ, gom hàm `calculateOrderTotal` dùng chung để triệt tiêu tận gốc kiểu lỗi "sửa server quên sửa App.jsx" của phiếu #7, `b.express === true` chặn kiểu dữ liệu lạ, reset form `express` về `false` sau khi lưu.

Ba điểm **không chấp nhận nguyên văn / yêu cầu sửa lại** trong kế hoạch của agent:

1. **Vị trí file backup và quy trình rollback:**
   - *Agent đề xuất:* chép `shop.db` ra file `.bak` **cùng thư mục repo** (`.\shop.db.bak-...`) và rollback chỉ bằng chép lại file DB rồi `npm start`.
   - *Tôi sửa:* file dự phòng phải để **ngoài thư mục repo** (`../backups/`), vì `.gitignore` chỉ chặn `*.db` còn tệp `shop.db.bak-...` không bị chặn, dễ bị `git add .` đưa vào commit. Quy trình rollback phải ghi rõ **cả code lẫn dữ liệu**: dừng server → `git revert <commit-giat-gap>` (hoặc checkout lại commit `574c250` trước khi làm giặt gấp) → `npm run build` → chép đè lại bản backup `shop.db` → `npm start`. (Lưu ý kỹ thuật: chỉ `git revert` code mà không đổi `shop.db` cũng chạy được vì code cũ INSERT liệt kê tên cột tường minh và `toJson` bỏ qua cột thừa `express`; tuy nhiên các phiếu gấp đã tạo sẽ bị code cũ hiểu nhầm là phiếu thường nên khi quay lại bản trước nên khôi phục cả DB từ backup cho nhất quán.)
2. **Cách hiển thị chữ `GẤP` trong danh sách:**
   - *Agent đề xuất:* `<span className="express-badge">GẤP</span>` đặt cạnh tên/mã phiếu.
   - *Tôi sửa:* đặt `<div className="express-badge">GẤP</div>` thành **một dòng riêng** ngay dưới dòng tên/SĐT (kèm style màu đỏ đậm nổi bật) để thợ giặt nhìn phát thấy ngay và `innerText` của thẻ có đúng dòng `GẤP` (không dính liền vào chuỗi khác gây khó tìm).
3. **Bổ sung 3 ca kiểm thử agent bỏ sót:**
   - **Migration idempotent:** sau khi server lần 1 đã chạy trên DB cũ và thêm cột `express`, dừng server rồi khởi động lại server lần 2 trên **chính file DB đó** → không báo lỗi `duplicate column name`, dữ liệu vẫn nguyên.
   - **Không chèn thêm seed lên DB đã có dữ liệu:** tổng số phiếu trong DB trước khi migrate phải bằng tổng số phiếu sau khi server mới chạy (không tự nhiên thêm 4 phiếu mẫu hoặc mất phiếu).
   - **`express` xuyên suốt các thao tác khác:** phiếu gấp sau khi chuyển trạng thái `received → washing → ready → delivered` qua `POST /api/orders/:id/status` vẫn trả `express === true`, vẫn hiện trong `GET /api/orders` với `express === true`, và khi `delivered` thì `GET /api/report` cộng đúng `total` đã gồm phụ phí gấp. Ngoài ra test thêm `express` được trả đúng trong `GET /api/orders` và bỏ trống `express` trên DB đã migrate mới vẫn là `false`.

## C. Đối chiếu kế hoạch với 6 yêu cầu của cô Ba (`docs/change-request.md`)

| # | Yêu cầu của cô Ba | Kế hoạch đáp ứng ở đâu | Cách kiểm |
|---|---|---|---|
| 1 | Lúc nhập phiếu có ô đánh dấu **Giặt gấp** | Mục A.4: checkbox trong form nhãn `Giặt gấp` | Chụp màn hình web, click label/checkbox và kiểm `checked` |
| 2 | Phiếu gấp tính thêm **30%**, cộng **sau khi** đã giảm giá | Mục A.2: `calculateOrderTotal` nhân `0.9` (nếu `>=5kg`) rồi `1.3`, `Math.round` cuối | Test API + test trực tiếp hàm công thức + kiểm trên web |
| 3 | Phiếu gấp hẹn trả **trong ngày**, phiếu thường sau **2 ngày** | Mục A.2/A.3: `pickup_date = day(isExpress ? 0 : 2)` | Test `pickupDate === day(0)` vs `day(2)`; kiểm dòng "Hẹn trả" trên UI |
| 4 | Danh sách phiếu hiện chữ **GẤP** | Mục A.4 + chỉnh sửa #2: dòng `.express-badge` chữ `GẤP` khi `o.express` | Chụp màn hình danh sách có phiếu GẤP và phiếu thường |
| 5 | Số tạm tính trên màn hình **bằng** số lưu | Mục A.2: cả server lẫn preview import cùng `src/pricing.js` | Test API đối chiếu `calculateOrderTotal`, kiểm chuỗi tạm tính == thành tiền trên Chrome |
| 6 | Phiếu đã ghi **giữ nguyên giá**, không coi là gấp, không mất dữ liệu | Mục A.1: `ALTER TABLE ... DEFAULT 0` chỉ thêm cột, không `UPDATE` | Test migration trên DB schema cũ + kiểm trên `shop.db` thật đã backup |

## D. Ràng buộc bất biến khi thực thi

- Giữ nguyên `npm start` (`"start": "node server.js"`), `PORT`, `DB_PATH`, mọi đường dẫn API và tên trường JSON/SQLite đang có (chỉ thêm cột/trường `express`).
- Không thêm dependency mới vào `package.json` (chỉ dùng `node:http`, `node:sqlite`, `node:test` có sẵn).
- Tên file, hàm, biến mới bằng tiếng Anh có nghĩa (`src/pricing.js`, `calculateOrderTotal`, `hasExpressColumn`, `isExpress`, `tests/express.test.js`).
- Chỉ làm đúng phạm vi yêu cầu giặt gấp + đồng bộ công thức giá; không refactor phần khác, không sửa file `tests/discount.test.js`.
- Commit riêng cho yêu cầu giặt gấp sau khi test xanh và `npm run build` thành công.
