# Kịch bản test phụ trên trang web thử

Dùng cho bot (Grok, Gemini) hoặc người, trên bản dựng bằng `npm run build:web`. Trang chạy đúng giao diện và luật của app với kho giả trong bộ nhớ: tải lại trang là về dữ liệu mẫu ban đầu, không có gì được lưu.

Đây là test phụ. Thông báo Android, chọn folder kho thật, Syncthing, màn mở app và tốc độ vẫn phải thử trên máy thật bằng `npm run e2e`.

Trang đang chạy: https://judexp-test.pages.dev. Đưa bản mới lên: commit trước (nhãn lấy phiên bản từ git), `npm run build:web`, rồi `npx wrangler pages deploy dist-web --project-name judexp-test --branch main`.

Cách dùng: thay `<LINK>` bằng địa chỉ trang, chép cả khối dưới đây dán cho bot. Khi đổi dữ liệu mẫu trong `docs/design/watercolor/tools/harness/main.tsx` thì chạy lại từng ca và sửa kết quả mong đợi ở đây.

```text
Bạn là người kiểm thử app Judexp, một sổ ghi lại trải nghiệm với tài xế và quán ăn. Trang thử: <LINK>
Mọi dữ liệu trên trang là giả. Dùng khung hình dọc cỡ điện thoại (375 x 812) nếu chỉnh được.

QUY TẮC
- Phải thật sự mở trang, bấm và gõ. Nếu bạn chỉ đọc được chữ mà không bấm hay gõ được, dừng lại và nói rõ điều đó.
- Mỗi ca bắt đầu bằng việc tải lại trang, để dữ liệu về như ban đầu.
- Giữ tab đang thử ở phía trước trong lúc đợi. Trình duyệt có thể làm chậm hẹn giờ của tab bị che. Ca ghi "đợi 4 giây" thì đợi đủ 4 giây rồi mới xóa ô tìm; xóa trước 2,5 giây thì app không nhắc, đúng ý.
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
7. Gõ "Quân Mập". Đúng: kết quả chính là ✕ Quân Mập, còn ✔ Quán Mập nằm trong mục "Tên gần giống, có thể là chỗ khác". Gõ "Quán Mập" thì ngược lại.
8. Gõ "Quận 1 Bistro". Đúng: kết quả chính là ✕ Quận 1 Bistro, còn ✔ Quán 1 Bistro nằm trong mục "Tên gần giống".
9. Gõ "duc loi". Đúng: một quán duy nhất, Quán Đức Lợi, 2 lần gặp.
10. Gõ 123. Đúng: có Circle K 123 Lê Lợi trong kết quả.
11. Gõ pizza. Đúng: "Chưa ghé chỗ này. Không có gì để nhớ lại."

PHẦN 2. CHẤM VÀ NHẮC
12. Vào "Chấm nhanh", gõ biển 60B-123.45. Đúng: nút "Lưu" chưa bấm được. Bấm "Tốt", chọn "chạy êm", bấm "Lưu". Đúng: về màn Tra cứu, 60B12345 có ✔ trong "Gặp gần đây".
13. Vào "Chấm nhanh", chọn "Quán", gõ "Phở Ngon Q 1", bấm "Xấu", bấm "Lưu". Tra "phở ngon q1". Đúng: vẫn một quán, giờ là 3 lần gặp, dấu ✕.
14. Ở Tra cứu, gõ 59MĐ1-999.88, đợi 4 giây, xóa trống ô tìm. Đúng: mục "Chờ chấm" có thêm 59MĐ1-999.88. Bấm "Không đi" ở dòng đó. Đúng: dòng đó biến mất.
15. Trong "Chờ chấm", bấm "Tốt" ở 51F-990.01. Đúng: nhắc biến mất, 51F99001 có ✔ trong "Gặp gần đây".

PHẦN 3. SỬA VÀ GỘP
16. Tra 51G88812, bấm vào kết quả, bấm vào lần gặp trên cùng, chọn "Tốt", bấm "Lưu". Đúng: tra lại 51G88812 thì dấu ✕ đổi thành ✔.
17. Tra "ba ghi", mở "Quán Cơm Tấm Ba Ghi". Đúng: app hỏi "Có phải cùng một quán không: Cơm tấm Ba Ghi Q7?". Bấm "Đúng, gộp lại" rồi tra lại "ba ghi". Đúng: còn một quán, 3 lần gặp, tên hiện là "Quán Cơm Tấm Ba Ghi".

PHẦN 4. CÁC TRẠNG THÁI KHÁC (thêm phần sau vào cuối link)
18. ?pin=1234. Đúng: app hỏi PIN. Nhập 1111 thì app báo PIN chưa đúng, nhập 1234 vào được.
19. ?empty=1&noremind=1. Đúng: không có dòng dữ liệu nào, app không báo lỗi.
20. ?nokho=1&sync=none. Đúng: hiện "Chưa chọn kho". Bấm "Chọn folder kho" thì vào màn Tra cứu.
21. ?sync=offline, vào "Cài đặt". Đúng: hiện "Chưa thấy Atomman".
22. ?scheme=dark. Đúng: nền tối, chữ vẫn đọc rõ.

PHẦN 5. CÁC LỖI ĐÃ SỬA, KIỂM LẠI
23. ?noremind=1. Gõ "Phở Ngon Q10", đợi 4 giây. Đúng: "Chưa ghé chỗ này", Phở Ngon Q.1 nằm trong mục "Tên gần giống". Xóa trống ô tìm. Đúng: "Chờ chấm" không có Phở Ngon.
24. ?empty=1&noremind=1. Chấm nhanh quán "Nhà hàng Ngon" (Tốt), rồi quán "Quán Ngon" (Xấu). Đúng: hai dòng riêng, và app hỏi "Có phải cùng một quán không: Quán Ngon và Nhà hàng Ngon?". Bấm "Đúng, gộp lại". Đúng: còn một dòng "Nhà hàng Ngon", 2 lần gặp.
25. Làm lại ca 24 nhưng bấm "Không phải", rồi mở hồ sơ từng quán. Đúng: vẫn hai quán, app không hỏi lại.
26. Chấm nhanh, chọn "Địa điểm", gõ "Cà phê Okkio", bấm "Xấu". Đúng: "Lưu" chưa bấm được, app hỏi chấm tiếp vào địa điểm cũ hay là nơi khác. Chọn nút bắt đầu bằng "Cà phê Okkio, 1 lần gặp", bấm "Lưu". Đúng: một dòng Cà phê Okkio, 2 lần gặp.
27. Chấm nhanh, chọn "Món", gõ "Phở bò", bấm "Tốt". Đúng: "Lưu" chưa bấm được vì chưa có quán. Gõ "Phở Hòa" vào ô "Quán có món này", chọn "Phở Hòa Pasteur", bấm "Lưu". Làm lại với quán "Phở 24", chấm "Xấu". Tra "phở bò". Đúng: hai dòng riêng, mỗi dòng ghi rõ ở quán nào.
28. ?noremind=1. Tra 51G88812, mở hồ sơ, sửa lần gặp trên cùng thành "Tốt", về Tra cứu. Đúng: "Chờ chấm" không có Trần Minh Hải.
29. ?noremind=1. Tra 60B-123.45, đợi 4 giây, rồi chấm nhanh đúng biển đó. Đúng: "Chờ chấm" không có 60B-123.45.
30. ?empty=1&noremind=1. Chấm nhanh món "Phở bò" ở quán "Quán Ngon" (Tốt). Tra "Quán Ngon". Đúng: "Chưa chấm quán này.", món nằm dưới "Món ở quán này". Đợi 4 giây rồi xóa trống ô tìm. Đúng: "Chờ chấm" không có Phở bò. Chấm nhanh thêm quán "Quán Ngon" (Xấu), tra lại "Quán Ngon", đợi 4 giây, xóa trống ô tìm. Đúng: "Chờ chấm" có Quán Ngon, không có Phở bò.
31. ?empty=1&noremind=1. Chấm nhanh quán "Quán Ngon" (Tốt), rồi món "Phở bò", gõ quán là "Ngon". Đúng: chưa lưu được, app hỏi món ở quán đã có hay quán khác. Chọn "Quán Ngon" rồi lưu. Đúng: dòng món ghi "ở Quán Ngon".
32. ?noremind=1. Tra "Quận 1", đợi 4 giây, xóa trống ô tìm. Đúng: ✕ Quận 1 Bistro là kết quả chính, ✔ Quán 1 Bistro nằm trong "Tên gần giống"; nếu có nhắc mới thì chỉ được là Quận 1 Bistro.

33. Trang chính, có sẵn nhắc 51F-990.01. Gõ 59MĐ1-999.88, đợi 4 giây, xóa trống ô tìm. Bấm thật nhanh hai lần vào "Xấu" ở nhắc 59MĐ1-999.88. Đúng: chỉ 59MĐ1-999.88 thành ✕, nhắc 51F-990.01 vẫn còn. Đợi 1 giây rồi bấm "Tốt" ở nhắc 51F-990.01. Đúng: nhắc đó được chấm bình thường.
34. ?noremind=1. Chấm nhanh biển 51F-777.78, bấm "Tốt", bấm thật nhanh hai lần vào "Lưu". Đúng: đứng ở màn Tra cứu, không mở hồ sơ nào, 51F77778 có 1 lần gặp.
35. ?empty=1&noremind=1. Chấm nhanh, để nguyên loại "Xe", gõ "Phở Cồ Huế", bấm "Tốt". Đúng: "Lưu" chưa bấm được, app nói chữ này không giống biển số. Bấm "Đây là quán", bấm "Lưu". Đúng: có quán "Phở Cồ Huế", không có xe nào.
36. ?noremind=1. Chấm nhanh biển 51F-777.77, ghi chú "xe thơm", chưa lưu; bấm "Tra cứu" rồi bấm lại "Chấm nhanh". Đúng: biển và ghi chú còn nguyên. Bấm "Tốt", "Lưu", vào lại "Chấm nhanh". Đúng: form trống.
37. ?noremind=1. Chấm nhanh biển 51F-777.77, gõ tag riêng "xe thơm", bấm "Thêm tag". Đúng: tag hiện ra trên form, bấm vào thì mất. Thêm lại, gõ tiếp "tài xế vui" nhưng không bấm "Thêm tag", bấm "Tốt", "Lưu". Đúng: 51F77777 có cả hai tag.
38. ?noremind=1. Ở Tra cứu, cuộn xuống rồi mở "Phở Hòa Pasteur". Đúng: hồ sơ mở từ đầu trang, thấy đủ ba nút trên cùng, tiêu đề là "Phở Hòa Pasteur". Bấm "Quay lại". Đúng: về Tra cứu.
39. ?empty=1&noremind=1. Chấm địa điểm "Công viên Hoa" (Tốt), chấm lại tên đó (Xấu), chọn "Địa điểm khác, trùng tên", "Lưu". Chấm tên đó lần thứ ba. Đúng: hai lựa chọn khác nhau, một ghi tốt, một ghi xấu.
40. ?noremind=1. Tra 60B-123.45 rồi bấm ngay "Chấm nhanh". Đúng: ô biển số đã có 60B-123.45. Về Tra cứu, tra 51F-777.77, bấm "Chấm nhanh". Đúng: ô biển số đổi thành 51F-777.77.
41. ?noremind=1. Chấm nhanh loại Xe, bấm thật nhanh hai tag nằm ngay trên dưới nhau, ví dụ "đúng đường" rồi "chạy ẩu". Đúng: cả hai tag đều được chọn.
42. ?empty=1&noremind=1. Chấm nhanh quán "Cà phê Mộc ☕️" (Tốt), rồi quán "Cà phê Mộc" (Xấu). Đúng: một dòng, 2 lần gặp. Chấm nhanh quán "☕️". Đúng: "Lưu" chưa bấm được.
43. ?empty=1&noremind=1. Chấm nhanh, để nguyên loại "Xe", gõ "Phở Cồ Huế", thêm tag riêng "ít hành", bấm "Đây là quán". Đúng: tag "ít hành" còn trên form. Bấm "Tốt", "Lưu". Đúng: Phở Cồ Huế có tag "ít hành".
44. ?noremind=1. Chấm nhanh loại Xe, chọn tag "chạy êm", bấm "Quán" rồi bấm lại "Xe". Đúng: "chạy êm" còn được chọn.
45. ?noremind=1. Chấm nhanh biển 51F-777.77, bấm "Xấu", chưa lưu. Tra 60B-999.99 rồi bấm "Chấm nhanh". Đúng: app hỏi chấm xe vừa tra hay giữ bản đang dở, "Lưu" chưa bấm được. Bấm "Chấm xe vừa tra". Đúng: ô biển số là 60B-999.99, chưa có điểm.
46. ?empty=1&noremind=1. Chấm địa điểm "Công viên Hoa" (Tốt, ghi chú "Thủ Đức"), chấm lại tên đó (Tốt, ghi chú "Quận 1"), chọn "Địa điểm khác, trùng tên", "Lưu". Chấm tên đó lần thứ ba. Đúng: hai lựa chọn khác nhau, mỗi cái kèm ghi chú của nó.
47. ?sync=offline, vào "Cài đặt", bấm hàng "Đồng bộ" để mở, bấm "Lưu và kiểm tra kết nối". Đúng: thấy "Chưa thấy Atomman" kèm giờ kiểm tra ngay dưới nút.
48. ?noremind=1. Chấm nhanh biển 51F-777.77, bấm "Xấu", cuộn xuống bấm "Xóa nháp". Đúng: app hỏi lại, chữ vẫn còn. Bấm "Xóa hết". Đúng: form trống.
49. ?noremind=1. Gõ "phở", mở "Phở Hòa Pasteur", bấm "Quay lại". Đúng: ô tìm vẫn ghi "phở". Xóa trống ô tìm, cuộn xuống cuối "Gặp gần đây", mở dòng cuối rồi bấm "Quay lại". Đúng: danh sách vẫn ở chỗ vừa cuộn.
50. ?noremind=1. Chấm nhanh quán "Phở Lý" (Tốt), "Lưu", bấm lại "Chấm nhanh". Đúng: loại "Quán" đang được chọn. Gõ 59H1-234.56, bấm "Tốt". Đúng: "Lưu" chưa bấm được, app nói chữ này giống biển số xe. Bấm "Đây là xe". Đúng: "Lưu" bấm được.
51. ?noremind=1. Tra "pasteur", bấm "Chấm nhanh". Đúng: loại "Quán", tên "Phở Hòa Pasteur" đã điền. Về Tra cứu, tra "Bún Chả Obama", bấm "Chấm nhanh". Đúng: tên "Bún Chả Obama" đã điền.
52. ?noremind=1. Mở "Phở Hòa Pasteur". Đúng: không có dòng "Từng thấy tên". Mở Quán Đức Lợi. Đúng: dòng đó chỉ ghi tên khác với tiêu đề.
53. Gõ "Quận 1". Đúng: có Quận 1 Bistro, không có Quân Mập.
54. ?noremind=1. Chấm món "Phở bò" (Tốt), gõ quán "Phở Hòa". Đúng: app hỏi, "Lưu" chưa bấm được. Bấm "Quán khác". Đúng: "Lưu" bấm được.
55. ?noremind=1. Màn 360 x 740, mở "Chấm nhanh". Đúng: nút "Lưu" luôn nằm sát đáy khi cuộn lên xuống. Bấm vào ô Ghi chú. Đúng: ô không bị thanh Lưu che.
56. ?noremind=1. Tra 51G88812, mở kết quả, bấm lần gặp trên cùng. Đúng: "Lưu" chưa bấm được. Bỏ tag "chạy ẩu", thêm tag "đúng giờ", sửa ghi chú thành "lần này êm", bấm "Lưu" rồi mở lại. Đúng: lần gặp đó mang tag và ghi chú mới, dấu ✕ không đổi.
57. ?noremind=1. Tra 51G88812, mở kết quả, bấm một lần gặp, bấm "Xóa lần gặp này". Đúng: app hỏi lại. Bấm "Giữ lại". Đúng: không mất gì. Xóa lần lượt đến lần cuối. Đúng: ở lần cuối app báo hồ sơ mất theo; xóa xong thì tra lại không còn xe này.
58. ?noremind=1. Vào "Cài đặt". Đúng: Kho, Đồng bộ, Máy này, Sửa lỗi đều đang gập, mỗi hàng có tóm tắt. Mở "Máy này", đổi tên máy, chưa lưu, bấm gập lại. Đúng: hàng ghi "Chưa lưu", mở ra chữ vẫn còn.
59. ?sync=offline. Vào "Cài đặt", đợi vài giây, bấm "Kiểm tra lại". Đúng: giờ kiểm tra đổi, không cần mở hàng "Đồng bộ". Mở hàng đó. Đúng: API key bị che, bấm "Hiện API key" mới thấy.
60. ?noremind=1. Vào "Cài đặt", gạt "PIN mở app". Gõ 1234 rồi 1243. Đúng: báo hai lần gõ chưa giống, chưa lưu được. Sửa thành 1234, bấm "Lưu PIN". Đúng: nút gạt bật, app không khóa lại. Gạt tắt, gõ 9999. Đúng: báo PIN chưa đúng, vẫn bật.
61. ?noremind=1. Vào "Cài đặt", gạt tắt "Thông báo nhắc chấm", qua "Tra cứu", gõ 60B99999, chờ 4 giây rồi xóa ô tìm. Đúng: "Chờ chấm" vẫn có xe đó. Vào lại "Cài đặt". Đúng: nút gạt vẫn tắt.

PHẦN 6. TỰ THỬ
Dành tối đa 10 phút thử cách của riêng bạn: tên có dấu câu lạ, chữ hoa, dán chữ dài, emoji, bấm nhanh liên tiếp, đổi cỡ màn. Tìm chỗ app treo, mất dữ liệu trong cùng một lần mở trang, chữ tràn hoặc che nhau, hoặc hai quán khác nhau bị coi là một.

ĐÃ BIẾT, KHÔNG BÁO LẠI
- Tải lại trang thì dữ liệu mất. Nhãn "Bản thử" ở đáy che một phần nhỏ. Thông báo không hiện trên web.
- "Phở 24" và "Phở24" là hai quán khác nhau. Gõ không dấu "Quan 1 Bistro" được hiểu là "Quán 1 Bistro".
- Tên khác dấu nhưng giống chữ (như "Phở Bò" và "Phở Bơ") dùng chung một hồ sơ.
- Tên chỉ khác nhau dấu câu hoặc emoji ("Quán #1" và "Quán 1", "Phở 🐓" và "Phở 🐄") dùng chung một hồ sơ.
- Biển "51F-123.45" và "51F1-2345" ra cùng một xe, vì biển được so sau khi bỏ dấu chấm và gạch.
- API key hiện trong Cài đặt là giá trị giả.

CÁCH BÁO KẾT QUẢ
Dòng đầu: chữ trên nhãn "Bản thử ..." ở đáy trang, trình duyệt và cỡ màn đã dùng.
Bảng 61 dòng: số ca | ĐẠT, LỖI hoặc KHÔNG CHẠY ĐƯỢC | điều thấy trên màn hình.
Với mỗi lỗi, và mỗi điều tìm được ở phần 6:
- Các bước, gồm chính xác chữ đã gõ
- Kết quả đúng phải là gì
- Kết quả thấy được (kèm ảnh nếu chụp được)
- Lặp lại được mấy lần trên 3 lần thử
- Mức độ: nặng, vừa, nhẹ
```
