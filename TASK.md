# TASK.md — trạng thái công việc hiện tại

Agent tiếp quản: đọc `AGENTS.md` trước, rồi file này, rồi
`docs/nhat-ky-phat-trien.md`. Cập nhật file này mỗi khi trạng thái đổi:
việc xong chuyển xuống mục Đã xong kèm bằng chứng, việc mới thêm vào Đang chờ.
Không để trạng thái cũ mâu thuẫn với code.

Cập nhật lần cuối: 12/12/2026 (đợt P1, push cùng lần deploy này).

## Đang làm / bị chặn ở chủ repo

- [ ] **SePay — giao dịch thật đầu tiên (CHẶN: chưa cấu hình env).**
  Audit 10–12/12/2026: Vercel project `chung-doi` chưa có biến `SEPAY_*`
  nào, nên QR thanh toán chưa hiện cho khách và webhook chưa mở khóa
  được. Code đã sẵn sàng và đã test local hết luồng. Chủ repo cần làm:
  1. Tạo tài khoản SePay (gói free), nối tài khoản Vietcombank riêng
     nhận tiền online.
  2. Trong SePay tạo webhook trỏ tới
     `https://chung-doi.vercel.app/api/webhooks/sepay`, đặt secret.
  3. Vào Vercel → project chung-doi → Settings → Environment Variables,
     thêm `SEPAY_BANK_CODE` (vd VCB), `SEPAY_ACCOUNT_NUMBER`,
     `SEPAY_ACCOUNT_NAME`, `SEPAY_WEBHOOK_SECRET` (đúng secret ở bước 2).
  4. Redeploy (một lượt deploy) rồi tự làm một thiệp test: chốt in →
     quét QR chuyển đúng 100.000đ đúng nội dung mã → thiệp tự mở,
     link khách mở được. Đó là giao dịch thật đầu tiên được kiểm chứng.
- [ ] **Tên miền riêng + Cloudflare (CHỜ chủ repo chọn tên miền).**
  Chưa mua gì. Khi đã chọn tên miền, việc còn lại ~15 phút:
  1. Mua tên miền (nhà đăng ký bất kỳ), tạo tài khoản Cloudflare free,
     thêm site, đổi nameserver ở nhà đăng ký sang Cloudflare.
  2. Cloudflare DNS: bản ghi CNAME `@`/`www` trỏ tới
     `cname.vercel-dns.com`, bật proxy (mây cam). SSL/TLS: Full (strict).
  3. Vercel → project chung-doi → Settings → Domains: thêm tên miền,
     làm theo xác thực nếu Vercel yêu cầu.
  4. Cloudflare bật: Bot Fight Mode, Rate Limiting rule cho `/api/*`
     (vd 300 req/phút/IP), WAF managed rules (gói free có sẵn một phần),
     Always Use HTTPS. Kiểm tra lại luồng khách + webhook SePay sau khi
     gắn (webhook không được bị chặn bởi bot rule — tạo ngoại lệ cho
     `/api/webhooks/sepay` nếu cần).
- [ ] **Test điện thoại thật**: chủ repo đi hết luồng khách + khách mời
  trên điện thoại thật; chỗ phải nghĩ/phải đoán là danh sách sửa đợt sau.

## Đang chờ (theo thứ tự ưu tiên)

- [ ] Đọc số liệu phễu sau 2–4 tuần có khách thật (mốc phễu đã gắn đủ
  8 bước, xem trong Quản lý từng thiệp): bước nào rớt nhiều nhất thì
  sửa bước đó trước.
- [ ] Mặt tiền thứ hai mức giá cao làm mỏ neo cho gói 100k — CHỈ làm
  sau khi có số liệu phễu, vì chưa biết khách rớt ở giá hay ở luồng;
  làm trước là nhân đôi bề mặt bảo trì khi chưa biết vấn đề nằm đâu.
  Kế hoạch khi làm: thương hiệu nghe sang hơn, giá ~249k, mẫu đẹp hơn +
  nhạc/RSVP nổi bật, chung một backend/dữ liệu/thanh toán với Chung Đôi,
  banner nhà trong trang khách xoay hai mặt tiền.
- [ ] Nhạc bản ghi thật có giấy phép thay 5 giai điệu tổng hợp hiện tại
  nếu khách chê; chỉ tự host, ghi giấy phép vào `src/lib/music.ts`.
- [ ] Migration tùy chọn sang bảng riêng `funnel_events`/`rsvps`
  (SQL đã soạn sẵn trong `supabase/schema.sql`, không bắt buộc chạy):
  chỉ cần khi lượng khách lớn tới mức ghi đè đồng thời thành vấn đề.

## Đã xong

- [x] 12/12/2026 — P1 chạy hết danh sách chờ, push một lần:
  đo phễu 8 bước (mở link → chốt in → thấy ưu đãi → chọn mẫu → thêm
  ảnh → thanh toán → tạo link khách → gửi khách đầu tiên; mốc lưu
  trong history jsonb, không đổi schema, không tên/token trong sự
  kiện, xem trong Quản lý); ảnh cắt tránh mặt (FaceDetector khi có,
  không thì lệch một phần ba trên, nén giữ nguyên); kiểm tra trước
  chốt (âm/dương, giờ, vị thứ dạng đầy đủ với chip chọn sửa, không
  tường lỗi); RSVP thật (khách mời xác nhận không cần tài khoản, cặp
  đôi xem số lượng/danh sách, lưu máy chủ, giới hạn lạm dụng); nhạc
  nền 5 giai điệu gốc tự sản xuất tự host, nghe thử 5 giây, phát khi
  khách mở phong bì; dòng giới thiệu kín đáo cuối trang khách mời.
  Kiểm chứng local: typecheck sạch, build thành công, lint không lỗi
  mới, test API phễu/RSVP/thanh toán/webhook/payload quá lớn đạt.
  Chi tiết: `docs/nhat-ky-phat-trien.md` mục P1 12/12/2026.
- [x] 12/12/2026 — P0 luồng khách điện thoại 6 bước, đã deploy
  production, kiểm tra bản thật trang chủ/API/demo bình thường.
- [x] 12/12/2026 — `AGENTS.md` + `TASK.md` + nhật ký trong repo.

## Ràng buộc nhắc lại

- Push = deploy production, Vercel giới hạn lượt deploy: chỉ push một lần
  khi xong và đã kiểm chứng local.
- Không test tải/phá hoại lên production. Không ghi bí mật/dữ liệu khách
  thật vào repo. Kim chỉ nam và luật đầy đủ ở `AGENTS.md`.
