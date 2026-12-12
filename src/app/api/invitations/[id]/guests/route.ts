import { NextResponse } from "next/server";
import { getInvitation, newToken, updateInvitation } from "@/lib/server-store";
import { isAdminRequest, originOf } from "@/lib/server-auth";
import { recordFunnelStep } from "@/lib/funnel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Tạo link riêng cho 1 khách — CHỈ khi thiệp đã trả tiền (paid_online).
 * Chưa trả tiền thì từ chối: đây là chốt chặn chống xài chùa.
 * Ai gọi được: Thiết kế (token admin, như cũ) HOẶC chính khách của thiệp
 * này bằng link sửa của họ (editToken trong body) — để khách tự dán danh
 * sách và tự tạo link gửi khách, không cần chờ Thiết kế.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const body = (await req.json().catch(() => ({}))) as { guestName?: string; token?: string };
  const guestName = (body.guestName ?? "").trim();
  if (!guestName || guestName.length > 80) return NextResponse.json({ ok: false, error: "Tên khách không hợp lệ." }, { status: 400 });
  const rec = await getInvitation(id);
  if (!rec) return NextResponse.json({ ok: false, error: "Không tìm thấy thiệp." }, { status: 404 });
  const isOwner = Boolean(body.token) && body.token === rec.editToken;
  if (!isAdminRequest(req) && !isOwner) {
    return NextResponse.json({ ok: false, error: "Link không đúng." }, { status: 401 });
  }
  if (rec.status !== "paid_online") {
    return NextResponse.json({
      ok: false,
      error: "Thiệp chưa trả tiền thiệp online nên chưa tạo được link khách. Khách trả tiền xong mới tạo link.",
      status: rec.status,
    }, { status: 403 });
  }
  const token = rec.guestTokens[guestName] ?? newToken();
  await updateInvitation(id, (r) =>
    recordFunnelStep(
      { ...r, guestTokens: { ...r.guestTokens, [guestName]: token }, updatedAt: new Date().toISOString() },
      "create_guest_links"
    ).rec
  );
  const origin = originOf(req);
  return NextResponse.json({
    ok: true,
    guestName,
    guestUrl: `${origin}/thiep/${encodeURIComponent(id)}?gt=${token}&guest=${encodeURIComponent(guestName)}`,
  });
}
