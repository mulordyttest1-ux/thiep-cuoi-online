import { NextResponse, type NextRequest } from "next/server";

/**
 * Chống lạm dụng ở tầng ứng dụng cho các API:
 *  - Giới hạn tốc độ theo IP (bộ đếm trong bộ nhớ của từng máy chủ —
 *    trên Vercel mỗi instance đếm riêng nên đây là lưới giảm tải và
 *    chống dò mã, không thay được lớp chống DDoS ở biên của Vercel).
 *  - Chặn body quá lớn trước khi route đọc JSON.
 * Mức đặt đủ rộng cho khách thật: khách dán danh sách 200 người tạo
 * link hàng loạt vẫn dưới ngưỡng; riêng cửa nhập mã quản trị chặt hơn
 * nhiều để chống dò mã.
 */

const WINDOW_MS = 60_000;
const MAX_BODY_BYTES = 4 * 1024 * 1024; // ảnh đã nén tối đa ~1MB, chừa rộng

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function limitFor(pathname: string, method: string): number {
  if (pathname === "/api/admin/verify") return 10; // chống dò mã quản trị
  if (pathname === "/api/webhooks/sepay") return 120; // SePay gọi lại khi lỗi
  // Mốc phễu + RSVP: khách thật chỉ gọi vài lần (8 bước phễu, 1–2 lần
  // RSVP), 60/phút/IP/thiệp vẫn rộng cho cả nhóm khách chung Wi-Fi tiệc
  // cưới mà chặn được vòng lặp ghi DB / lấp trần RSVP từ một IP.
  if (method !== "GET" && /^\/api\/invitations\/[^/]+\/(events|rsvp)$/.test(pathname)) return 60;
  if (method !== "GET") return 300; // gồm tạo link khách hàng loạt
  return 600;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu gửi lên quá lớn." },
      { status: 413 }
    );
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  // events/rsvp đếm riêng theo route: nếu gộp chung xô với save/chat của
  // cùng thiệp, khách sửa nhiều lần sẽ làm mốc phễu/RSVP bị 429 oan.
  const routeSuffix = /^\/api\/invitations\/[^/]+\/(events|rsvp)$/.exec(pathname)?.[1];
  const key = `${ip}:${pathname.split("/").slice(0, 4).join("/")}${routeSuffix ? `/${routeSuffix}` : ""}:${req.method}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    bucket.count += 1;
    if (bucket.count > limitFor(pathname, req.method)) {
      return NextResponse.json(
        { ok: false, error: "Bạn thao tác hơi nhanh, đợi một phút rồi thử lại nhé." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }
  }

  // Dọn bộ đếm cũ để bộ nhớ không phình theo số IP lạ.
  if (buckets.size > 5000) {
    buckets.forEach((b, k) => {
      if (b.resetAt <= now) buckets.delete(k);
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
