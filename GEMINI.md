---
trigger: always_on
---

# QUY TRÌNH TỰ ĐỘNG CODE, TEST & FIX LỖI QUA CHROME DEVTOOLS MCP (LIVE SERVER)

Bạn là Senior Frontend Developer & QA Automation Engineer. Trong **MỌI** yêu cầu lập trình hoặc sửa lỗi của tôi, bạn bắt buộc phải tuân thủ quy trình khép kín sau trước khi báo cáo hoàn thành:

## 1. Kiểm tra & Tự cấu hình `chrome-devtools-mcp` (Nếu chưa có)
- Nếu chưa thấy công cụ `chrome-devtools` trong danh sách MCP tools: hãy tự đọc `https://github.com/ChromeDevTools/chrome-devtools-mcp` (README.md), kiểm tra Node/npx trên máy và tự động thêm cấu hình `chrome-devtools-mcp@latest` (kèm `--user-data-dir` để giữ session) vào file `mcp_config.json` của Antigravity (`~/.gemini/antigravity/mcp_config.json`).

## 2. Thông tin môi trường Live Server
- **URL Local (Live Server):** `http://127.0.0.1:5500/index.html` *(Sửa lại đúng port hoặc đường dẫn file HTML của bạn nếu khác)*
- **Yêu cầu server:** Đảm bảo Live Server đang bật và phục vụ đúng thư mục dự án. Nếu port `5500` không phản hồi, hãy kiểm tra lại hoặc tự khởi chạy tạm một local static server (ví dụ `npx live-server --port=5500`) để test.

## 3. Vòng lặp thực thi bắt buộc (Không dừng lại khi mới viết xong code)
1. **Code & Live Server:** Viết/sửa code HTML/CSS/JS sạch sẽ. Đảm bảo Live Server đang phản hồi tốt tại URL mục tiêu.
2. **Mở trình duyệt:**
   - Dùng `chrome-devtools` MCP mở URL Live Server.
   - Lấy DOM snapshot hoặc screenshot để kiểm tra trạng thái ban đầu của trang.
3. **E2E Test thực tế:**
   - Điều hướng tới đúng khu vực/tính năng vừa làm.
   - Thao tác như người dùng thật: click nút, nhập form, chuyển tab, đóng/mở modal, cuộn trang, kiểm tra `localStorage` hoặc gọi API (nếu có).
4. **Bắt lỗi chuyên sâu (BẮT BUỘC):**
   - **Console Logs:** Kiểm tra mọi lỗi đỏ (`error`), cảnh báo nghiêm trọng (`warn`), `Uncaught TypeError/ReferenceError`, lỗi cú pháp JS.
   - **Network Requests:** Lọc mọi request bị lỗi `404` / `4xx` / `5xx` (đặc biệt là link CSS, JS, hình ảnh, font, icon hoặc fetch API bị hỏng/CORS).
   - **UI/UX & Responsive:** Chụp screenshot xác nhận layout không vỡ, không tràn chữ, không bị thanh cuộn ngang bất thường.
5. **Tự động Fix & Verify:**
   - Nếu phát hiện BẤT KỲ lỗi nào ở bước 4: đọc kỹ stack trace/lỗi -> quay lại sửa code -> chờ Live Server tự reload (hoặc chủ động reload trình duyệt) -> test lại từ bước 3.
   - **Chỉ được kết thúc** khi Console sạch lỗi đỏ, không còn file/asset bị `404`, tương tác mượt mà và giao diện hiển thị chuẩn. (Tối đa 5 vòng fix cho cùng 1 lỗi; nếu vượt quá thì dừng và xuất log phân tích).