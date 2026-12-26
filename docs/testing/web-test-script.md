# Kịch bản test phụ trên trang web thử

Dùng cho bot (Grok, Gemini) hoặc người, trên bản dựng bằng `npm run build:web`. Trang chạy đúng giao diện và luật của app với kho giả trong bộ nhớ: tải lại trang là về dữ liệu mẫu ban đầu, không có gì được lưu.

Đây là test phụ. Thông báo Android, chọn folder kho thật, Syncthing, màn mở app và tốc độ vẫn phải thử trên máy thật bằng `npm run e2e`.

Cách dùng: thay `<LINK>` bằng địa chỉ trang, chép cả khối dưới đây dán cho bot. Khi đổi dữ liệu mẫu trong `docs/design/watercolor/tools/harness/main.tsx` thì chạy lại từng ca và sửa kết quả mong đợi ở đây.

```text
Bạn là người kiểm thử app Judexp, một sổ ghi lại trải nghiệm với tài xế và quán ăn. Trang thử: <LINK>
Mọi dữ liệu trên trang là giả. Dùng khung hình dọc cỡ điện thoại (375 x 812) nếu chỉnh được.

QUY TẮC
- Phải thật sự mở trang, bấm và gõ. Nếu bạn chỉ đọc được chữ mà không bấm hay gõ được, dừng lại và nói rõ điều đó.
- Mỗi ca bắt đầu bằng việc tải lại trang, để dữ liệu về như ban đầu.
- Chỉ ghi điều bạn thấy trên màn hình, không đoán. Ca nào không làm được thì ghi "KHÔNG CHẠY ĐƯỢC" kèm lý do.
- Ký hiệu: ✔ là tốt, – là ổn, ✕ là xấu, ? là chưa chấm.
- Thời gian như "2 ngày trước" có thể lệch một chút, không tính là lỗi.

PHẦN 1. TRA CỨU (gõ vào ô "Biển số hoặc tên quán")
1. Gõ 59H1-234.56. Đúng: ✔ 59H123456, Nguyễn Văn Tâm, 3 lần gặp.
2. Gõ 60B12345. Đúng: "Chưa gặp người này. Không có gì để nhớ lại." và có hình vẽ.
3. Gõ 51G88813. Đúng: "Chưa gặp người này", và bên dưới, trong mục "Biển gần giống, có thể là xe khác", có ✕ 51G88812 Trần Minh Hải.
4. Gõ 59MĐ1-222.33. Đúng: kết quả chính là ✔ Đỗ Thị Mai. Võ Thanh Long chỉ được nằm trong mục "Biển gần giống".
5. Gõ 59M1-222.33. Đúng: ngược lại, kết quả chính là ✕ Võ Thanh Long.
6. Gõ lần lượt "Phở Ngon Q.1", "phở ngon q 1", "Phở Ngon Q1". Đúng: cả ba lần đều ra đúng một quán, 2 lần gặp.
7. Gõ "Quân Mập". Đúng: ✕ Quân Mập đứng trên ✔ Quán Mập. Gõ "Quán Mập" thì thứ tự ngược lại.
8. Gõ "Quận 1 Bistro". Đúng: ✕ Quận 1 Bistro đứng trên ✔ Quán 1 Bistro.
9. Gõ "duc loi". Đúng: một quán duy nhất, Quán Đức Lợi, 2 lần gặp.
10. Gõ 123. Đúng: có Circle K 123 Lê Lợi trong kết quả.
11. Gõ pizza. Đúng: "Chưa ghé chỗ này. Không có gì để nhớ lại."

PHẦN 2. CHẤM VÀ NHẮC
12. Vào "Chấm nhanh", gõ biển 60B-123.45. Đúng: nút "Lưu" chưa bấm được. Bấm "Tốt", chọn "chạy êm", bấm "Lưu". Đúng: về màn Tra cứu, 60B12345 có ✔ trong "Gặp gần đây".
13. Vào "Chấm nhanh", chọn "Quán", gõ "Phở Ngon Q 1", bấm "Xấu", bấm "Lưu". Tra "phở ngon q1". Đúng: vẫn một quán, giờ là 3 lần gặp, dấu ✕.
14. Ở Tra cứu, gõ 59MĐ1-999.88, đợi 4 giây, xóa trống ô tìm. Đúng: mục "Chờ chấm" có thêm 59MĐ1-999.88. Bấm "Không đi" ở dòng đó. Đúng: dòng đó biến mất.
15. Trong "Chờ chấm", bấm "Tốt" ở 51F-990.01. Đúng: nhắc biến mất, 51F99001 có ✔ trong "Gặp gần đây".

PHẦN 3. SỬA VÀ GỘP
16. Tra 51G88812, bấm vào kết quả, bấm vào lần gặp trên cùng, chọn "Tốt". Đúng: tra lại 51G88812 thì dấu ✕ đổi thành ✔.
17. Tra "ba ghi", mở "Quán Cơm Tấm Ba Ghi". Đúng: app hỏi "Có phải cùng một quán không: Cơm tấm Ba Ghi Q7?". Bấm "Đúng, gộp lại" rồi tra lại "ba ghi". Đúng: còn một quán, 3 lần gặp (tên hiện là tên nào trong hai tên cũng được).

PHẦN 4. CÁC TRẠNG THÁI KHÁC (thêm phần sau vào cuối link)
18. ?pin=1234. Đúng: app hỏi PIN. Nhập 1111 không vào được, nhập 1234 vào được.
19. ?empty=1&noremind=1. Đúng: không có dòng dữ liệu nào, app không báo lỗi.
20. ?nokho=1&sync=none. Đúng: hiện "Chưa chọn kho". Bấm "Chọn folder kho" thì vào màn Tra cứu.
21. ?sync=offline, vào "Cài đặt". Đúng: hiện "Chưa thấy Atomman".
22. ?scheme=dark. Đúng: nền tối, chữ vẫn đọc rõ.

PHẦN 5. TỰ THỬ
Dành tối đa 10 phút thử cách của riêng bạn: tên có dấu câu lạ, chữ hoa, dán chữ dài, emoji, bấm nhanh liên tiếp, đổi cỡ màn. Tìm chỗ app treo, mất dữ liệu trong cùng một lần mở trang, chữ tràn hoặc che nhau, hoặc hai quán khác nhau bị coi là một.

ĐÃ BIẾT, KHÔNG BÁO LẠI
- Tải lại trang thì dữ liệu mất. Nhãn "Bản thử" ở đáy che một phần nhỏ. Thông báo không hiện trên web.
- "Phở 24" và "Phở24" là hai quán khác nhau. Gõ không dấu "Quan 1 Bistro" được hiểu là "Quán 1 Bistro".
- Tên khác dấu nhưng giống chữ (như "Phở Bò" và "Phở Bơ") dùng chung một hồ sơ.
- API key hiện trong Cài đặt là giá trị giả.

CÁCH BÁO KẾT QUẢ
Dòng đầu: chữ trên nhãn "Bản thử ..." ở đáy trang, trình duyệt và cỡ màn đã dùng.
Bảng 22 dòng: số ca | ĐẠT, LỖI hoặc KHÔNG CHẠY ĐƯỢC | điều thấy trên màn hình.
Với mỗi lỗi, và mỗi điều tìm được ở phần 5:
- Các bước, gồm chính xác chữ đã gõ
- Kết quả đúng phải là gì
- Kết quả thấy được (kèm ảnh nếu chụp được)
- Lặp lại được mấy lần trên 3 lần thử
- Mức độ: nặng, vừa, nhẹ
```
