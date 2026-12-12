import { NextResponse } from "next/server";
import { getInvitation, updateInvitation } from "@/lib/server-store";
import { rsvpsOf, summarizeRsvps, upsertRsvp, validateRsvpInput } from "@/lib/rsvp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * RSVP khách mời xác nhận tham dự — lưu trong messages, xem lib/rsvp.ts.
 *
 * POST body: { gt, guestName, attending: "yes"|"no"|"maybe", partySize, note }
 *   gt = guestToken chung của thiệp HOẶC token riêng từng khách
 *   (guestTokens). Chỉ khi thiệp đã trả tiền (paid_online) — chưa trả thì
 *   link khách chưa mở, RSVP cũng chưa nhận.
 *   Cùng guestName gửi lại thì thay bản cũ. Trần 1000 RSVP/thiệp.
 *   Trả: 404 không có thiệp · 403 link khách không đúng / chưa trả tiền ·
 *        400 dữ liệu sai (tên >80, note >300, partySize ngoài 1–10…) ·
 *        409 danh sách đã đầy · 200 { ok: true, rsvp }
 *
 * GET ?t=<editToken> (chính cặp đôi xem danh sách của mình):
 *   404 · 403 link sửa không đúng ·
 *   200 { ok: true, rsvps: [{guestName, attending, partySize, note, at}],
 *         counts: { yes, no, maybe, totalGuests } }
 *   totalGuests = tổng partySize của nhóm "yes" (số ghế dự kiến).
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = decodeURIComponent(params.id);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const rec = await getInvitation(id);
    if (!rec) return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });

    const gt = typeof body.gt === "string" ? body.gt : "";
    const gtOk =
      Boolean(gt) &&
      ((Boolean(rec.guestToken) && gt === rec.guestToken) ||
        Object.values(rec.guestTokens ?? {}).includes(gt));
    if (!gtOk) {
      return NextResponse.json({ ok: false, error: "Link không đúng." }, { status: 403 });
    }
    if (rec.status !== "paid_online") {
      return NextResponse.json(
        { ok: false, error: "Thiệp online chưa mở nên chưa nhận xác nhận tham dự.", status: rec.status },
        { status: 403 }
      );
    }

    const checked = validateRsvpInput(body);
    if (!checked.ok) {
      return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
    }

    // Kiểm tra trần ngay trong patch trên bản ghi vừa đọc lại, để hai lần
    // gửi sát nhau không cùng lọt qua trần / ghi đè mất của nhau trong
    // cùng một lần đọc-ghi.
    let result: ReturnType<typeof upsertRsvp> | null = null;
    await updateInvitation(id, (r) => {
      result = upsertRsvp(r.chat ?? [], checked.value);
      if (!result.ok) return r;
      return { ...r, chat: result.chat, updatedAt: result.entry.at };
    });
    const final = result as ReturnType<typeof upsertRsvp> | null;
    if (!final || !final.ok) {
      const error = final && !final.ok ? final.error : "Danh sách xác nhận đã đầy.";
      return NextResponse.json({ ok: false, error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, rsvp: final.entry });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi máy chủ.";
    const status = msg.includes("Chưa có database") ? 503 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = decodeURIComponent(params.id);
    const t = new URL(req.url).searchParams.get("t") ?? "";
    const rec = await getInvitation(id);
    if (!rec) return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });
    if (!t || !rec.editToken || t !== rec.editToken) {
      return NextResponse.json({ ok: false, error: "Link không đúng." }, { status: 403 });
    }
    const rsvps = rsvpsOf(rec.chat ?? []);
    return NextResponse.json({ ok: true, rsvps, counts: summarizeRsvps(rsvps) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi máy chủ.";
    const status = msg.includes("Chưa có database") ? 503 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
