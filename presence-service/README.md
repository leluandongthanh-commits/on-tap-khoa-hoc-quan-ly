# Ai đang làm bài

Dịch vụ trạng thái trực tuyến cho Ôn Quản Lý. Người học tự chọn chia sẻ biệt danh khi tạo đề. Trang gửi tín hiệu định kỳ khi đang làm bài và hiển thị. Bảng dành cho chủ trang hiển thị biệt danh, chế độ và thời điểm nhận tín hiệu gần nhất.

## Chạy trên Sites

- Tạo một Site Cloudflare có D1, khai báo `"d1": "DB"` trong `.openai/hosting.json` của Site và dùng migration trong thư mục `drizzle`.
- Khai báo email của chủ trang ở biến bí mật `PRESENCE_OWNER_EMAIL`. Bảng quản trị đối chiếu email từ đăng nhập ChatGPT do Sites xác thực.
- Đặt đúng tên miền GitHub Pages của bản triển khai trong `worker.js`. Lệnh `node build.mjs` đóng gói Worker và giao diện quản trị vào `dist`.

Tích hợp trang ôn tập đặt URL của dịch vụ trong `presence-config.js`.
