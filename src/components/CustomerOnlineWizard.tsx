"use client";

/**
 * Luồng thiệp online cho KHÁCH trên điện thoại — nằm ngay trong trang
 * khách /khach/<id>, dưới phần duyệt mẫu in.
 *
 * Kim chỉ nam: khách không bao giờ phải học cách dùng, vì sản phẩm chỉ
 * cho họ chọn giữa các phương án đúng sẵn.
 *  - Mở ra là thiệp đã đẹp, nội dung lấy sẵn từ thiệp in (không điền lại).
 *  - Chọn mẫu bằng vuốt ngang toàn thẻ, dữ liệu thật áp sẵn như filter.
 *  - Ảnh: chọn bộ mẫu đẹp sẵn / tải ảnh thật / bổ sung sau — không chặn.
 *  - Lời mời + câu chuyện: chọn câu viết sẵn, sửa thêm nếu thích.
 *  - Tính năng là công tắc bật/tắt, QR mừng cưới chọn ngân hàng từ
 *    danh sách (không gõ mã ngân hàng).
 *  - Khách mời: dán cả danh sách, tự tách người, tự tạo link riêng.
 *  - Ưu đãi chốt in + QR thanh toán dùng đúng hệ thống sẵn có; bản xem
 *    trước giữ nguyên kể cả khi chưa thanh toán.
 * Mỗi màn hình một việc, nút chính cố định ở đáy trong tầm ngón cái,
 * thanh tiến độ 6 bước, trạng thái lưu tự động luôn hiện.
 *
 * Lưu lựa chọn: qua /api/invitations/<id>/online (chỉ trường online,
 * xác thực bằng link sửa của khách) — bản in không bị đụng. Link không
 * máy chủ (?d=) thì lưu trên máy này qua onPatch của trang khách.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { InvitationData } from "@/lib/types";
import { formatDateVi } from "@/lib/types";
import { PRESET_PHOTOS, getTemplate } from "@/lib/templates";
import { BLOCKS, blockAppliesTo, hasBlockContent, isBlockVisible, toggleBlockPatch } from "@/lib/blocks";
import { ONLINE_PRICE_VND, formatVnd } from "@/lib/payment";
import { copyText, encodeShare } from "@/lib/store";
import { compressImage } from "@/lib/image";
import { MUSIC_TRACKS, getMusicTrack, isMusicPlayable } from "@/lib/music";

/** Các bước phễu khách (đo bỏ cuộc từng bước). "payment" do máy chủ ghi
 *  khi nhận tiền, phía khách không bắn bước đó. */
export type FunnelStep =
  | "open_link"
  | "print_lock"
  | "see_offer"
  | "choose_template"
  | "add_photos"
  | "create_guest_links"
  | "first_guest_sent";

/** Bắn sự kiện phễu kiểu bắn-rồi-quên: lỗi mạng/máy chủ đều im lặng,
 *  không bao giờ chặn hay làm chậm việc khách đang làm. Chỉ bắn khi có
 *  link sửa của chính khách (editToken). */
