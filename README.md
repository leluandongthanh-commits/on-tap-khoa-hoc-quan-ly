# Ôn Quản Lý

Trang trắc nghiệm tiếng Việt để ôn tập môn Khoa học quản lý. [Mở trang ôn tập](https://leluandongthanh-commits.github.io/on-tap-khoa-hoc-quan-ly/).

- Tạo đề theo khoảng số trong tài liệu, số lượng câu và thứ tự câu.
- Luyện tập với phản hồi sau mỗi câu hoặc thi thử với đồng hồ tùy chọn.
- Xem điểm và đáp án cuối bài, làm lại các câu sai hoặc bỏ trống.
- Tra cứu ngân hàng bằng từ khóa hoặc số câu. Tiến độ được lưu trong trình duyệt khi trình duyệt cho phép.
- Người học có thể chia sẻ biệt danh cho phiên đang làm. Bảng **Ai đang làm bài** dành cho tài khoản chủ trang. [Xem mã dịch vụ](presence-service/).

## Chạy trên máy

Tải hoặc clone kho này rồi mở `index.html`. Trang dùng HTML, CSS và JavaScript, không cần cài thư viện. Cũng có thể chạy qua HTTP để kiểm thử giống môi trường xuất bản.

```sh
python3 -m http.server 8000
```

Sau đó, truy cập [localhost:8000](http://localhost:8000).

## Cập nhật câu hỏi

`questions.js` gồm 357 câu trích từ tài liệu Word môn Khoa học quản lý. Mỗi mục có mã `id` duy nhất, số câu trong tài liệu `sourceNumber`, nội dung `question`, các lựa chọn `options` và chỉ số đáp án đúng `correctIndex` tính từ 0. Hai câu khác nhau cùng mang số 63 trong tài liệu. Giữ thứ tự lựa chọn vì một số đáp án tham chiếu các lựa chọn đứng trước.

## Giấy phép và nguồn

Mã ứng dụng dùng [giấy phép MIT](LICENSE) và có điều chỉnh phần chấm và hiển thị phản hồi từ [JavaScript Quiz App của Ramin Mikayilov](https://github.com/RaminMikayilov/quiz-app/tree/6cf801fe87b06a10f55ede5944b3e1aa18fe97e3). Ngân hàng câu hỏi được trích từ tài liệu ôn tập đi kèm yêu cầu làm trang.
