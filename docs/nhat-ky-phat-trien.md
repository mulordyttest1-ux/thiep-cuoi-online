# Nhật ký phát triển — viết cho agent tiếp quản

Đọc `AGENTS.md` ở gốc repo trước file này. Mỗi đợt thay đổi thêm một mục mới
lên trên cùng theo mẫu trong `AGENTS.md`: vấn đề, đã làm (file + lý do), kiểm
chứng, chưa làm/rủi ro, bước tiếp theo. Không ghi bí mật hay dữ liệu khách thật.

## 12/12/2026 — P1: chạy hết danh sách chờ trong TASK.md

**Vấn đề:** TASK.md còn 5 mục chờ (đo phễu, P1 ảnh/kiểm tra/RSVP/nhạc,
SePay thật, tên miền/Cloudflare, mặt tiền hai + giới thiệu). Chủ repo
yêu cầu chạy hết phần làm được ngay, vẫn luật một lần push.

**Đã làm:**
- Đo phễu 8 bước không đổi schema: mốc lưu HistoryEntry kind "phễu"
  trong history jsonb sẵn có, máy chủ khử trùng lần đầu mỗi bước,
  không lưu tên/token; bước thanh toán/chốt in/tạo link khách ghi
  phía máy chủ (webhook/confirm/lock/guests), bước còn lại khách gửi
  qua POST /events (đúng editToken). Quản lý hiện dòng phễu từng thiệp.
- RSVP thật không đổi schema: lưu trong messages jsonb (from "rsvp",
  text JSON), khách mời POST bằng gt (token chung hoặc token riêng),
  chỉ khi paid_online, gửi lại cùng tên thì thay thế, trần 1000;
  cặp đôi GET bằng editToken xem số lượng + danh sách. Chat/history
  hiển thị đã lọc marker phễu/rsvp. SQL bảng riêng soạn sẵn trong
  supabase/schema.sql dạng tùy chọn tương lai, KHÔNG cần chạy.
- Ảnh: compressImage thêm cắt 4:5 tránh mặt — FaceDetector gốc trình
  duyệt khi có, không thì lệch một phần ba trên; nén giữ nguyên.
- Kiểm tra trước chốt: thẻ "Kiểm tra nhanh" — chặn chỉ khi thiếu
  tên/ngày; cảnh báo vị thứ chưa dạng đầy đủ (chip chọn Út Nam/Út Nữ
  theo phía), giờ sai thứ tự, thiếu địa điểm, chữ âm lịch viết tay
  lệch ngày dương; khách bấm đã xem là chốt tiếp được.
- Nhạc: 5 giai điệu gốc tổng hợp bằng máy, tự host public/music/
  (không bản quyền), chọn + nghe thử 5 giây ở bước Tính năng, phát
  khi khách mời chạm mở phong bì, nút tắt/bật nổi. RSVP bật/tắt
  cùng chỗ. musicId/rsvpEnabled vào whitelist online.
- Giới thiệu: dòng "Thiệp online bởi Chung Đôi" + nút tạo thiệp kín
  đáo cuối trang khách mời. Mặt tiền hai: chưa làm, chờ số liệu phễu
  (lý do + kế hoạch trong TASK.md).
- Giới hạn tốc độ: events/rsvp 60/phút/IP/thiệp, bucket riêng.

**Kiểm chứng:** typecheck sạch; build production thành công; lint
không lỗi mới; test local server + dữ liệu seed: phễu ghi/khử trùng/
bước rác 400/token sai 403; RSVP đúng gt, gt riêng, gửi lại thay thế,
gt sai 403, chưa trả tiền 403, partySize/note rác 400, GET đếm đúng;
webhook sai secret 401; payload >4MB 413; file nhạc 200. Môi trường
này không chụp màn hình điện thoại được (Chromium bị chặn khởi động)
— chưa kiểm chứng hình ảnh P1 ở 390×844, cần chủ repo xem trên điện
thoại thật. Chưa kiểm chứng: SePay thật (env chưa cấu hình), FaceDetector
trên máy khách thật, chất lượng 5 giai điệu tổng hợp theo gu khách.

**Chưa làm / rủi ro:** SePay chờ chủ repo tạo tài khoản + điền env
(bước chi tiết trong TASK.md); tên miền/Cloudflare chờ chọn tên miền
(bước 15 phút đã soạn trong TASK.md); ghi đè đồng thời RSVP/phễu trên
cùng thiệp có thể mất một bản ghi ở quy mô lớn (bảng riêng là đường
nâng cấp); hai khách trùng tên trên link chung sẽ ghi đè RSVP của nhau.

**Bước tiếp theo:** chủ repo (1) cấu hình SePay + giao dịch test thật
100k, (2) chọn tên miền, (3) test điện thoại thật. Agent đọc phễu
sau 2–4 tuần khách thật rồi mới quyết mặt tiền hai.

## 12/12/2026 — P0 đã deploy production, chờ test điện thoại thật

**Vấn đề:** mục P0 dưới đây ghi "chưa push" vì lúc viết code máy chưa
đăng nhập GitHub; trạng thái đó hết đúng ngay sau khi deploy, để nguyên
sẽ làm agent sau tưởng việc còn bị chặn.

**Đã làm:** chủ repo cấp quyền GitHub, đợt P0 đã push đúng một lần lên
`main`, Vercel deploy production. Bản sửa `TASK.md` + mục nhật ký này
là commit local chưa push, đi cùng lần push kế tiếp — không tốn lượt
deploy chỉ cho tài liệu (luật trong `AGENTS.md`). Trên GitHub,
`TASK.md` tạm thời vẫn ghi "chưa push".

**Kiểm chứng:** kiểm tra bản thật 12/12/2026 sau deploy: trang chủ
200, `/khach/demo` 200, API `id=demo` trả `ok:true` trạng thái duyệt
in, dữ liệu demo nguyên. Chưa kiểm chứng: thanh toán SePay thật đầu
tiên, trải nghiệm trên điện thoại thật của khách.

**Chưa làm / rủi ro:** nhạc + RSVP chưa có; chưa đo phễu; chưa có tên
miền riêng/Cloudflare; Supabase gói free vẫn phụ thuộc keep-alive
ngoài repo.

**Bước tiếp theo:** chủ repo đi hết luồng trên điện thoại thật, ghi
chỗ phải nghĩ/phải đoán/thừa thao tác — đó là danh sách sửa đợt sau.
Agent không tự sửa tiếp trước phản hồi đó, trừ lỗi chặn luồng.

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