export function trackFunnelEvent(invitationId: string, editToken: string | null, step: FunnelStep) {
  if (!editToken) return;
  try {
    void fetch(`/api/invitations/${encodeURIComponent(invitationId)}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step, t: editToken }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Im lặng tuyệt đối.
  }
}

type RsvpSummary = {
  yes: number;
  no: number;
  maybe: number;
  totalGuests: number;
  rows: { name: string; label: string; count: number }[];
};

const FEATURED_IDS = ["song-phung-do", "nhat-binh-do", "minimal-do-do", "song-hy-do", "hoa-moc", "cam-thach-vang"];

const MESSAGE_OPTIONS = [
  "Trân trọng kính mời bạn đến chung vui cùng gia đình chúng tôi trong ngày trọng đại này. Sự hiện diện của bạn là niềm vinh hạnh cho gia đình chúng tôi.",
  "Chúng tôi rất mong được đón bạn trong ngày cưới của mình. Hãy đến và cùng chia sẻ khoảnh khắc hạnh phúc này với hai đứa nhé!",
  "Ngày vui sẽ trọn vẹn hơn khi có bạn bên cạnh. Trân trọng mời bạn đến dự tiệc cưới và chung vui cùng gia đình chúng tôi.",
  "Thương mời bạn đến dự lễ cưới của chúng mình — một ngày đặc biệt mà chúng mình muốn chia sẻ cùng những người thân yêu nhất.",
];

const STORY_OPTIONS = [
  "Từ những buổi cà phê đầu tiên đến lời cầu hôn, mỗi khoảnh khắc bên nhau đều dẫn chúng tôi tới ngày hôm nay.",
  "Gặp nhau là duyên, ở lại bên nhau là lựa chọn. Hôm nay, chúng tôi chọn nhau cho cả quãng đời còn lại.",
  "Câu chuyện của chúng tôi bắt đầu bằng một lần tình cờ, và từ đó chưa ngày nào muốn rời xa nhau.",
];

const BANKS = [
  { code: "VCB", name: "Vietcombank" },
  { code: "TCB", name: "Techcombank" },
  { code: "MB", name: "MB Bank" },
  { code: "ACB", name: "ACB" },
  { code: "BIDV", name: "BIDV" },
  { code: "ICB", name: "VietinBank" },
  { code: "TPB", name: "TPBank" },
  { code: "VPB", name: "VPBank" },
  { code: "STB", name: "Sacombank" },
  { code: "HDB", name: "HDBank" },
  { code: "MSB", name: "MSB" },
  { code: "OCB", name: "OCB" },
  { code: "SHB", name: "SHB" },
  { code: "EIB", name: "Eximbank" },
  { code: "VIB", name: "VIB" },
];

const STEP_LABELS = ["Chọn mẫu", "Ảnh cưới", "Lời mời", "Tính năng", "Khách mời", "Nhận thiệp"];

type PayInfo = {
  amountText: string;
  memo: string;
  qrUrl: string | null;
  configured: boolean;
  accountName?: string;
  bankCode?: string;
  accountNumber?: string;
};

export default function CustomerOnlineWizard({
  invitationId,
  editToken,
  data,
  printConfirmed,
  onPatch,
}: {
  invitationId: string;
  editToken: string | null;
  data: InvitationData;
  /** Khách đã chốt thiệp in chưa — chốt rồi mới mở thanh toán online. */
  printConfirmed: boolean;
  onPatch: (patch: Partial<InvitationData>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [notice, setNotice] = useState("");
  const [pay, setPay] = useState<PayInfo | null>(null);
  const [payLoading, setPayLoading] = useState(false);
  const [paid, setPaid] = useState(false);
  const [premiumLink, setPremiumLink] = useState("");
  const [guestText, setGuestText] = useState("");
  const [guestLinks, setGuestLinks] = useState<Record<string, string>>({});
  const [guestBusy, setGuestBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [photoLater, setPhotoLater] = useState(false);
  const [qrOn, setQrOn] = useState(Boolean(data.bankCode && data.accountNumber));
  const fileRef = useRef<HTMLInputElement>(null);
  const offerRef = useRef<HTMLElement>(null);
  const firedSteps = useRef<Set<FunnelStep>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewId, setPreviewId] = useState("");
  const [rsvp, setRsvp] = useState<RsvpSummary | null>(null);
  const rsvpFetched = useRef(false);

  /** Mỗi bước phễu chỉ bắn một lần trong một lần mở trang. */
  const trackOnce = (step: FunnelStep) => {
    if (firedSteps.current.has(step)) return;
    firedSteps.current.add(step);
    trackFunnelEvent(invitationId, editToken, step);
  };

  // Thẻ ưu đãi lần đầu lọt vào màn hình = khách đã thấy ưu đãi.
  useEffect(() => {
    const el = offerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackOnce("see_offer");
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tắt nhạc nghe thử khi đóng luồng / rời trang.
  useEffect(
    () => () => {
      if (audioTimer.current) clearTimeout(audioTimer.current);
      audioRef.current?.pause();
    },
    []
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatch = useRef<Partial<InvitationData>>({});

  // Thoát ra giữa chừng, mở lại vào đúng bước đang làm dở + giữ danh
  // sách khách đã dán (lưu trên máy này, theo từng thiệp).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`td_online_wizard_${invitationId}`);
      if (raw) {
        const saved = JSON.parse(raw) as { step?: number; guestText?: string };
        if (typeof saved.step === "number") setStep(Math.min(Math.max(saved.step, 0), STEP_LABELS.length - 1));
        if (typeof saved.guestText === "string") setGuestText(saved.guestText);
      }
    } catch {
      // Không đọc được thì bắt đầu từ bước 1 như thường.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      window.localStorage.setItem(`td_online_wizard_${invitationId}`, JSON.stringify({ step, guestText }));
    } catch {
      // Máy không cho lưu thì bỏ qua, luồng vẫn chạy.
    }
  }, [invitationId, step, guestText]);

  const templates = useMemo(() => {
    // Mẫu đang chọn luôn đứng đầu để khách mở ra thấy ngay thiệp của mình.
    const current = getTemplate(data.templateId);
    const featured = FEATURED_IDS.filter((id) => id !== current.id).map((id) => getTemplate(id));
    return [current, ...featured];
  }, [data.templateId]);

  const guests = useMemo(() => {
    const seen = new Set<string>();
    return guestText
      .split(/[\n,;]+/)
      .map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
      .slice(0, 500)
      .filter((s) => {
        if (!s || seen.has(s.toLowerCase())) return false;
        seen.add(s.toLowerCase());
        return true;
      });
  }, [guestText]);

  /** Áp lựa chọn ngay + lưu tự động (gộp các lần chạm liên tiếp). */
  const patch = (p: Partial<InvitationData>) => {
    onPatch(p);
    if (!editToken) {
      setSaveState("saved");
      return;
    }
    pendingPatch.current = { ...pendingPatch.current, ...p };
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const body = pendingPatch.current;
      pendingPatch.current = {};
      try {
        const res = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/online`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: editToken, patch: body }),
        });
        const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setSaveState(res.ok && j.ok ? "saved" : "error");
      } catch {
        setSaveState("error");
      }
    }, 600);
  };

  const demoUrl = () => {
    try {
      return `${window.location.origin}/thiep/demo?d=${encodeShare({ ...data, id: "demo" })}&from=wizard`;
    } catch {
      return "";
    }
  };

  const fetchPay = async () => {
    if (!editToken) return;
    setPayLoading(true);
    setNotice("");
    try {
      const res = await fetch(
        `/api/invitations/${encodeURIComponent(invitationId)}/payment?template=${encodeURIComponent(data.templateId)}`
      );
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (j.alreadyPaid) {
        setPaid(true);
        setPremiumLink(String(j.premiumLink ?? j.guestUrl ?? ""));
      } else if (j.ok && j.configured) {
        setPay({
          amountText: String(j.amountText ?? formatVnd(ONLINE_PRICE_VND)),
          memo: String(j.memo ?? ""),
          qrUrl: (j.qrUrl as string | null) ?? null,
          configured: true,
          accountName: j.accountName as string | undefined,
          bankCode: j.bankCode as string | undefined,
          accountNumber: j.accountNumber as string | undefined,
        });
      } else {
        setPay({
          amountText: String(j.amountText ?? formatVnd(ONLINE_PRICE_VND)),
          memo: String(j.memo ?? ""),
          qrUrl: null,
          configured: false,
        });
      }
    } catch {
      setNotice("Chưa kết nối được để lấy mã thanh toán. Bạn thử lại sau ít phút nhé.");
    }
    setPayLoading(false);
  };

  // Tới bước cuối + đã chốt in thì tự lấy QR, khách không phải bấm thêm.
  useEffect(() => {
    if (open && step === 5 && printConfirmed && editToken && !pay && !paid && !payLoading) {
      void fetchPay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, printConfirmed]);

  const checkPaid = async () => {
    setPayLoading(true);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/status`);
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (j.status === "paid_online") {
        await fetchPay();
        setNotice("Đã nhận được thanh toán — thiệp online của hai bạn đã mở!");
      } else {
        setNotice("Chưa thấy thanh toán. Nếu bạn vừa chuyển, đợi 1–2 phút rồi bấm kiểm tra lại nhé.");
      }
    } catch {
      setNotice("Chưa kiểm tra được. Bạn thử lại sau ít phút nhé.");
    }
    setPayLoading(false);
  };

  const createGuestLinks = async () => {
    if (!editToken || guests.length === 0) return;
    setGuestBusy(true);
    setNotice("");
    const next: Record<string, string> = { ...guestLinks };
    let failed = 0;
    for (const name of guests) {
      if (next[name]) continue;
      try {
        const res = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/guests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ guestName: name, token: editToken }),
        });
        const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.ok && j.ok && typeof j.guestUrl === "string") next[name] = j.guestUrl;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    setGuestLinks(next);
    if (Object.keys(next).length > Object.keys(guestLinks).length) trackOnce("create_guest_links");
    setGuestBusy(false);
    setNotice(
      failed === 0
        ? "Đã tạo xong link riêng cho từng khách. Bấm sao chép rồi gửi qua Zalo nhé."
        : "Một số link chưa tạo được — bạn bấm tạo lại giúp mình nhé."
    );
  };

  const copy = async (text: string, label: string) => {
    const r = await copyText(text);
    setCopied(r.ok ? `Đã sao chép ${label}.` : "Chưa sao chép được — bạn nhấn giữ vào link để sao chép nhé.");
  };

  const shareLink = async (url: string, title: string) => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Khách hủy chia sẻ — không báo lỗi.
        return;
      }
    }
    await copy(url, "link thiệp");
  };

  const onUpload = (file: File | undefined) => {
    if (!file) return;
    setPhotoLater(false);
    // Khung dọc 4:5, cắt tránh mất mặt (xem src/lib/image.ts).
    compressImage(file, { targetAspectRatio: 4 / 5 })
      .then((url) => {
        patch({ photoUrl: url });
        trackOnce("add_photos");
      })
      .catch(() => setNotice("Chưa đọc được ảnh này. Bạn thử ảnh khác nhé."));
  };

  /** Nghe thử 5 giây rồi tự tắt; bấm lại để tắt ngay. */
  const togglePreview = (trackId: string) => {
    const track = getMusicTrack(trackId);
    if (!isMusicPlayable(track) || !track) return;
    if (previewId === trackId) {
      audioRef.current?.pause();
      setPreviewId("");
      return;
    }
    try {
      if (!audioRef.current) audioRef.current = new Audio();
      audioRef.current.src = track.url;
      void audioRef.current.play().catch(() => setPreviewId(""));
      setPreviewId(trackId);
      if (audioTimer.current) clearTimeout(audioTimer.current);
      audioTimer.current = setTimeout(() => {
        audioRef.current?.pause();
        setPreviewId("");
      }, 5000);
    } catch {
      setPreviewId("");
    }
  };

  // Tổng kết khách xác nhận tham dự cho hai bạn (bước cuối). Lỗi/trống
  // thì ẩn hẳn — không hiện khung rỗng làm khách lo.
  useEffect(() => {
    if (!open || step !== 5 || !editToken || rsvpFetched.current) return;
    rsvpFetched.current = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/invitations/${encodeURIComponent(invitationId)}/rsvp?t=${encodeURIComponent(editToken)}`
        );
        if (!res.ok) return;
        const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (!j || j.ok === false) return;
        const list = (Array.isArray(j.responses) ? j.responses : Array.isArray(j.rsvps) ? j.rsvps : []) as Record<string, unknown>[];
        const counts = (j.counts ?? {}) as Record<string, unknown>;
        const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
        const labelOf = (raw: unknown) => {
          const v = String(raw ?? "").toLowerCase();
          if (["yes", "going", "attend", "attending", "di", "đi", "co", "có"].includes(v)) return "Sẽ đi";
          if (["no", "not_going", "decline", "declined", "khong", "không"].includes(v)) return "Không đi được";
          return "Chưa chắc";
        };
        const rows = list.map((r) => ({
          name: String(r.guestName ?? r.name ?? "Khách mời"),
          label: labelOf(r.status ?? r.attending ?? r.answer),
          count: Math.max(1, num(r.count) || num(r.guests) || num(r.partySize) || 1),
        }));
        const yes = num(counts.yes) || rows.filter((r) => r.label === "Sẽ đi").length;
        const no = num(counts.no) || rows.filter((r) => r.label === "Không đi được").length;
        const maybe = num(counts.maybe) || rows.filter((r) => r.label === "Chưa chắc").length;
        const totalGuests =
          num(counts.totalGuests) ||
          rows.filter((r) => r.label === "Sẽ đi").reduce((sum, r) => sum + r.count, 0);
        if (yes + no + maybe === 0 && rows.length === 0) return;
        setRsvp({ yes, no, maybe, totalGuests, rows });
      } catch {
        // Ẩn nhẹ nhàng.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const names = [data.groomName, data.brideName].filter(Boolean).join(" & ") || "Hai bạn";
  const dateText = data.date ? formatDateVi(data.date) : "";

  const next = () => {
    setNotice("");
    setCopied("");
    // Chưa chọn ảnh và không chọn "bổ sung sau": dùng bộ ảnh mẫu đẹp sẵn.
    if (step === 1 && !data.photoUrl && !photoLater) {
      patch({ photoUrl: PRESET_PHOTOS[0].url });
      trackOnce("add_photos");
    }
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  };
  const back = () => {
    setNotice("");
    setCopied("");
    setStep((s) => Math.max(s - 1, 0));
  };

  const ctaLabel =
    step === 0
      ? "Chọn mẫu này →"
      : step === 1
        ? photoLater
          ? "Bổ sung ảnh sau →"
          : "Dùng ảnh này →"
        : step === 2
          ? "Tiếp tục →"
          : step === 3
            ? "Tiếp: khách mời →"
            : step === 4
              ? paid
                ? "Xong →"
                : "Tiếp: nhận thiệp →"
              : paid
                ? "Gửi thiệp cho khách →"
                : "Để sau cũng được";

  const onCta = () => {
    if (step < 5) return next();
    if (paid) return setStep(4);
    setOpen(false);
  };

  return (
    <>
      {/* Thẻ mời mở luồng — hiện ngay trong trang khách, dưới phần duyệt in. */}
      <section
        ref={offerRef}
        className="mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#7a1f2b] to-[#a33b32] p-5 text-white shadow-sm"
        aria-label="Thiệp online của hai bạn"
      >
        <p className="text-xs font-bold uppercase tracking-widest text-white/80">Ưu đãi lúc chốt in</p>
        <h2 className="mt-1 font-display text-2xl font-bold">Thiệp online của {names} đã sẵn sàng</h2>
        <p className="mt-1 text-sm leading-relaxed text-white/90">
          Nội dung đã lấy sẵn từ thiệp in — vuốt chọn mẫu, gửi link riêng cho từng khách qua Zalo.
          Không phải điền lại gì cả. Chỉ {formatVnd(ONLINE_PRICE_VND)} khi bạn chốt in.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 w-full rounded-full bg-white px-6 py-3.5 text-base font-bold text-[#7a1f2b] shadow"
        >
          Xem thiệp online của hai bạn →
        </button>
        <p className="mt-2 text-center text-xs text-white/75">
          Xem trước thoải mái, chưa cần thanh toán. Bản xem trước được giữ nguyên cho bạn.
        </p>
      </section>

      {open && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#fffaf3]" role="dialog" aria-label="Làm thiệp online">
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col">
            <header className="flex items-center justify-between px-5 pb-1 pt-4">
              <p className="font-display text-lg font-bold text-[#7a1f2b]">Chung Đôi</p>
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#7a6a58]" role="status">
                  {saveState === "saving"
                    ? "Đang lưu…"
                    : saveState === "saved"
                      ? "✓ Đã lưu tự động"
                      : saveState === "error"
                        ? "Chưa lưu được, sẽ tự thử lại"
                        : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng"
                  className="rounded-full border border-[#e7dccb] bg-white px-3 py-1.5 text-sm font-semibold text-[#5a4a48]"
                >
                  ✕
                </button>
              </div>
            </header>

            <div className="flex gap-1.5 px-5 pt-2" aria-hidden="true">
              {STEP_LABELS.map((label, i) => (
                <span key={label} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-[#a33b32]" : "bg-[#e7dccb]"}`} />
              ))}
            </div>
            <p className="px-5 pt-2 text-[13px] text-[#7a6a58]">
              Bước {step + 1}/{STEP_LABELS.length} · {STEP_LABELS[step]}
            </p>

            <main className="flex-1 px-5 pb-36 pt-3">
              {step === 0 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Thiệp của hai bạn đã sẵn sàng</h2>
                  <p className="mb-4 mt-1.5 leading-relaxed text-[#6f6050]">
                    Nội dung đã lấy từ thiệp in. Vuốt để xem mẫu, chạm mẫu bạn thích — không cần điền lại gì cả.
                  </p>
                  <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 [scrollbar-width:none]">
                    {templates.map((t) => {
                      const selected = data.templateId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            patch({ templateId: t.id });
                            trackOnce("choose_template");
                          }}
                          aria-pressed={selected}
                          className={`relative min-h-[430px] w-[86%] shrink-0 snap-center overflow-hidden rounded-3xl border-[3px] text-center shadow-lg ${
                            selected ? "border-[#a33b32]" : "border-transparent"
                          }`}
                          style={{ background: t.palette.bg, color: t.palette.text }}
                        >
                          {(data.photoUrl || t.photo) && (
                            <img
                              src={data.photoUrl || t.photo}
                              alt=""
                              loading="lazy"
                              className="h-44 w-full object-cover"
                            />
                          )}
                          <span
                            className="absolute left-3.5 top-3.5 rounded-full bg-white/85 px-2.5 py-1 text-xs font-bold"
                            style={{ color: t.palette.accent }}
                          >
                            {t.styleLabel}
                          </span>
                          {selected && (
                            <span className="absolute right-3.5 top-3.5 rounded-full bg-[#a33b32] px-2.5 py-1 text-xs font-bold text-white">
                              ✓ Đang chọn
                            </span>
                          )}
                          <span className="block px-6 pb-7 pt-6">
                            <span className="block text-xs font-bold uppercase tracking-[0.25em]" style={{ color: t.palette.accent }}>
                              Thiệp cưới
                            </span>
                            <span className="mt-3 block font-display text-4xl font-bold leading-tight">{names}</span>
                            {dateText && (
                              <span className="mt-3 block text-sm font-bold uppercase tracking-widest" style={{ color: t.palette.muted }}>
                                {dateText}
                                {data.time ? ` · ${data.time}` : ""}
                              </span>
                            )}
                            {data.venue && (
                              <span className="mt-2 block text-sm leading-relaxed" style={{ color: t.palette.muted }}>
                                {data.venue}
                                {data.address ? (
                                  <>
                                    <br />
                                    {data.address}
                                  </>
                                ) : null}
                              </span>
                            )}
                            <span className="mt-5 block text-sm font-semibold" style={{ color: t.palette.accent }}>
                              {t.name}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-center text-[13px] text-[#7a6a58]">← Vuốt ngang để đổi mẫu →</p>
                  {data.groomName && data.brideName && (
                    <a
                      href={demoUrl()}
                      className="mt-4 block rounded-2xl border-2 border-[#eadfcd] bg-white px-4 py-3.5 text-center text-base font-semibold text-[#7a1f2b]"
                    >
                      Xem thiệp đầy đủ như khách sẽ thấy →
                    </a>
                  )}
                </>
              )}

              {step === 1 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Ảnh cưới</h2>
                  <p className="mb-4 mt-1.5 leading-relaxed text-[#6f6050]">
                    Chưa chụp ảnh cưới cũng không sao. Chọn một ảnh mẫu đẹp sẵn, bổ sung ảnh thật sau.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {PRESET_PHOTOS.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => {
                          setPhotoLater(false);
                          patch({ photoUrl: p.url });
                          trackOnce("add_photos");
                        }}
                        aria-pressed={data.photoUrl === p.url}
                        className={`overflow-hidden rounded-2xl border-[3px] ${data.photoUrl === p.url ? "border-[#a33b32]" : "border-transparent"}`}
                      >
                        <img src={p.url} alt={p.label} loading="lazy" className="h-36 w-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onUpload(e.target.files?.[0])} />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="mt-4 w-full rounded-2xl border-2 border-dashed border-[#c9a86a] bg-white px-4 py-4 text-base font-bold text-[#7a1f2b]"
                  >
                    📷 Chọn ảnh thật từ điện thoại
                  </button>
                  {data.photoUrl && !PRESET_PHOTOS.some((p) => p.url === data.photoUrl) && (
                    <img src={data.photoUrl} alt="Ảnh cưới của hai bạn" className="mt-3 h-44 w-full rounded-2xl object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={() => setPhotoLater((v) => !v)}
                    aria-pressed={photoLater}
                    className={`mt-3 w-full rounded-2xl border-2 px-4 py-3.5 text-left text-base ${
                      photoLater ? "border-[#a33b32] bg-[#fff4ec]" : "border-[#eadfcd] bg-white"
                    }`}
                  >
                    <strong className="block">Bổ sung ảnh sau</strong>
                    <span className="text-sm text-[#6f6050]">Thiệp vẫn đẹp với ảnh mẫu, khi có ảnh thật bạn thay vào sau.</span>
                  </button>
                </>
              )}

              {step === 2 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Lời mời</h2>
                  <p className="mb-4 mt-1.5 leading-relaxed text-[#6f6050]">
                    Tên, ngày, giờ, địa điểm đã đúng sẵn từ thiệp in. Chỉ chọn câu chữ bạn thích.
                  </p>
                  <div className="space-y-3">
                    {MESSAGE_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => patch({ message: m })}
                        aria-pressed={data.message === m}
                        className={`w-full rounded-2xl border-2 px-4 py-3.5 text-left text-base leading-relaxed ${
                          data.message === m ? "border-[#a33b32] bg-[#fff4ec]" : "border-[#eadfcd] bg-white"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="online-message" className="mb-1.5 mt-5 block text-[13px] font-bold text-[#6f6050]">
                    Muốn sửa vài chữ? Chạm vào đây
                  </label>
                  <textarea
                    id="online-message"
                    rows={3}
                    value={data.message}
                    onChange={(e) => patch({ message: e.target.value })}
                    placeholder="Chọn một câu ở trên, hoặc tự viết lời mời của hai bạn…"
                    className="w-full rounded-2xl border-2 border-[#eadfcd] bg-white p-3.5 text-base"
                  />
                  <h3 className="mb-2 mt-6 text-lg font-bold text-[#2b2118]">Câu chuyện của hai bạn</h3>
                  <div className="space-y-3">
                    {STORY_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => patch({ story: s })}
                        aria-pressed={data.story === s}
                        className={`w-full rounded-2xl border-2 px-4 py-3.5 text-left text-base leading-relaxed ${
                          data.story === s ? "border-[#a33b32] bg-[#fff4ec]" : "border-[#eadfcd] bg-white"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Tính năng trên thiệp</h2>
                  <p className="mb-4 mt-1.5 leading-relaxed text-[#6f6050]">
                    Bật mục bạn muốn khách thấy, tắt mục không cần. Không bật cũng không sao.
                  </p>
                  <div className="space-y-3">
                    {BLOCKS.filter((b) => blockAppliesTo(b.id, data.templateId)).map((b) => {
                      const visible = isBlockVisible(data, b.id);
                      const hasContent = hasBlockContent(data, b.id);
                      return (
                        <div key={b.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#eadfcd] bg-white px-4 py-3.5">
                          <div>
                            <p className="text-base font-bold text-[#2b2118]">{b.label}</p>
                            <p className="text-sm text-[#6f6050]">
                              {hasContent ? b.hint : "Chưa có nội dung nên mục này tự ẩn."}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={visible}
                            aria-label={b.label}
                            disabled={!hasContent}
                            onClick={() => patch(toggleBlockPatch(data, b.id))}
                            className={`relative h-8 w-[54px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${
                              visible ? "bg-[#a33b32]" : "bg-[#d8cbb8]"
                            }`}
                          >
                            <span
                              className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white transition-all ${
                                visible ? "left-[25px]" : "left-[3px]"
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}

                    <div className="rounded-2xl border-2 border-[#eadfcd] bg-white px-4 py-3.5">
                      <p className="text-base font-bold text-[#2b2118]">Nhạc nền</p>
                      <p className="text-sm text-[#6f6050]">Chọn một bản nhạc cho thiệp, hoặc để không nhạc.</p>
                      <div className="mt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => patch({ musicId: "" })}
                          aria-pressed={!data.musicId}
                          className={`w-full rounded-2xl border-2 px-4 py-3 text-left text-base ${
                            !data.musicId ? "border-[#a33b32] bg-[#fff4ec]" : "border-[#eadfcd] bg-white"
                          }`}
                        >
                          <strong>Không nhạc</strong>
                          <span className="block text-sm text-[#6f6050]">Thiệp mở ra yên tĩnh.</span>
                        </button>
                        {MUSIC_TRACKS.map((t) => {
                          const selected = data.musicId === t.id;
                          const playable = isMusicPlayable(t);
                          return (
                            <div
                              key={t.id}
                              className={`flex items-center gap-2 rounded-2xl border-2 px-4 py-3 ${
                                selected ? "border-[#a33b32] bg-[#fff4ec]" : "border-[#eadfcd] bg-white"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => patch({ musicId: t.id })}
                                aria-pressed={selected}
                                className="min-w-0 flex-1 text-left text-base"
                              >
                                <strong className="block truncate">
                                  {selected ? "✓ " : ""}🎵 {t.title}
                                </strong>
                                <span className="block text-sm text-[#6f6050]">{t.mood}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePreview(t.id)}
                                disabled={!playable}
                                aria-label={playable ? `Nghe thử ${t.title}` : `Nghe thử ${t.title} sắp có`}
                                className="shrink-0 rounded-full border-2 border-[#a33b32] px-3.5 py-1.5 text-sm font-bold text-[#a33b32] disabled:border-[#d8cbb8] disabled:text-[#7a6a58]"
                              >
                                {playable ? (previewId === t.id ? "■ Tắt" : "▶ Nghe thử") : "Nghe thử sắp có"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#eadfcd] bg-white px-4 py-3.5">
                      <div>
                        <p className="text-base font-bold text-[#2b2118]">Khách xác nhận tham dự</p>
                        <p className="text-sm text-[#6f6050]">
                          Khách bấm “Sẽ đi” ngay trên thiệp, hai bạn xem tổng kết ở bước cuối.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.rsvpEnabled !== false}
                        aria-label="Khách xác nhận tham dự"
                        onClick={() => patch({ rsvpEnabled: data.rsvpEnabled === false })}
                        className={`relative h-8 w-[54px] shrink-0 rounded-full transition-colors ${
                          data.rsvpEnabled !== false ? "bg-[#a33b32]" : "bg-[#d8cbb8]"
                        }`}
                      >
                        <span
                          className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white transition-all ${
                            data.rsvpEnabled !== false ? "left-[25px]" : "left-[3px]"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="rounded-2xl border-2 border-[#eadfcd] bg-white px-4 py-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-[#2b2118]">QR mừng cưới</p>
                          <p className="text-sm text-[#6f6050]">Khách quét để mừng cưới vào tài khoản của hai bạn.</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={qrOn}
                          aria-label="QR mừng cưới"
                          onClick={() => {
                            const on = !qrOn;
                            setQrOn(on);
                            if (!on) patch({ bankCode: "", accountNumber: "", accountName: "" });
                          }}
                          className={`relative h-8 w-[54px] shrink-0 rounded-full transition-colors ${qrOn ? "bg-[#a33b32]" : "bg-[#d8cbb8]"}`}
                        >
                          <span
                            className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white transition-all ${qrOn ? "left-[25px]" : "left-[3px]"}`}
                          />
                        </button>
                      </div>
                      {qrOn && (
                        <div className="mt-3 space-y-3">
                          <div>
                            <label htmlFor="online-bank" className="mb-1.5 block text-[13px] font-bold text-[#6f6050]">
                              Ngân hàng
                            </label>
                            <select
                              id="online-bank"
                              value={data.bankCode}
                              onChange={(e) => patch({ bankCode: e.target.value })}
                              className="w-full rounded-2xl border-2 border-[#eadfcd] bg-white p-3.5 text-base"
                            >
                              <option value="">Chọn ngân hàng…</option>
                              {BANKS.map((b) => (
                                <option key={b.code} value={b.code}>
                                  {b.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="online-acc" className="mb-1.5 block text-[13px] font-bold text-[#6f6050]">
                              Số tài khoản
                            </label>
                            <input
                              id="online-acc"
                              value={data.accountNumber}
                              onChange={(e) => patch({ accountNumber: e.target.value.replace(/[^\d]/g, "") })}
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="Nhập số tài khoản"
                              className="w-full rounded-2xl border-2 border-[#eadfcd] bg-white p-3.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="online-accname" className="mb-1.5 block text-[13px] font-bold text-[#6f6050]">
                              Tên chủ tài khoản
                            </label>
                            <input
                              id="online-accname"
                              value={data.accountName}
                              onChange={(e) => patch({ accountName: e.target.value })}
                              placeholder="VD: NGUYEN VAN A"
                              className="w-full rounded-2xl border-2 border-[#eadfcd] bg-white p-3.5 text-base"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Khách mời</h2>
                  <p className="mb-4 mt-1.5 leading-relaxed text-[#6f6050]">
                    Dán cả danh sách tên khách vào đây — mỗi người một dòng. Hệ thống tự tách và tạo link
                    riêng có tên từng khách, bạn chỉ việc gửi qua Zalo.
                  </p>
                  <textarea
                    rows={6}
                    value={guestText}
                    onChange={(e) => setGuestText(e.target.value)}
                    placeholder={"VD:\nAnh Tuấn\nChị Mai\nGia đình bác Hùng\nBạn Linh"}
                    aria-label="Danh sách khách mời"
                    maxLength={20000}
                    className="w-full rounded-2xl border-2 border-[#eadfcd] bg-white p-3.5 text-base leading-relaxed"
                  />
                  {guests.length > 0 && (
                    <p className="mt-2 text-sm font-semibold text-[#7a1f2b]">Đã nhận {guests.length} khách.</p>
                  )}
                  {paid && editToken ? (
                    <button
                      type="button"
                      onClick={createGuestLinks}
                      disabled={guestBusy || guests.length === 0}
                      className="mt-3 w-full rounded-full bg-[#a33b32] px-6 py-3.5 text-base font-bold text-white disabled:opacity-50"
                    >
                      {guestBusy ? "Đang tạo link…" : `Tạo link riêng cho ${guests.length || ""} khách`}
                    </button>
                  ) : (
                    <p className="mt-3 rounded-2xl bg-[#fff4ec] px-4 py-3 text-sm leading-relaxed text-[#6f4a2f]">
                      Link riêng cho từng khách sẽ mở ngay sau khi thanh toán ở bước tiếp theo.
                      Danh sách này bạn cứ dán sẵn, không mất đâu.
                    </p>
                  )}
                  <div className="mt-4 space-y-2">
                    {guests.map((name) => (
                      <div key={name} className="flex items-center justify-between gap-3 rounded-2xl border border-[#eadfcd] bg-white px-4 py-3">
                        <p className="min-w-0 truncate text-base font-semibold text-[#2b2118]">{name}</p>
                        {guestLinks[name] ? (
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                trackOnce("first_guest_sent");
                                void copy(guestLinks[name], `link của ${name}`);
                              }}
                              className="rounded-full border-2 border-[#a33b32] px-3.5 py-1.5 text-sm font-bold text-[#a33b32]"
                            >
                              Sao chép
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                trackOnce("first_guest_sent");
                                void shareLink(guestLinks[name], `Thiệp cưới ${names}`);
                              }}
                              className="rounded-full bg-[#a33b32] px-3.5 py-1.5 text-sm font-bold text-white"
                            >
                              Gửi
                            </button>
                          </div>
                        ) : (
                          <span className="shrink-0 text-sm text-[#7a6a58]">{paid ? "Chưa tạo link" : "Sau thanh toán"}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {step === 5 && (
                <>
                  <h2 className="text-2xl font-bold leading-tight text-[#2b2118]">Nhận thiệp online</h2>
                  <div className="mt-4 rounded-3xl bg-[#7d1f24] p-5 text-center text-white">
                    <p className="text-sm font-semibold text-white/85">Ưu đãi lúc chốt in</p>
                    <p className="mt-1 text-4xl font-black">{formatVnd(ONLINE_PRICE_VND)}</p>
                    <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/90">
                      Giá này dành cho khách in thiệp vì nội dung đã sẵn trong hệ thống.
                      Ưu đãi giữ tới khi thiệp bắt đầu in — bản xem trước của bạn vẫn được giữ nguyên sau đó.
                    </p>
                  </div>

                  {paid ? (
                    <div className="mt-4 rounded-3xl border-2 border-green-200 bg-green-50 p-5 text-center">
                      <p className="text-lg font-bold text-green-900">✓ Thiệp online đã mở!</p>
                      <p className="mt-1 text-sm leading-relaxed text-green-800">
                        Link thiệp dùng tới 30 ngày sau ngày cưới. Giờ tạo link riêng cho từng khách ở bước trước rồi gửi qua Zalo nhé.
                      </p>
                      {premiumLink && (
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => copy(premiumLink, "link thiệp")}
                            className="flex-1 rounded-full border-2 border-[#a33b32] bg-white px-4 py-3 text-base font-bold text-[#a33b32]"
                          >
                            Sao chép link
                          </button>
                          <button
                            type="button"
                            onClick={() => shareLink(premiumLink, `Thiệp cưới ${names}`)}
                            className="flex-1 rounded-full bg-[#a33b32] px-4 py-3 text-base font-bold text-white"
                          >
                            Gửi thiệp
                          </button>
                        </div>
                      )}
                    </div>
                  ) : !printConfirmed ? (
                    <p className="mt-4 rounded-2xl bg-[#fff4ec] px-4 py-3.5 text-base leading-relaxed text-[#6f4a2f]">
                      Bạn chốt thiệp in trước nhé — chốt xong, mã thanh toán sẽ hiện ngay tại đây và
                      thiệp online mở tự động. Mọi lựa chọn bạn vừa làm đã được lưu.
                    </p>
                  ) : !editToken ? (
                    <p className="mt-4 rounded-2xl bg-[#fff4ec] px-4 py-3.5 text-base leading-relaxed text-[#6f4a2f]">
                      Nhắn cho Thiết kế để nhận mã thanh toán thiệp online nhé. Mọi lựa chọn bạn vừa làm đã được lưu trên máy này.
                    </p>
                  ) : payLoading && !pay ? (
                    <p className="mt-4 text-center text-base text-[#6f6050]">Đang lấy mã thanh toán…</p>
                  ) : pay?.configured && pay.qrUrl ? (
                    <div className="mt-4 rounded-3xl border-2 border-[#eadfcd] bg-white p-5 text-center">
                      <p className="text-base font-bold text-[#2b2118]">Quét mã để thanh toán {pay.amountText}</p>
                      <img
                        src={pay.qrUrl}
                        alt={`Mã thanh toán thiệp online ${pay.amountText}`}
                        loading="lazy"
                        className="mx-auto mt-3 h-56 w-56 rounded-2xl border object-contain"
                      />
                      <p className="mt-3 text-sm text-[#6f6050]">
                        {pay.accountName} · {pay.bankCode} · {pay.accountNumber}
                      </p>
                      <p className="mt-1 text-sm text-[#6f6050]">
                        Nội dung chuyển khoản: <strong className="text-[#2b2118]">{pay.memo}</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => copy(pay.memo, "nội dung chuyển khoản")}
                        className="mt-3 rounded-full border-2 border-[#a33b32] px-5 py-2.5 text-sm font-bold text-[#a33b32]"
                      >
                        Sao chép nội dung chuyển khoản
                      </button>
                      <button
                        type="button"
                        onClick={checkPaid}
                        disabled={payLoading}
                        className="mt-4 w-full rounded-full bg-[#a33b32] px-6 py-3.5 text-base font-bold text-white disabled:opacity-50"
                      >
                        {payLoading ? "Đang kiểm tra…" : "Tôi đã chuyển — kiểm tra"}
                      </button>
                      <p className="mt-2 text-[13px] leading-relaxed text-[#7a6a58]">
                        Chuyển đúng số tiền và nội dung, thiệp tự mở — không cần chờ ai duyệt.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl bg-[#fff4ec] px-4 py-3.5 text-base leading-relaxed text-[#6f4a2f]">
                      <p>Thanh toán tự động đang được chuẩn bị. Nhắn cho Thiết kế để nhận mã thanh toán nhé — mọi lựa chọn của bạn đã được lưu.</p>
                      {pay?.memo && (
                        <p className="mt-2">
                          Mã thiệp của bạn: <strong>{pay.memo}</strong>
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {step === 5 && rsvp && (
                <section className="mt-5 rounded-3xl border-2 border-[#eadfcd] bg-white p-5" aria-label="Khách xác nhận tham dự">
                  <h3 className="text-lg font-bold text-[#2b2118]">Khách đã xác nhận</h3>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-2xl bg-[#fff4ec] px-3 py-3">
                      <p className="text-2xl font-black text-[#a33b32]">{rsvp.yes}</p>
                      <p className="text-sm text-[#6f6050]">Sẽ đi</p>
                    </div>
                    <div className="rounded-2xl bg-[#fff4ec] px-3 py-3">
                      <p className="text-2xl font-black text-[#a33b32]">{rsvp.totalGuests}</p>
                      <p className="text-sm text-[#6f6050]">Tổng số khách</p>
                    </div>
                    <div className="rounded-2xl bg-[#fff4ec] px-3 py-3">
                      <p className="text-2xl font-black text-[#a33b32]">{rsvp.maybe}</p>
                      <p className="text-sm text-[#6f6050]">Chưa chắc</p>
                    </div>
                    <div className="rounded-2xl bg-[#fff4ec] px-3 py-3">
                      <p className="text-2xl font-black text-[#a33b32]">{rsvp.no}</p>
                      <p className="text-sm text-[#6f6050]">Không đi được</p>
                    </div>
                  </div>
                  {rsvp.rows.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {rsvp.rows.map((r, i) => (
                        <li key={`${r.name}-${i}`} className="flex items-center justify-between gap-3 text-base">
                          <span className="min-w-0 truncate font-semibold text-[#2b2118]">{r.name}</span>
                          <span className="shrink-0 text-sm text-[#6f6050]">
                            {r.label}
                            {r.label === "Sẽ đi" && r.count > 1 ? ` · ${r.count} người` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {notice && (
                <p className="mt-4 rounded-2xl bg-green-50 px-4 py-3 text-sm leading-relaxed text-green-800" role="status">
                  {notice}
                </p>
              )}
              {copied && (
                <p className="mt-3 text-center text-sm font-semibold text-green-800" role="status">
                  {copied}
                </p>
              )}
            </main>

            <footer className="fixed inset-x-0 bottom-0 z-10 bg-[#fffaf3]/95 px-5 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
              <div className="mx-auto w-full max-w-md">
                <button
                  type="button"
                  onClick={onCta}
                  className="w-full rounded-2xl bg-[#a33b32] px-6 py-4 text-[17px] font-bold text-white shadow-lg"
                >
                  {ctaLabel}
                </button>
                {step > 0 && (
                  <button type="button" onClick={back} className="w-full py-2 text-sm font-semibold text-[#7a6a58]">
                    ← Quay lại bước trước
                  </button>
                )}
              </div>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
