# AGENTS.md — đọc file này trước khi sửa bất cứ thứ gì

Bạn là agent tiếp quản repo này. File này và nhật ký là bộ nhớ của dự án.
Đừng dựa vào trí nhớ phiên trước; dựa vào hai file dưới đây và code hiện tại.

## Thứ tự đọc bắt buộc

1. File này (`AGENTS.md`) — luật vận hành, điều cấm, cách kiểm chứng.
2. `TASK.md` — trạng thái công việc hiện tại: đang làm/bị chặn, đang chờ
   theo ưu tiên, đã xong kèm bằng chứng. Đây là nơi biết làm gì tiếp theo.
3. `docs/nhat-ky-phat-trien.md` — đã làm gì, vì sao, quyết định cũ.
   Đọc mục mới nhất trước, rồi lùi dần nếu cần bối cảnh.
4. `README.md` — kiến trúc, luồng bán, biến môi trường (chỉ tên, không giá trị).
5. Code của khu vực sắp sửa. Đừng sửa theo mô tả trong nhật ký mà không đọc code thật.

Sau mỗi đợt việc: cập nhật cả `TASK.md` (trạng thái) và nhật ký (lý do +
kiểm chứng) trong cùng lần push với code.

## Dự án là gì

Thiệp cưới online bán kèm khách in thiệp vật lý. Khách duyệt/chốt nội dung in
qua link sửa `/khach/<id>`, sau đó tự làm thiệp online trong cùng link và trả
100.000đ qua QR SePay để mở link gửi khách mời. Production:
https://chung-doi.vercel.app (Vercel project `chung-doi`, tự deploy khi push
`main`). Backend Supabase (gói free, tự pause sau ~1 tuần không hoạt động —
đã có keep-alive ping ngoài repo; nếu API trả 500 hàng loạt, kiểm tra Supabase
có bị pause không trước khi sửa code).

## Kim chỉ nam sản phẩm (không thương lượng)

Người dùng không bao giờ phải học cách dùng, vì sản phẩm chỉ cho họ chọn giữa
các phương án đúng sẵn. Hệ quy chiếu: bắt đầu như Canva, chọn mẫu như
Instagram, điền thông tin như Typeform, xử lý ảnh như Adobe, xuất bản như
Shopify. Mọi màn hình khách phải qua 5 câu: khách đang chọn hay đang phải
nghĩ? Mặc định đã đúng/đẹp sẵn chưa? Đúng một hành động chính trong tầm ngón
cái chưa? Thoát ra mở lại có vào đúng chỗ dở không? Làm sai hệ thống có tự
chặn không? Không xây trình biên tập kéo thả tự do.

## Luật vận hành

- **Push = deploy production.** Vercel giới hạn lượt deploy: làm và test toàn
  bộ ở local, chỉ push đúng một lần khi đã xong và đã kiểm chứng. Không push
  thăm dò, không push từng commit nhỏ.
- Không test tải/phá hoại lên production, Supabase hay bên thứ ba. Test lạm
  dụng chỉ chạy trên server local.
- Không ghi mật khẩu, token, khóa, dữ liệu khách thật vào code, nhật ký hay
  commit. Biến môi trường chỉ nhắc tên.
- Không đổi giá, schema Supabase, luồng thanh toán SePay, đồng bộ in/ghost
  text nếu nhiệm vụ không nói rõ. Đã trả tiền thì không đổi mẫu — chốt này
  phải giữ.
- Mặt khách không hiện thuật ngữ kỹ thuật (localStorage, token, đồng bộ,
  CEP...). Chữ ô nhập tối thiểu 16px (iPhone tự phóng to nếu nhỏ hơn).
- Khách chỉ sửa được dữ liệu của chính họ qua link sửa; API phía khách phải
  whitelist trường + trần độ dài, không tin dữ liệu gửi lên.

## Kiểm chứng trước khi push

1. `npx tsc --noEmit` sạch.
2. `npm run build` thành công; `npm run lint` không lỗi mới.
3. Chạy local, đi hết luồng khách ở viewport điện thoại 390×844 bằng dữ liệu
   demo, chụp màn hình từng bước.
4. Test API/phá hoại ở local: token sai/thiếu, chèn trường ngoài whitelist,
   payload rác/quá lớn, webhook sai chữ ký/thiếu tiền/phát lại, dùng tính
   năng trả tiền trước khi trả, chuỗi XSS trong trường khách nhập.
5. Ghi kết quả thật vào nhật ký, kể cả phần chưa kiểm chứng được. Không tuyên
   bố chống DDoS quy mô lớn từ test local — đó là lớp biên Vercel/Cloudflare.

## Ghi nhật ký (bắt buộc, viết cho agent sau)

Sau mỗi đợt thay đổi, thêm mục mới lên đầu phần nhật ký trong
`docs/nhat-ky-phat-trien.md` theo mẫu:

```
## DD/MM/YYYY — <tên đợt>

**Vấn đề:** <điểm gãy cụ thể, kèm bằng chứng>
**Đã làm:** <file + thay đổi + lý do, đủ để agent sau không phải đoán>
**Kiểm chứng:** <lệnh đã chạy, kết quả, giới hạn của việc kiểm chứng>
**Chưa làm / rủi ro:** <việc để lại, điều chưa chắc>
**Bước tiếp theo:** <việc cụ thể nhất tiếp theo, ai làm>
```

Viết cho agent đọc để làm tiếp, không viết báo cáo cho người. Ưu tiên: trạng
thái hiện tại, quyết định kèm lý do, điều cấm/ràng buộc, cách kiểm chứng lại.
Nếu một quyết định cũ bị thay thế, ghi rõ nó bị thay thế bởi cái gì — đừng để
hai chỉ dẫn mâu thuẫn cùng tồn tại.
