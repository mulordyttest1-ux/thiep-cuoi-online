import { NextResponse } from "next/server";
import { getInvitation, updateInvitation } from "@/lib/server-store";
import type { InvitationData } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Lưu lựa chọn THIỆP ONLINE của khách (mẫu, ảnh, lời mời, câu chuyện,
 * lịch trình, QR mừng cưới, mục hiển thị) từ luồng điện thoại ở trang
 * khách /khach/<id>. Xác thực bằng chính link sửa của khách (editToken).
 *
 * Chỉ nhận các trường ONLINE trong whitelist — trường in (tên, ngày, giờ,
 * địa điểm, cha mẹ, vị thứ...) không sửa được qua đường này, nên khách
 * chốt in xong vẫn tự làm thiệp online được mà bản in không bị đụng.
 * Đã trả tiền online rồi thì không đổi mẫu qua đây nữa (mẫu đã trả tiền
 * là mẫu của link chính thức).
 */
const ONLINE_FIELDS = [
  "templateId",
  "photoUrl",
  "message",
  "story",
  "scheduleText",
  "bankCode",
  "accountNumber",
  "accountName",
  "hiddenBlocks",
  "shownBlocks",
  "musicId",
  "rsvpEnabled",
] as const;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = decodeURIComponent(params.id);
    const body = (await req.json()) as {
      token?: string;
      patch?: Partial<InvitationData>;
    };
    const rec = await getInvitation(id);
    if (!rec) return NextResponse.json({ ok: false, error: "Không tìm thấy thiệp." }, { status: 404 });
    if (!body.token || body.token !== rec.editToken) {
      return NextResponse.json({ ok: false, error: "Link không đúng." }, { status: 403 });
    }
    // Trần độ dài từng trường: chặn dữ liệu rác/khổng lồ ghi vào thiệp.
    const MAX_LEN: Record<string, number> = {
      templateId: 64,
      photoUrl: 2_500_000, // ảnh đã nén dạng data URL
      message: 2000,
      story: 2000,
      scheduleText: 2000,
      bankCode: 16,
      accountNumber: 32,
      accountName: 80,
      musicId: 64,
    };
    const patch: Partial<InvitationData> = {};
    for (const field of ONLINE_FIELDS) {
      if (body.patch && field in body.patch) {
        if (field === "templateId" && rec.status === "paid_online") continue;
        const value = body.patch[field];
        if (field === "hiddenBlocks" || field === "shownBlocks") {
          if (!Array.isArray(value) || value.length > 20 || value.some((v) => typeof v !== "string" || v.length > 32)) {
            return NextResponse.json({ ok: false, error: "Dữ liệu không hợp lệ." }, { status: 400 });
          }
        } else if (field === "rsvpEnabled") {
          if (typeof value !== "boolean") {
            return NextResponse.json({ ok: false, error: "Dữ liệu không hợp lệ." }, { status: 400 });
          }
        } else if (typeof value !== "string" || value.length > (MAX_LEN[field] ?? 2000)) {
          return NextResponse.json({ ok: false, error: "Dữ liệu không hợp lệ." }, { status: 400 });
        }
        (patch as Record<string, unknown>)[field] = value;
      }
    }
    const updated = await updateInvitation(id, (r) => ({
      ...r,
      data: { ...r.data, ...patch, id: r.id },
      updatedAt: new Date().toISOString(),
    }));
    return NextResponse.json({ ok: true, status: updated?.status ?? rec.status });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi máy chủ.";
    const status = msg.includes("Chưa có database") ? 503 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
