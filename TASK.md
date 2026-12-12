# TASK.md — trạng thái công việc hiện tại

Agent tiếp quản: đọc `AGENTS.md` trước, rồi file này, rồi
`docs/nhat-ky-phat-trien.md`. Cập nhật file này mỗi khi trạng thái đổi:
việc xong chuyển xuống mục Đã xong kèm bằng chứng, việc mới thêm vào Đang chờ.
Không để trạng thái cũ mâu thuẫn với code.

Cập nhật lần cuối: 12/12/2026.

## Đang làm / bị chặn

- [ ] **Chờ chủ repo test P0 trên điện thoại thật** (link khách thật hoặc
  demo): chỗ nào phải nghĩ/phải đoán/thừa thao tác là danh sách sửa đợt
  sau. Không tự sửa tiếp trước khi có phản hồi này, trừ lỗi chặn luồng.
  Lưu ý: bản sửa `TASK.md`/nhật ký ghi nhận deploy này là commit local,
  chưa push — đi cùng lần push kế tiếp để không tốn lượt deploy Vercel
  chỉ cho tài liệu. Trên GitHub, `TASK.md` vẫn còn ghi "chưa push".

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
  điện thoại 390×844. Đã push đúng một lần lên `main` 12/12/2026,
  Vercel deploy production xong; kiểm tra bản thật: trang chủ 200,
  `/khach/demo` 200, API `id=demo` trả `ok:true`, dữ liệu demo nguyên.
  Chi tiết: `docs/nhat-ky-phat-trien.md` mục 12/12/2026.
- [x] 12/12/2026 — `AGENTS.md` + `TASK.md` + nhật ký trong repo để agent
  tiếp quản tự biết đọc gì, làm gì tiếp.

## Ràng buộc nhắc lại

- Push = deploy production, Vercel giới hạn lượt deploy: chỉ push một lần
  khi xong và đã kiểm chứng local.
- Không test tải/phá hoại lên production. Không ghi bí mật/dữ liệu khách
  thật vào repo. Kim chỉ nam và luật đầy đủ ở `AGENTS.md`.
