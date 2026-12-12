import { NextResponse } from "next/server";
import { getInvitation, updateInvitation } from "@/lib/server-store";
import { isFunnelStep, recordFunnelStep } from "@/lib/funnel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Ghi mốc phễu khách (đo bỏ cuộc từng bước) — xem lib/funnel.ts.
 * Body: { step, t } với t = editToken của chính thiệp này (khách chỉ ghi
 * được phễu cho thiệp của mình), step thuộc whitelist FUNNEL_STEPS.
 * Chỉ ghi lần đầu mỗi bước; gọi lại trả recorded=false, không ghi DB thêm.
 * Không lưu tên/token trong sự kiện.
 * Trả: 404 thiệp không tồn tại · 403 link sửa không đúng · 400 bước lạ ·
 *      200 { ok: true, recorded: boolean }
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = decodeURIComponent(params.id);
    const body = (await req.json().catch(() => ({}))) as { step?: unknown; t?: unknown };
    const rec = await getInvitation(id);
    if (!rec) return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });
    if (typeof body.t !== "string" || !body.t || !rec.editToken || body.t !== rec.editToken) {
      return NextResponse.json({ ok: false, error: "Link không đúng." }, { status: 403 });
    }
    if (!isFunnelStep(body.step)) {
      return NextResponse.json({ ok: false, error: "Bước không hợp lệ." }, { status: 400 });
    }
    const step = body.step;
    // Đã ghi rồi thì thôi — khỏi chạm DB/updatedAt cho mỗi lần khách mở lại.
    if ((rec.history ?? []).some((h) => h?.kind === "phễu" && h.label === step)) {
      return NextResponse.json({ ok: true, recorded: false });
    }
    // recordFunnelStep kiểm tra lại trong patch (bản ghi vừa đọc lại) nên
    // hai lần gọi sát nhau cũng chỉ ghi một mốc.
    let recorded = false;
    await updateInvitation(id, (r) => {
      const out = recordFunnelStep(r, step);
      recorded = out.recorded;
      return out.rec;
    });
    return NextResponse.json({ ok: true, recorded });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi máy chủ.";
    const status = msg.includes("Chưa có database") ? 503 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
