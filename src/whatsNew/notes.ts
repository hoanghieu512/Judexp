import type { ReleaseNote } from './select';

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.3.3',
    date: '27/12/2026',
    items: [
      { kind: 'improve', text: 'Cài đặt gọn lại: mỗi mục một hàng, nhìn là biết đang ổn hay không, bấm vào mới hiện chi tiết.' },
      { kind: 'new', text: 'Bật tắt thông báo nhắc chấm ngay trong app. Tắt thì hộp "Chờ chấm" vẫn giữ.' },
      { kind: 'improve', text: 'Đặt PIN phải gõ hai lần cho khớp, tắt hay đổi thì hỏi PIN cũ. Đặt xong app không khóa lại ngay nữa.' },
      { kind: 'new', text: 'Nút "Kiểm tra lại" cho biết đồng bộ có đang chạy không, kèm giờ kiểm tra.' },
      { kind: 'fix', text: 'Tên người ghi và tên máy có nút Lưu, không còn mất chữ khi thoát giữa chừng.' },
    ],
  },
  {
    version: '0.3.2',
    date: '27/12/2026',
    items: [
      { kind: 'new', text: 'Bấm vào một lần gặp cũ là sửa được cả điểm, tag lẫn ghi chú. Ghi nhầm thì xóa được lần đó.' },
      { kind: 'fix', text: 'Lỡ bấm hai lần vào Lưu không còn ghi thành hai lần gặp. Bấm hai lần ở "Chờ chấm" cũng không chấm lây sang xe bên dưới.' },
      { kind: 'fix', text: 'Gõ tên quán mà quên đổi từ Xe sang Quán thì app nhắc và chuyển giúp, không lưu nhầm thành một chiếc xe nữa.' },
      { kind: 'fix', text: 'Tên quán có thêm hình như ☕ hay ❤ không còn bị tách thành quán khác.' },
      { kind: 'improve', text: 'Đang chấm dở xe này mà tra xe khác, app hỏi muốn chấm xe nào, để không ghi nhầm tài xế.' },
      { kind: 'improve', text: 'Trong danh sách, hình xe, quán, món to hơn và nằm ở đầu hàng. Dấu Tốt, Ổn, Xấu nằm thẳng một cột bên phải.' },
      { kind: 'improve', text: 'Đang chấm dở mà qua màn khác, quay lại chữ vẫn còn, đổi loại cũng không mất tag. Vừa tra xe hay quán nào thì Chấm nhanh điền sẵn cho.' },
      { kind: 'improve', text: 'Tag riêng hiện ra ngay khi thêm, chạm vào là bỏ. Tag gõ rồi mà quên bấm "Thêm tag" vẫn được lưu.' },
      { kind: 'improve', text: 'Hồ sơ mở ra từ đầu trang, ghi đúng tên quán và món. Bấm "Quay lại" thì về đúng chỗ đang xem.' },
      { kind: 'improve', text: 'Nút Lưu luôn nằm ở đáy màn, sáng lên khi bấm được, chưa bấm được thì app nói còn thiếu gì.' },
    ],
  },
  {
    version: '0.3.1',
    date: '27/12/2026',
    items: [
      { kind: 'new', text: 'Sau mỗi lần cập nhật, app tự kể có gì mới một lần. Muốn xem lại thì vào Cài đặt, bấm "Có gì mới".' },
      { kind: 'fix', text: 'Tra "Phở Ngon Q10" không còn bị nhắc chấm nhầm vào "Phở Ngon Q1". Tên chỉ gần giống giờ nằm riêng một mục ở dưới.' },
      { kind: 'fix', text: '"Nhà hàng Ngon" và "Quán Ngon" giờ là hai quán riêng. Nếu thật ra là một, app hỏi để gộp lại; đã trả lời "Không phải" thì không hỏi nữa.' },
      { kind: 'improve', text: 'Chấm món giờ phải ghi món đó ở quán nào, nên "Phở bò" của hai quán không còn lẫn vào nhau. Tra tên quán là thấy luôn các món đã chấm ở đó.' },
      { kind: 'fix', text: 'Vừa chấm xong thì nhắc của lần đó tự tắt, không hỏi thêm lần nữa.' },
    ],
  },
  {
    version: '0.3.0',
    date: '26/12/2026',
    items: [
      { kind: 'new', text: 'Giao diện màu nước Sài Gòn: ban ngày nền giấy kem, ban đêm tự tối theo điện thoại.' },
      { kind: 'new', text: 'Biểu tượng app, thông báo và màn mở app mang hình xích lô.' },
      { kind: 'improve', text: 'Tốt, Ổn, Xấu giờ có hình khác nhau, liếc qua là nhận ra, không cần nhìn màu.' },
      { kind: 'fix', text: 'Có máy mở app lần nào cũng báo không đọc được kho dù kho vẫn bình thường. Giờ hết rồi.' },
    ],
  },
  {
    version: '0.2.0',
    date: '19/10/2026',
    items: [
      { kind: 'new', text: 'Tra xong 90 phút sau app nhắc chấm. Bấm Tốt, Ổn hay Xấu ngay trên thông báo, không cần mở app.' },
      { kind: 'new', text: 'Hộp "Chờ chấm" ở màn Tra cứu gom các lần chưa chấm. Hôm đó không đi thì bấm "Không đi".' },
      { kind: 'improve', text: 'Kết quả tra cứu xếp đúng hơn: khớp nhất nằm trên cùng.' },
      { kind: 'fix', text: 'Khi điện thoại không cho đọc kho, app nói rõ là cần khởi động lại máy.' },
    ],
  },
];
