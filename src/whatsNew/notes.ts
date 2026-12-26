import type { ReleaseNote } from './select';

export const RELEASE_NOTES: ReleaseNote[] = [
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
