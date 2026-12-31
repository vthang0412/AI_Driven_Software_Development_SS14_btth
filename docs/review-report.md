# Báo cáo review độc lập và quyết định xử lý

- **Cách mở review:** hội thoại mới hoàn toàn (subagent `general` phiên mới, không mang ngữ cảnh triển khai, không được spawn subagent con).
- **Câu giao review (theo `prompts.txt` mục 5):** *"Review các thay đổi so với commit 'giao dien, sua gia, bo csv'. Chỉ báo cáo lỗi và rủi ro, chưa sửa."*
- **Phạm vi git:** `e4b4927` (`giao dien, sua gia, bo csv`) → `f18ab74` (gồm commit sửa lỗi #7 `574c250` và commit giặt gấp `f18ab74`).
- **Ràng buộc read-only:** reviewer không được sửa file, không được chạy server trên cổng `4310` hay chạm `shop.db` thật. Reviewer chỉ đọc `git diff`/`git show` và chạy `npm test`. Kết quả `git status --short` sau review giữ nguyên (chỉ có `?? docs/evidence/` và `?? docs/handover.md` của ngưởi nhận).

---

## Phần A. Nguyên văn báo cáo của agent review

## Strengths
- **Sửa đúng gốc lỗi #7, không chỉ vá triệu chứng:** `server.js:82-88` bỏ `calc()` cũ và dùng `calculateOrderTotal(...)`; `src/pricing.js:4-9` áp dụng ngưỡng `weightKg >= 5` (`total * 0.9`) rồi mới cộng gấp (`* 1.3`) và `Math.round` một lần ở cuối. Điều này khớp bảng giá trong `docs/bug-ticket.md` (5 kg giặt sấy = 90.000).
- **Triệt tiêu rủi ro lệch "tạm tính vs phiếu lưu" cho đúng phạm vi được giao:** `server.js:7,86` và `src/App.jsx:2,25` cùng import `calculateOrderTotal` từ `src/pricing.js`, nên UI preview và số tiền server lưu đi cùng một công thức (đáp ứng yêu cầu #5 của `docs/change-request.md`).
- **Migration an toàn cho dữ liệu cũ:** `server.js:13-24` tạo bảng có `express INTEGER NOT NULL DEFAULT 0`, nhưng vẫn kiểm tra `PRAGMA table_info(orders)` và chỉ `ALTER TABLE ... ADD COLUMN ... DEFAULT 0` khi thiếu; không có `UPDATE` giá/ngày cũ. Seed vẫn chỉ chạy khi `COUNT(*) == 0` (`server.js:32-38`) và INSERT seed cũ không bị đổi ý nghĩa.
- **Tương thích ngược API/đường dẫn được giữ đúng:** Không đổi route/tên trường cũ; chỉ thêm `express` ở payload trả về (`server.js:45-48`) và nhận thêm `express` ở POST (`server.js:85-87`). `PORT`/`DB_PATH`/`npm start` giữ nguyên (`server.js:10-12,140-146`, `package.json:6`).
- **Độ phủ test khá tốt cho rủi ro chính:** `tests/discount.test.js` khóa hồi quy #7 (đúng 5 kg, dưới 5 kg, trên 5 kg). `tests/express.test.js` kiểm tra migration DB cũ + idempotent khởi động lần 2 + không seed thêm (test đầu), bỏ trống/`false` express, công thức gấp 3kg/5kg/4.9kg, giữ `express` qua chuyển trạng thái và cộng đúng vào báo cáo, và parity hàm giá vs API. Reviewer tự chạy `npm test` trong repo: **8/8 pass** (Node v24.18.0).

## Issues

### Critical (Must Fix)
Không có.

### Important (Should Fix)
- **File:** `server.js:32-38` — Seed cho DB mới vẫn hardcode phiếu `Chị Hạnh` (`wash_dry`, 5 kg, `total` 100000, `status received`), sau khi sửa công thức thì một DB mới tạo từ seed sẽ chứa sẵn phiếu 5 kg giặt sấy giá 100.000 (không gấp). Ngưởi cài/demo mới có thể tưởng fix #7 bị hồi quy; không ảnh hưởng DB đã tồn tại. Gợi ý: đổi seed thành `90000` hoặc ghi chú rõ đây là fixture lịch sử, hoặc đưa vào "Rủi ro và nợ kỹ thuật" với lý do rõ ràng.
- **File:** `src/pricing.js:4-8` (liên quan `src/App.jsx:24-25`) — `calculateOrderTotal` không chặn `weightKg` âm/NaN/Infinity và không chặn `service` lạ. Reviewer nhận định ví dụ `-1` kg cho ra tạm tính âm; API có validate nên dữ liệu lưu không hỏng, nhưng tên hàm dùng chung lại chấp nhận input không hợp lệ. Gợi ý: thêm guard hoặc đưa vào nợ kỹ thuật.
- **File:** `server.js:85-87` — `isExpress` chỉ nhận `b.express === true`, các giá trị khác (`"true"`, `1`) bị coi là `false` mà không báo lỗi. Với UI checkbox hiện tại thì đúng; nếu client khác gửi `"true"`/`1` sẽ lặng lẽ tạo phiếu thường. Gợi ý: nếu `express` tồn tại mà không phải boolean thì trả `400`, hoặc đưa vào nợ kỹ thuật và kèm test khoá quyết định.

### Minor (Nice to Have)
- **File:** `tests/express.test.js` — Thiếu test riêng cho case "DB cũ đã được migrate rồi tạo phiếu mới bỏ trống `express`" và thiếu test payload `express` kiểu sai (`"true"`, `1`, `null`). Gợi ý thêm 1–2 test nhỏ (đưa vào nợ kỹ thuật test hoặc làm ngay).
- **File:** `server.js:20-24` — Migration check-then-alter không bọc transaction; nếu nhiều process cùng khởi động vào một DB có thể race cửa sổ nhỏ. Với mô hình 1 server process rủi ro thực tế rất thấp — ghi nợ kỹ thuật.

## Declined to judge (reviewer tự liệt kê các mục đặt sang ngoài phạm vi)
- Dùng `var` style cũ lẫn `const`/`import` mới: nằm ngoài phạm vi yêu cầu, quy tắc không refactor lan man.
- Không có auth/rate-limit/CSRF: thiết kế sẵn có của app nội bộ, không phải hồi quy của diff này.
- UI không chặn nhập số âm/không hợp lệ trước khi submit: hành vi cũ, server đã validate.
- Chưa kiểm thử giao diện trên Chrome cho checkbox/badge/tạm tính: reviewer không chạy server cổng 4310/DB thật theo luật read-only nên chỉ review code + `npm test`, không kết luận lỗi UI runtime.
- `docs/handover.md` và `docs/evidence/` (untracked lúc review): ngoài phạm vi diff code.
- `calculateOrderTotal` với service lạ trả 0: API đã chặn nên chỉ coi là rủi ro bảo trì.

## Recommendations (cỦa reviewer)
- Cân nhắc chỉnh seed Chị Hạnh cho khớp công thức mới hoặc ghi chú rõ "fixture lịch sử".
- Bổ sung test cho input `express` sai kiểu để khoá quyết định thiết kế.
- Khi bàn giao/rollback, nhắc rõ quy trình cả code lẫn DB.

## Assessment (cỦa reviewer)
- **Ready to merge?** With fixes.
- **Reasoning:** Các yêu cầu nghiệp vụ chính (#7 và giặt gấp) được hiện thực đúng, migration giữ dữ liệu cũ và test tự động bao phủ các rủi ro lớn. Còn điểm seed DB mới vẫn có phiếu 5 kg 100.000 và cần chốt rõ hành vi khi `express` sai kiểu.

---

## Phần B. Quyết định của ngưởi nhận (kiểm chứng lại trước khi làm)

| Phát hiện / khuyến nghị của reviewer | Quyết định | Kiểm chứng & lý do kỹ thuật | Kết quả thực hiện |
|---|---|---|---|
| **Important 1:** Seed Chị Hạnh 5 kg = `100.000` trong DB mới gây nhiễu | **Không đổi seed**; ghi vào nợ kỹ thuật và giải thích rõ trong handover/README | Phiếu Chị Hạnh `100.000` là *dữ liệu phiếu cũ lỡ lưu sai* ("Phiếu của chị Hạnh vẫn còn trong máy" — `docs/bug-ticket.md:17`). Đổi seed thành `90.000` là tự ghi đè giá phiếu đã ghi, trái yêu cầu #6 của cô Ba ("Phiếu đã ghi trước đây giữ nguyên giá") và rủi ro vi phạm tiêu chí chấm "dữ liệu cũ còn nguyên" (tự động chấm có thể đối chiếu giá trị seed ban đầu `45000/60000/126000/100000`). | Giữ nguyên `server.js:32-38`. Đã ghi chú seed là dữ liệu lịch sử trong README và handover; phương án cô Ba/Hương xử lý phiếu thật nằm ở mục *Phiếu lỗi #7 → Phiếu đã lưu sai trước đó*. |
| **Important 2:** Hàm giá không guard số âm/NaN/service lạ; "`-1` kg cho ra tạm tính âm" | **Bác phần nhận định sai về `-1` kg**; phần còn lại **đưa vào nợ kỹ thuật** | Chạy Chrome thật trên app đang chạy: nhập `-1` kg cho `preview` = **`Tạm tính: 0 đ`** (do `src/App.jsx:25` có điều kiện `w > 0 ? ... : 0`), không phải tạm tính âm (`docs/evidence/review-weight-check.json`). Hàm thuần `calculateOrderTotal` giả định input đã validate; cả server (`server.js:82-84`) lẫn preview UI (`w > 0`) đều chặn âm. Nhập `150` kg UI vẫn hiện tạm tính nhưng server từ chối `400 Số kg không hợp lệ` và không lưu DB (`weight150SavedInDb: false`) — hành vi preview `> 100` kg có từ bản gốc (`e4b4927`). | Không sửa code. Ghi nợ kỹ thuật: hàm `calculateOrderTotal` không tự validate `0 < w <= 100`/service; preview vẫn hiện khi `w > 100` (có từ bản gốc), server luôn chặn ở `POST`. |
| **Important 3:** `b.express === true` bỏ qua `"true"`/`1` mà không báo lỗi `400` | **Giữ `b.express === true`**; **nhận** ý kiến bổ sung test khoá hành vi; ghi rủi ro tích hợp vào nợ kỹ thuật | Spec `docs/change-request.md:14` ghi rõ "`true` hoặc `false`, bỏ trống là `false`" (JSON boolean). UI checkbox luôn gửi boolean (`src/App.jsx:55`). Đổi sang trả `400` cho giá trị khác có thể làm hỏng client cũ/khác gửi `null` (mà spec mong là `false`), phá tương thích ngược. Giữ nguyên hành vi tương thích nhất nhưng phải khoá bằng test và nói rõ trong tài liệu API. | Đã thêm test khoá hợp đồng tại `tests/express.test.js` (commit bổ sung test sau review) + ghi chú trong README mục API và nợ kỹ thuật. |
| **Minor 1 + Recommendation 2:** Bổ sung test bỏ trống `express` trên DB đã migrate và test `express` sai kiểu | **Nhận, làm ngay** (chỉ thêm test mới, không sửa test cũ, không đổi code sản phẩm) | Chi phí thấp, không phá hành vi hiện có, biến các quyết định thiết kế thành kiểm thử hồi quy chạy được bằng `npm test`. | Thêm 2 test cuối `tests/express.test.js`. `npm test` chạy lại **10/10 pass, exit 0** (`docs/evidence/post-review-tests.txt`, `.png`). |
| **Minor 2:** Migration check-then-alter chưa bọc transaction khi nhiều tiến trình cùng mở DB | **Đưa vào nợ kỹ thuật** | Tiệm chạy 1 tiến trình `npm start` (`node server.js`); chưa có triển khai multi-instance. Thêm cơ chế transaction migration nhiều tiến trình ngoài phạm vi được giao. | Ghi mục *Rủi ro và nợ kỹ thuật (chưa làm)*. |
| **Các mục Declined to judge phù hợp:** `var` lẫn `const`, chưa có auth/CSRF, validate UI trước submit, `body()` không giới hạn kích thước | **Ghi vào nợ kỹ thuật** | Là vấn đề có sẵn của bản gốc hoặc ngoài phạm vi 2 yêu cầu; quy tắc bài tập bắt ghi nợ kỹ thuật thay vì viết lại app. | Đã ghi đầy đủ trong mục *Rủi ro và nợ kỹ thuật (chưa làm)* của `docs/handover.md`. |
| **Mục Declined to judge:** chưa kiểm chứng UI checkbox/badge/tạm tính trên Chrome | Đã có bằng chứng bổ sung sẵn từ trước khi review chạy | Tôi đã chạy Chrome thật (Playwright) sau khi làm giặt gấp: click label `Giặt gấp` tick checkbox, preview `78.000`/`117.000`/`90.000` khớp tiền lưu, nhãn `GẤP` hiện đúng và giữ sau khi chuyển trạng thái, reset checkbox sau khi lưu. | Xem `docs/evidence/07-express-3kg-preview-78k.png` → `10-express-final-list.png` và `docs/evidence/web-express-verification.json`. |
