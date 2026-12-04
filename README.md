<<<<<<< HEAD
# WEBSITE TRẮC NGHIỆM OOP 2025 — THÀNH QUÝ TECH

Hệ thống thi trắc nghiệm trực tuyến Lập trình Hướng đối tượng (OOP 2025) được xây dựng hoàn chỉnh từ tài liệu gốc `TracNghiem_OOP - 2025.docx` và áp dụng quy chuẩn thiết kế **Kage Design System** từ `skill.txt`.

---

## 1. Báo cáo trích xuất & đối chiếu dữ liệu từ Word

Toàn bộ dữ liệu được trích xuất bằng script `scripts/extract_questions.py`, lưu chuẩn hóa tại `questions.json` và đối chiếu trực tiếp với 6 bảng **ĐÁP ÁN** ở cuối file `TracNghiem_OOP - 2025.docx`:

| Hạng mục | Số lượng | Ghi chú |
| --- | ---: | --- |
| **Tổng số câu hỏi trích xuất** | **360** | Khớp 100% tài liệu gốc (Chương 1 → Chương 6) |
| **Số câu đã đối chiếu đáp án chính xác** | **358** | Khớp từng câu với bảng ĐÁP ÁN cuối file |
| **Số câu cần kiểm tra thủ công** | **2** | Chương 3: Câu 11 (`id=101`) và Câu 12 (`id=102`) — ô đáp án trong file Word để trống (`11.`, `12.`), hệ thống **không tự suy đoán đáp án** |
| **Số câu chứa mã nguồn (C++/Java)** | **346** | Bảo toàn nguyên văn mã nguồn & thuật ngữ OOP |
| **Câu thiếu/lỗi phương án A/B/C/D** | **0** | Đã xử lý chuẩn hóa 2 lỗi đánh máy nhãn phương án D ở Ch2 #53 & Ch2 #57 |
| **Câu trùng lặp trong tài liệu gốc** | **2 cặp** | Ch2 #19–#20 (`id=29,30`) và Ch2 #55–#57 (`id=65,67`) — giữ nguyên theo tài liệu gốc |

**Phân bố theo chương:**
- Chương 1: **10 câu**
- Chương 2: **80 câu**
- Chương 3: **80 câu** (78 có đáp án + 2 đánh dấu kiểm tra thủ công)
- Chương 4: **30 câu**
- Chương 5: **80 câu**
- Chương 6: **80 câu**

Chi tiết đầy đủ xem tại `extraction_report.json` và `questions.json`.

---

## 2. Cấu trúc thư mục dự án

```text
OOP-TracNghiem/
├── TracNghiem_OOP - 2025.docx   # Tài liệu câu hỏi gốc
├── skill.txt                    # Quy chuẩn thiết kế Kage Design System
├── questions.json               # 360 câu hỏi đã trích xuất & đối chiếu
├── extraction_report.json       # Báo cáo kiểm định dữ liệu
├── .env.example                 # Mẫu cấu hình biến môi trường
├── database/
│   └── schema.sql               # Lược đồ MySQL 8 bảng chuẩn hóa
├── scripts/
│   ├── extract_questions.py     # Trích xuất & kiểm định từ file Word
│   └── seed_database.js         # Nhập/cập nhật questions.json vào MySQL (idempotent)
├── backend/                     # Node.js + Express + MySQL2 + JWT HttpOnly
│   ├── package.json
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/              # env.js, db.js
│   │   ├── middleware/          # auth.js, csrf.js
│   │   ├── routes/              # auth.routes.js, exams.routes.js, stats.routes.js
│   │   └── utils/               # jwt.js, turnstile.js
│   └── tests/
│       └── api.test.js          # Bộ kiểm thử tích hợp & bảo mật
└── frontend/                    # React + Vite + Kage Design System CSS
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── styles/kage.css
        ├── components/          # AmbientBackdrop, Navbar, QuestionText, TurnstileWidget
        └── pages/               # HomePage, AuthPage, ExamPage, ResultPage, AccountPage
```

