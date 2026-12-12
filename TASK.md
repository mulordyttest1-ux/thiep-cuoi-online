# TASK.md — trạng thái công việc hiện tại

Agent tiếp quản: đọc `AGENTS.md` trước, rồi file này, rồi
`docs/nhat-ky-phat-trien.md`. Cập nhật file này mỗi khi trạng thái đổi:
việc xong chuyển xuống mục Đã xong kèm bằng chứng, việc mới thêm vào Đang chờ.
Không để trạng thái cũ mâu thuẫn với code.

Cập nhật lần cuối: 12/12/2026.

## Đang làm / bị chặn

- [ ] **Push đợt P0 lên `main` đúng một lần** để Vercel deploy production.
  Code đã xong và kiểm chứng ở local (xem Đã xong). Bị chặn duy nhất:
  máy làm việc chưa đăng nhập GitHub. Chủ repo tự cấp quyền đăng nhập
  (`gh auth login` device flow, tài khoản `mulordyttest1-ux`), sau đó agent
  push một lần, chờ Vercel deploy, kiểm tra https://chung-doi.vercel.app
  (trang khách demo + API `id=demo` trả ok), rồi ghi kết quả vào nhật ký
  và chuyển mục này xuống Đã xong.

## Đang chờ (theo thứ tự ưu tiên)

- [ ] Đo phễu khách: gắn sự kiện mở link → chốt in → thấy ưu đãi → chọn mẫu
  → thêm ảnh → thanh toán → tạo link khách → gửi khách đầu tiên. Cần số
  liệu bỏ cuộc từng bước trước khi sửa tiếp.
- [ ] P1 ảnh/nội dung/khách mời: tự cắt ảnh tránh mất mặt, kiểm tra ngày
  âm/dương + vị thứ tự động trước chốt, RSVP thật (bản hiện tại đã gỡ RSVP),
  nhạc nền chọn từ danh sách ngắn nghe thử.
- [ ] Xác nhận thanh toán thật đầu tiên qua SePay chạy hết luồng trên
  production (webhook mở khóa, link khách mở được). Chưa có giao dịch thật
  nào được kiểm chứng.
- [ ] Tên miền riêng + Cloudflare đứng trước (chống DDoS/bot ở biên).
  Chờ chủ repo quyết định tên miền.
- [ ] Mặt tiền thứ hai mức giá cao làm mỏ neo cho gói 100k; vòng lặp giới
  thiệu từ trang khách mời. Chỉ làm sau khi phễu P0 có số liệu.

## Đã xong

- [x] 12/12/2026 — P0 luồng khách điện thoại 6 bước trong `/khach/<id>`
  (`CustomerOnlineWizard.tsx`), API khách tự lưu lựa chọn online + tự tạo
  link khách bằng link sửa, giới hạn tốc độ API + chặn body >4MB
  (`src/middleware.ts`). Kiểm chứng local: typecheck sạch, build thành
  công, lint không lỗi mới, 28/28 test API/phá hoại đạt, chụp 7 màn hình
  điện thoại 390×844. Chưa push (xem Đang làm). Chi tiết:
  `docs/nhat-ky-phat-trien.md` mục 12/12/2026.
- [x] 12/12/2026 — `AGENTS.md` + `TASK.md` + nhật ký trong repo để agent
  tiếp quản tự biết đọc gì, làm gì tiếp.

## Ràng buộc nhắc lại

- Push = deploy production, Vercel giới hạn lượt deploy: chỉ push một lần
  khi xong và đã kiểm chứng local.
- Không test tải/phá hoại lên production. Không ghi bí mật/dữ liệu khách
  thật vào repo. Kim chỉ nam và luật đầy đủ ở `AGENTS.md`.
