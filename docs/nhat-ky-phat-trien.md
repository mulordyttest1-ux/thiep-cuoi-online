# Nhật ký phát triển — viết cho agent tiếp quản

Đọc `AGENTS.md` ở gốc repo trước file này. Mỗi đợt thay đổi thêm một mục mới
lên trên cùng theo mẫu trong `AGENTS.md`: vấn đề, đã làm (file + lý do), kiểm
chứng, chưa làm/rủi ro, bước tiếp theo. Không ghi bí mật hay dữ liệu khách thật.

## 12/12/2026 — P0: luồng thiệp online cho khách trên điện thoại

**Vấn đề:** wizard bán thiệp online (`OnlineDemoWizard`) chỉ nằm trong
trang làm việc `/tao-thiep` của Thiết kế. Khách mở link duyệt in
`/khach/<id>` không hề thấy ưu đãi online, không tự làm được gì —
khâu bán phụ thuộc hoàn toàn vào Thiết kế thao tác hộ.

**Kim chỉ nam:** người dùng không bao giờ phải học cách dùng, vì sản
phẩm chỉ cho họ chọn giữa các phương án đúng sẵn.

**Đã làm:**

- `src/components/CustomerOnlineWizard.tsx` (mới): thẻ mời + luồng
  toàn màn hình 6 bước trong trang khách — vuốt chọn mẫu (dữ liệu
  thật áp sẵn, mẫu đang chọn đứng đầu), ảnh mẫu/ảnh thật/bổ sung sau,
  lời mời + câu chuyện chọn câu viết sẵn, công tắc tính năng + QR
  mừng cưới (chọn ngân hàng từ danh sách), dán danh sách khách tự
  tách + tạo link riêng, màn ưu đãi chốt in + QR thanh toán.
  Nút chính cố định ở đáy, thanh tiến độ, lưu tự động có trạng thái,
  thoát ra mở lại vào đúng bước đang dở, ô nhập chữ 16px.
- `src/components/CustomerStandardEditor.tsx`: gắn wizard dưới phần
  duyệt in; ô nhập 16px; bỏ thuật ngữ kỹ thuật khỏi mặt khách.
- `src/app/api/invitations/[id]/online/route.ts` (mới): khách lưu lựa
  chọn online bằng link sửa của chính họ. Whitelist chỉ trường online
  (mẫu, ảnh, lời mời, câu chuyện, lịch trình, QR mừng cưới, mục hiển
  thị) + trần độ dài — không sửa được trường in qua đường này; đã trả
  tiền thì không đổi mẫu nữa.
- `src/app/api/invitations/[id]/guests/route.ts`: ngoài admin, chính
  khách (đúng link sửa) cũng tạo được link khách riêng sau khi đã trả
  tiền. Chốt chống dùng chùa (chưa trả tiền = từ chối) giữ nguyên.
- `src/middleware.ts` (mới): giới hạn tốc độ API theo IP (cửa nhập mã
  quản trị 10 lần/phút chống dò mã; ghi 300/phút; đọc 600/phút;
  webhook 120/phút) + chặn body > 4MB. Bộ đếm trong bộ nhớ từng
  instance — giảm tải/chống dò, không thay lớp chống DDoS ở biên
  Vercel/Cloudflare.

**Không đụng:** giá, biến môi trường, schema Supabase, đồng bộ in /
ghost text, luồng SePay (webhook vẫn cần secret trên production,
thiếu tiền không mở, giao dịch trùng không mở hai lần).

**Chưa làm (P1):** nhạc nền + RSVP (sản phẩm hiện không có hai mục
này — RSVP đã gỡ ở bản trước; thêm lại cần render phía khách mời +
lưu xác nhận), đo phễu chuyển đổi, tên miền riêng + Cloudflare.

**Kiểm tra local (12/12/2026):** typecheck sạch; build production
thành công; lint 0 lỗi (chỉ cảnh báo `<img>` có từ trước); chụp màn
hình 7 trạng thái ở viewport điện thoại 390×844; 28/28 test API/phá
hoại đạt (token sai, chèn trường in, payload rác/khổng lồ, thanh toán
trước chốt in, link khách trước trả tiền, webhook không chữ ký/thiếu
tiền/phát lại, dò mã quản trị bị chặn 429, burst 60 request local);
chuỗi XSS trong tên/lời mời không thực thi khi render.
