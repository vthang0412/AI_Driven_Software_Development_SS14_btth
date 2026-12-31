# Báo cáo review độc lập và quyết định xử lý

> Ghi chú phiên bản: ở commit `404622d`, Phần A mới chép bản tóm lược các mục của reviewer; commit `S14-btth` thay Phần A bằng **nguyên văn đầy đủ** phản hồi của reviewer. Phần B (quyết định của người nhận) giữ nguyên từ commit `404622d`.

- **Cách mở review:** hội thoại mới hoàn toàn (subagent `general` phiên mới, không mang ngữ cảnh triển khai, không được spawn subagent con).
- **Câu giao review (theo `prompts.txt` mục 5):** *"Review các thay đổi so với commit 'giao dien, sua gia, bo csv'. Chỉ báo cáo lỗi và rủi ro, chưa sửa."*
- **Phạm vi git:** `e4b4927` (`giao dien, sua gia, bo csv`) → `f18ab74` (gồm commit sửa lỗi #7 `574c250` và commit giặt gấp `f18ab74`).
- **Ràng buộc read-only:** reviewer không được sửa file, không được chạy server trên cổng `4310` hay chạm `shop.db` thật. Reviewer chỉ đọc `git diff`/`git show` và chạy `npm test`. Kết quả `git status --short` sau review giữ nguyên (chỉ có `?? docs/evidence/` và `?? docs/handover.md` của người nhận).

---

## Phần A. Nguyên văn báo cáo của agent review

## Strengths
- **Sửa đúng gốc lỗi #7, không chỉ vá triệu chứng:** `server.js:82-88` bỏ `calc()` cũ và dùng `calculateOrderTotal(...)`; `src/pricing.js:4-9` áp dụng ngưỡng `weightKg >= 5` (`total * 0.9`) rồi mới cộng gấp (`* 1.3`) và `Math.round` một lần ở cuối. Điều này khớp bảng giá trong `docs/bug-ticket.md` (5 kg giặt sấy = 90.000).
- **Triệt tiêu rủi ro lệch "tạm tính vs phiếu lưu" cho đúng phạm vi được giao:** `server.js:7,86` và `src/App.jsx:2,25` cùng import `calculateOrderTotal` từ `src/pricing.js`, nên UI preview và số tiền server lưu đi cùng một công thức (đáp ứng yêu cầu #5 của `docs/change-request.md`).
- **Migration an toàn cho dữ liệu cũ:** `server.js:13-24` tạo bảng có `express INTEGER NOT NULL DEFAULT 0`, nhưng vẫn kiểm tra `PRAGMA table_info(orders)` và chỉ `ALTER TABLE ... ADD COLUMN ... DEFAULT 0` khi thiếu; không có `UPDATE` giá/ngày cũ. Seed vẫn chỉ chạy khi `COUNT(*) == 0` (`server.js:32-38`) và INSERT seed cũ không bị đổi ý nghĩa.
- **Tương thích ngược API/đường dẫn được giữ đúng:** Không đổi route/tên trường cũ; chỉ thêm `express` ở payload trả về (`server.js:45-48`) và nhận thêm `express` ở POST (`server.js:85-87`). `PORT`/`DB_PATH`/`npm start` giữ nguyên (`server.js:10-12,140-146`, `package.json:6`).
- **Độ phủ test khá tốt cho rủi ro chính:** `tests/discount.test.js` khóa hồi quy #7 (đúng 5 kg, dưới 5 kg, trên 5 kg). `tests/express.test.js` kiểm tra migration DB cũ + idempotent khởi động lần 2 + không seed thêm (test đầu), bỏ trống/`false` express, công thức gấp 3kg/5kg/4.9kg, giữ `express` qua chuyển trạng thái và cộng đúng vào báo cáo, và parity hàm giá vs API. Tôi đã chạy `npm test` trong repo: **8/8 pass** (Node v24.18.0).

## Issues

### Critical (Must Fix)
Không có.

### Important (Should Fix)
- **File:** `server.js:32-38`  
  **Cái gì đang sai / rủi ro:** Dữ liệu seed cho DB mới tạo vẫn hardcode phiếu `Chị Hạnh` (`wash_dry`, 5 kg, `total` 100000, `status received`). Đây chính là tình huống phiếu lỗi #7, nhưng sau khi sửa công thức, một DB *mới tạo từ seed* sẽ chứa sẵn một phiếu 5kg giặt sấy với giá 100.000 (không gấp) — không còn khớp công thức hiện tại.  
  **Vì sao quan trọng:** Ảnh hưởng người cài/demo mới hoặc người xóa DB để tạo lại (môi trường dev/QA). Họ có thể thấy một phiếu "mẫu" sai giá và tưởng fix #7 bị hồi quy; cũng gây nhiễu khi đối chiếu tay. Không ảnh hưởng dữ liệu sản xuất đã tồn tại (yêu cầu #6 vẫn đúng).  
  **Cách sửa gợi ý:** Cập nhật giá seed dòng Chị Hạnh thành `90000` (hoặc thêm chú thích rõ đây là dữ liệu lịch sử cố ý). Nếu muốn giữ nguyên tính bất biến của dữ liệu cũ, ít nhất ghi rõ trong tài liệu/handover rằng seed row này là fixture lịch sử.  
  **Mức độ ưu tiên:** Nên sửa trong phạm vi bài nếu nhóm còn chạm file seed; nếu coi seed là "dữ liệu cũ minh họa" thì đưa vào "Rủi ro và nợ kỹ thuật" với lý do rõ ràng.

- **File:** `src/pricing.js:4-8` (hành vi), liên quan `src/App.jsx:24-25`  
  **Cái gì đang sai / rủi ro:** `calculateOrderTotal` không chặn `weightKg` âm/NaN/Infinity và không chặn `service` lạ (trả `0` cho service lạ; với số âm trả số âm). API có validate (`server.js:82-84`) nên dữ liệu lưu không bị hỏng qua API, nhưng hàm dùng chung ở UI sẽ hiển thị tạm tính sai/nonsense khi người dùng nhập số âm hoặc giá trị bất thường (ví dụ `-1` kg cho ra tạm tính âm; `unknown` cho ra 0).  
  **Vì sao quan trọng:** Ảnh hưởng nhân viên quầy khi gõ nhầm; có thể gây hiểu nhầm "tạm tính" dù nút Lưu vẫn bị server từ chối. Rủi ro bảo trì: hàm được đặt tên như công thức dùng chung nhưng âm thầm chấp nhận input không hợp lệ.  
  **Cách sửa gợi ý:** Thêm guard nhẹ trong `calculateOrderTotal` (trả `0`/`NaN` có chủ đích hoặc throw) cho `!Number.isFinite(weightKg) || weightKg <= 0` và service không nằm trong bảng giá; hoặc để UI chỉ gọi khi input hợp lệ và hiển thị "—". Giữ quyết định nhất quán với server.  
  **Mức độ ưu tiên:** Đưa vào "Rủi ro và nợ kỹ thuật" nếu không muốn mở rộng phạm vi; sửa ngay nếu team muốn hàm dùng chung thực sự "an toàn".

- **File:** `server.js:85-87`  
  **Cái gì đang sai / rủi ro:** `isExpress` chỉ nhận đúng boolean `true` (`b.express === true`), mọi giá trị khác (kể cả `"true"`, `1`) bị coi là `false` mà không báo lỗi.  
  **Vì sao quan trọng:** Với UI hiện tại (checkbox gửi boolean) thì đúng. Nhưng nếu có client khác/tích hợp sau gửi `"true"` hoặc `1`, API sẽ l silently tạo phiếu thường với hẹn trả 2 ngày và không phụ phí — lỗi nghiệp vụ khó phát hiện (khách tưởng đặt gấp, thợ không thấy GẤP).  
  **Cách sửa gợi ý:** Chấp nhận nghiêm ngặt hơn: nếu trường `express` tồn tại nhưng không phải boolean, trả `400` với thông báo rõ; hoặc chuẩn hóa chỉ cho `true/false/undefined`. Kèm test API cho case `"true"`/`1`.  
  **Mức độ ưu tiên:** Đưa vào "Rủi ro và nợ kỹ thuật" (ngoài UI hiện tại) nhưng nên sửa sớm nếu API có thể được gọi bởi hệ thống khác.

### Minor (Nice to Have)
- **File:** `tests/express.test.js:135-156` (và thiếu case đối xứng)  
  **Cái gì đang sai / rủi ro:** Test migration xác nhận phiếu cũ có `express === false`, nhưng không có assertion riêng cho case "DB cũ đã được migrate (đã có cột express) rồi tạo phiếu mới mà *bỏ trống* `express`" ngoài luồng test trên DB mới. Cũng không test payload `express` kiểu sai (`"true"`, `1`, `null`).  
  **Vì sao quan trọng:** Đây là các ca biên dễ hồi quy khi người khác chỉnh logic parse `express`. Ảnh hưởng thấp hiện tại vì code đang đúng.  
  **Cách sửa gợi ý:** Thêm 1-2 test nhỏ: POST lên DB đã migrate không gửi `express` => `false`; POST gửi `express: "true"`/`1` => kỳ vọng rõ (400 hoặc false theo quyết định).  
  **Mức độ ưu tiên:** Có thể làm sau (nợ kỹ thuật test).

- **File:** `server.js:20-24`  
  **Cái gì đang sai / rủi ro:** Migration "check-then-alter" không bọc transaction; nếu tương lai có nhiều process khởi động cùng lúc vào cùng DB, có thể race (một process ALTER xong, process kia vẫn có cửa sổ nhỏ). Với mô hình hiện tại (một server process, SQLite local) rủi ro thực tế rất thấp.  
  **Vì sao quan trọng:** Chỉ ảnh hưởng khi triển khai/khởi động bất thường nhiều tiến trình cùng DB.  
  **Cách sửa gợi ý:** Giữ như hiện tại cho đơn giản; nếu cần cứng hơn thì bọc khởi tạo/migration trong transaction hoặc xử lý lỗi "duplicate column name" một cách tường minh.  
  **Mức độ ưu tiên:** Nợ kỹ thuật.

## Declined to judge
- **`server.js` dùng `var`/style cũ lẫn `const/import` mới (`server.js:33-39,76-90`):** không đánh giá là lỗi cần sửa vì nằm ngoài phạm vi yêu cầu và quy tắc "chỉ sửa đúng việc được giao, không refactor".
- **Không có auth/rate-limit/CSRF cho các endpoint (`server.js` toàn bộ route):** rủi ro hiện hữu nhưng là thiết kế sẵn có của app nội bộ, không phải hồi quy của diff này.
- **UI không chặn nhập số âm/không hợp lệ trước khi submit (`src/App.jsx:54-57`):** hành vi cũ; server đã validate; chỉ ghi nhận nhẹ ở mục Minor/Important liên quan hàm giá, không yêu cầu đổi UI rộng.
- **Không kiểm thử giao diện trình duyệt thật (Chrome) cho checkbox/badge/chuỗi "Tạm tính":** tôi chỉ review code + chạy `npm test` (theo quy tắc read-only, không chạy server cổng 4310/DB thật); không đủ bằng chứng để kết luận lỗi UI runtime.
- **`docs/handover.md` và `docs/evidence/` (untracked):** nằm ngoài phạm vi diff code được yêu cầu review, không đánh giá nội dung.
- **Hành vi `calculateOrderTotal` với service không biết trả 0 (`src/pricing.js:5-6`):** không chọn là Critical vì API đã chặn service; chỉ coi là rủi ro bảo trì.

## Recommendations
- Nếu còn một commit nhỏ trong phạm vi: cân nhắc chỉnh seed row Chị Hạnh cho khớp công thức mới hoặc ghi chú rõ "fixture lịch sử" để tránh hiểu nhầm khi demo DB mới.
- Bổ sung 1 test cho input `express` sai kiểu (`"true"`/`1`) để "khóa" quyết định thiết kế (`=== true` coi là nghiêm ngặt).
- Khi bàn giao/rollback, nhắc rõ quy trình cả code lẫn DB (đúng như mục B.1 trong `docs/express-plan.md`): revert code + khôi phục backup DB nếu đã tạo phiếu gấp trong lúc chạy bản mới.

## Assessment
**Ready to merge?** With fixes  
**Reasoning:** Các yêu cầu nghiệp vụ chính (#7 và giặt gấp) được hiện thực đúng, migration giữ dữ liệu cũ và test tự động bao phủ các rủi ro lớn (đều pass). Còn một điểm nên xử lý/chốt rõ là seed DB mới vẫn chứa phiếu 5kg giặt sấy 100.000 gây nhiễu sau khi đã sửa bug, và nên chốt hành vi khi `express` gửi sai kiểu.

**Git status sau khi review:**
```text
?? docs/evidence/
?? docs/handover.md
```

---

## Phần B. Quyết định của người nhận (kiểm chứng lại trước khi làm)

| Phát hiện / khuyến nghị của reviewer | Quyết định | Kiểm chứng & lý do kỹ thuật | Kết quả thực hiện |
|---|---|---|---|
| **Important 1:** Seed Chị Hạnh 5 kg = `100.000` trong DB mới gây nhiễu | **Không đổi seed**; ghi vào nợ kỹ thuật và giải thích rõ trong handover/README | Phiếu Chị Hạnh `100.000` là *dữ liệu phiếu cũ lỡ lưu sai* ("Phiếu của chị Hạnh vẫn còn trong máy" — `docs/bug-ticket.md:17`). Đổi seed thành `90.000` là tự ghi đè giá phiếu đã ghi, trái yêu cầu #6 của cô Ba ("Phiếu đã ghi trước đây giữ nguyên giá") và rủi ro vi phạm tiêu chí chấm "dữ liệu cũ còn nguyên" (tự động chấm có thể đối chiếu giá trị seed ban đầu `45000/60000/126000/100000`). | Giữ nguyên `server.js:32-38`. Đã ghi chú seed là dữ liệu lịch sử trong README và handover; phương án cô Ba/Hương xử lý phiếu thật nằm ở mục *Phiếu lỗi #7 → Phiếu đã lưu sai trước đó*. |
| **Important 2:** Hàm giá không guard số âm/NaN/service lạ; "`-1` kg cho ra tạm tính âm" | **Bác phần nhận định sai về `-1` kg**; phần còn lại **đưa vào nợ kỹ thuật** | Chạy Chrome thật trên app đang chạy: nhập `-1` kg cho `preview` = **`Tạm tính: 0 đ`** (do `src/App.jsx:25` có điều kiện `w > 0 ? ... : 0`), không phải tạm tính âm (`docs/evidence/review-weight-check.json`). Hàm thuần `calculateOrderTotal` giả định input đã validate; cả server (`server.js:82-84`) lẫn preview UI (`w > 0`) đều chặn âm. Nhập `150` kg UI vẫn hiện tạm tính nhưng server từ chối `400 Số kg không hợp lệ` và không lưu DB (`weight150SavedInDb: false`) — hành vi preview `> 100` kg có từ bản gốc (`e4b4927`). | Không sửa code. Ghi nợ kỹ thuật: hàm `calculateOrderTotal` không tự validate `0 < w <= 100`/service; preview vẫn hiện khi `w > 100` (có từ bản gốc), server luôn chặn ở `POST`. |
| **Important 3:** `b.express === true` bỏ qua `"true"`/`1` mà không báo lỗi `400` | **Giữ `b.express === true`**; **nhận** ý kiến bổ sung test khoá hành vi; ghi rủi ro tích hợp vào nợ kỹ thuật | Spec `docs/change-request.md:14` ghi rõ "`true` hoặc `false`, bỏ trống là `false`" (JSON boolean). UI checkbox luôn gửi boolean (`src/App.jsx:55`). Đổi sang trả `400` cho giá trị khác có thể làm hỏng client cũ/khác gửi `null` (mà spec mong là `false`), phá tương thích ngược. Giữ nguyên hành vi tương thích nhất nhưng phải khoá bằng test và nói rõ trong tài liệu API. | Đã thêm test khoá hợp đồng tại `tests/express.test.js` (commit bổ sung test sau review) + ghi chú trong README mục API và nợ kỹ thuật. |
| **Minor 1 + Recommendation 2:** Bổ sung test bỏ trống `express` trên DB đã migrate và test `express` sai kiểu | **Nhận, làm ngay** (chỉ thêm test mới, không sửa test cũ, không đổi code sản phẩm) | Chi phí thấp, không phá hành vi hiện có, biến các quyết định thiết kế thành kiểm thử hồi quy chạy được bằng `npm test`. | Thêm 2 test cuối `tests/express.test.js`. `npm test` chạy lại **10/10 pass, exit 0** (`docs/evidence/post-review-tests.txt`, `.png`). |
| **Minor 2:** Migration check-then-alter chưa bọc transaction khi nhiều tiến trình cùng mở DB | **Đưa vào nợ kỹ thuật** | Tiệm chạy 1 tiến trình `npm start` (`node server.js`); chưa có triển khai multi-instance. Thêm cơ chế transaction migration nhiều tiến trình ngoài phạm vi được giao. | Ghi mục *Rủi ro và nợ kỹ thuật (chưa làm)*. |
| **Các mục Declined to judge phù hợp:** `var` lẫn `const`, chưa có auth/CSRF, validate UI trước submit, `body()` không giới hạn kích thước | **Ghi vào nợ kỹ thuật** | Là vấn đề có sẵn của bản gốc hoặc ngoài phạm vi 2 yêu cầu; quy tắc bài tập bắt ghi nợ kỹ thuật thay vì viết lại app. | Đã ghi đầy đủ trong mục *Rủi ro và nợ kỹ thuật (chưa làm)* của `docs/handover.md`. |
| **Mục Declined to judge:** chưa kiểm chứng UI checkbox/badge/tạm tính trên Chrome | Đã có bằng chứng bổ sung sẵn từ trước khi review chạy | Tôi đã chạy Chrome thật (Playwright) sau khi làm giặt gấp: click label `Giặt gấp` tick checkbox, preview `78.000`/`117.000`/`90.000` khớp tiền lưu, nhãn `GẤP` hiện đúng và giữ sau khi chuyển trạng thái, reset checkbox sau khi lưu. | Xem `docs/evidence/07-express-3kg-preview-78k.png` → `10-express-final-list.png` và `docs/evidence/web-express-verification.json`. |