---

## 3. Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu hệ thống
- Node.js >= 20
- MySQL >= 8.0 (hoặc MariaDB >= 10.6)
- Python 3 (chỉ cần nếu muốn trích xuất lại từ file Word)

### Bước 1: Cấu hình biến môi trường
```bash
cp .env.example backend/.env
```
Mở `backend/.env` và cập nhật thông tin kết nối MySQL (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) cùng các khóa bí mật JWT (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).

### Bước 2: Cài đặt thư viện
```bash
cd backend && npm install
cd ../frontend && npm install
```

### Bước 3: Khởi tạo Database MySQL và nhập 360 câu hỏi
```bash
cd backend
npm run seed
```
*(Lệnh `npm run seed` sẽ tự động tạo database `oop_tracnghiem`, chạy `database/schema.sql` và nạp đầy đủ 360 câu hỏi + 1.440 phương án từ `questions.json` vào MySQL. Có thể chạy lại bất cứ lúc nào khi cập nhật ngân hàng câu hỏi.)*

### Bước 4: Khởi chạy ứng dụng
```bash
# Terminal 1 — Backend API (http://127.0.0.1:4000)
cd backend && npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend && npm run dev
```

### Bước 5: Chạy bộ kiểm thử tự động
```bash
cd backend && npm test
```

---

## 4. Hướng dẫn cấu hình Google OAuth 2.0

1. Truy cập [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Tạo **OAuth 2.0 Client ID** (Application type: **Web application**).
3. Thêm **Authorized JavaScript origins**:
   - Local: `http://localhost:5173`
   - Production: `https://yourdomain.com`
4. Thêm **Authorized redirect URIs**:
   - Local: `http://localhost:4000/api/auth/google/callback`
   - Production: `https://yourdomain.com/api/auth/google/callback`
5. Sao chép `Client ID` và `Client Secret` vào `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxx
   GOOGLE_CALLBACK_URL=https://yourdomain.com/api/auth/google/callback
   ```

---

## 5. Hướng dẫn cấu hình Cloudflare Turnstile

1. Truy cập [Cloudflare Dashboard → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile).
2. Nhấn **Add Widget**, nhập tên miền (ví dụ `yourdomain.com`, hoặc thêm `localhost` cho môi trường thử nghiệm).
3. Lấy **Site Key** và **Secret Key**.
4. Cấu hình vào `backend/.env`:
   ```env
   TURNSTILE_SITE_KEY=0x4AAAAAAA...
   TURNSTILE_SECRET_KEY=0x4AAAAAAA...
   ```
   *(Secret Key chỉ nằm ở Backend `.env`, tuyệt đối không đưa xuống Frontend. Backend tự động xác minh token trực tiếp với `https://challenges.cloudflare.com/turnstile/v0/siteverify`.)*

---

## 6. Hướng dẫn triển khai HTTPS (Production)

### Bước 1: Build Frontend
```bash
cd frontend
npm run build
```
Backend (`NODE_ENV=production`) sẽ tự động phục vụ thư mục `frontend/dist` cùng với API trên cùng một origin.

### Bước 2: Cấu hình biến môi trường Production (`backend/.env`)
```env
NODE_ENV=production
PORT=4000
FRONTEND_URL=https://yourdomain.com
BACKEND_URL=https://yourdomain.com
COOKIE_SECURE=true
COOKIE_SAMESITE=strict
```

### Bước 3: Chạy Backend bằng PM2
```bash
npm install -g pm2
cd backend
pm2 start src/server.js --name oop-tracnghiem
pm2 save
```

### Bước 4: Cấu hình Reverse Proxy Nginx + SSL Let's Encrypt
```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Cấp chứng chỉ SSL miễn phí bằng Certbot:
```bash
sudo certbot --nginx -d yourdomain.com
```
=======
# tracnghiem
>>>>>>> 24792b87691bc800d6cb65fcd68dc1d8fc2461f3
