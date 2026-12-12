// Trải nghiệm khách DUY NHẤT cho thiệp online — INTRO (cover → bộ sưu
// tập → thiệp) + vụ nổ + hiệu ứng cuộn + thiệp (InvitationPreview motion).
//
// Intro thay phong bì (2026-11-09, kịch bản chị chủ đã duyệt): 1) cover —
// dấu ấn mẫu, 1 lần duy nhất, không ảnh khách; 2) bộ sưu tập ảnh khách +
// chữ chạy, lặp đến khi khách muốn qua; 3) bấm "Xem thiệp" thì vụ nổ nhẹ
// rồi vào nội dung thiệp như trước. Mọi chỗ xem trước cỡ đầy đủ (trang
// khách, trang demo mở từ wizard, trang demo mở từ thư viện mẫu) đều dùng
// chung component này — 1 đường render duy nhất. Ảnh nhỏ trong lưới mẫu
// (DecoThumbnail) vẫn là hình tĩnh thu nhỏ, không dùng component này (ô
// quá nhỏ, không bấm mở phong bì được).
//
// Component này CHỈ render (nhận data đã tải sẵn) — không tải dữ liệu, không
// kiểm tra trạng thái máy chủ: các chốt chặn đó ở lại trang /thiep/[id].
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { InvitationData, StdEditField } from "@/lib/types";
import { getTemplate, getTemplateEffects, PRESET_PHOTOS, type TemplateEffects } from "@/lib/templates";
import { type TextEffectId } from "@/lib/intro";
import { BurstParticles, ScrollProgress, SmoothScroll } from "@/components/effects";
import { IntroCover } from "@/components/IntroCover";
import { resolveSlideStyleComponent } from "@/components/slide-style-render";
import type { SlideStyleId } from "@/lib/slide-styles";
import { vietQrUrl } from "@/lib/store";
import { isBlockVisible } from "@/lib/blocks";
import InvitationPreview, { type SensitiveField } from "@/components/InvitationPreview";
import type { TemplatePalette } from "@/lib/templates";
import { getMusicTrack, isMusicPlayable } from "@/lib/music";

// Trường P1 (nhạc nền + RSVP) đang được thêm vào InvitationData ở đợt
// song song — khai báo mở rộng tại chỗ để file này biên dịch được cả khi
// trường chưa có trong types.ts. Khi types.ts đã có, hai khai báo trùng
// khớp nhau nên không xung đột.
type GuestExtras = { musicId?: string; rsvpEnabled?: boolean };

// ---------------------------------------------------------------------------
// RSVP — khách mời xác nhận tham dự ngay trên trang thiệp.
// Chỉ hiện khi trang khách có link khách chính thức (guestToken) và cô dâu
// chú rể không tắt RSVP (rsvpEnabled !== false). Khách chỉ CHỌN giữa các
// phương án đúng sẵn: 3 nút lớn, bộ đếm số người bấm +/−, ghi chú ngắn tùy
// chọn — không phải nghĩ cách điền.
// ---------------------------------------------------------------------------

type Attending = "yes" | "maybe" | "no";

interface RsvpAnswer {
  guestName: string;
  attending: Attending;
  partySize: number;
  note: string;
}

const ATTENDING_OPTIONS: { value: Attending; label: string }[] = [
  { value: "yes", label: "Tham dự" },
  { value: "maybe", label: "Chưa chắc" },
  { value: "no", label: "Không tham dự" },
];

function rsvpStorageKey(invitationId: string, guestName?: string): string {
  // Theo thiệp + tên khách trên link — mở lại cùng link thì thấy lại câu
  // trả lời của mình. Không đưa token vào khóa lưu trữ.
  return `chungdoi-rsvp:${invitationId}:${(guestName ?? "").trim().toLowerCase() || "khach"}`;
}

function RsvpCard({
  invitationId,
  guestToken,
  guestName,
  palette,
}: {
  invitationId: string;
  guestToken: string;
  guestName?: string;
  palette: TemplatePalette;
}) {
  const [name, setName] = useState(guestName ?? "");
  const [attending, setAttending] = useState<Attending | null>(null);
  const [partySize, setPartySize] = useState(1);
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<"form" | "sending" | "done">("form");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<RsvpAnswer | null>(null);

  // Mở lại link: nếu máy này đã trả lời thì hiện lại đúng lựa chọn đó,
  // kèm nút đổi ý — khách không phải điền lại từ đầu.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(rsvpStorageKey(invitationId, guestName));
      if (!raw) return;
      const prev = JSON.parse(raw) as Partial<RsvpAnswer>;
      if (prev.attending !== "yes" && prev.attending !== "maybe" && prev.attending !== "no") return;
      const answer: RsvpAnswer = {
        guestName: typeof prev.guestName === "string" && prev.guestName ? prev.guestName : guestName ?? "",
        attending: prev.attending,
        partySize: Math.min(10, Math.max(1, Math.floor(Number(prev.partySize) || 1))),
        note: typeof prev.note === "string" ? prev.note : "",
      };
      setSaved(answer);
      setName(answer.guestName);
      setAttending(answer.attending);
      setPartySize(answer.partySize);
      setNote(answer.note);
      setPhase("done");
    } catch {
      // Dữ liệu lưu cũ hỏng / trình duyệt chặn lưu trữ: cứ hiện form trống.
    }
  }, [invitationId, guestName]);

  const submit = async () => {
    if (!attending || phase === "sending") return;
    const answer: RsvpAnswer = {
      guestName: name.trim() || (guestName ?? "").trim(),
      attending,
      partySize: attending === "no" ? 1 : partySize,
      note: note.trim(),
    };
    setPhase("sending");
    setError(null);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/rsvp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gt: guestToken, ...answer }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || json?.ok === false) throw new Error("rsvp_failed");
      setSaved(answer);
      setPhase("done");
      try {
        window.localStorage.setItem(rsvpStorageKey(invitationId, guestName), JSON.stringify(answer));
      } catch {
        // Không lưu được trên máy này cũng không sao — máy chủ đã nhận.
      }
    } catch {
      setPhase("form");
      setError("Chưa gửi được xác nhận. Bạn kiểm tra mạng rồi bấm gửi lại nhé.");
    }
  };

  const cardStyle: React.CSSProperties = {
    background: palette.card,
    borderColor: `${palette.gold}66`,
    color: palette.text,
  };

  if (phase === "done" && saved) {
    const thanks =
      saved.attending === "yes"
        ? "Cảm ơn bạn! Cô dâu chú rể rất mong được đón bạn trong ngày vui."
        : saved.attending === "maybe"
          ? "Cảm ơn bạn đã phản hồi! Khi chắc chắn hơn, bạn quay lại đây đổi câu trả lời cũng được nhé."
          : "Cảm ơn bạn đã phản hồi. Cô dâu chú rể sẽ rất nhớ bạn trong ngày vui.";
    return (
      <section className="mt-10 rounded-3xl border p-6 text-center shadow-sm sm:p-8" style={cardStyle} aria-labelledby="rsvp-title">
        <p aria-hidden="true" className="text-2xl" style={{ color: palette.gold }}>♥</p>
        <h2 id="rsvp-title" className="mt-2 font-display text-2xl font-bold" style={{ color: palette.accent }}>
          Đã nhận xác nhận của bạn
        </h2>
        <p className="mx-auto mt-2 max-w-md text-base leading-relaxed">{thanks}</p>
        <p className="mt-3 text-sm" style={{ color: palette.muted }}>
          {saved.guestName ? `${saved.guestName} • ` : ""}
          {ATTENDING_OPTIONS.find((o) => o.value === saved.attending)?.label}
          {saved.attending !== "no" ? ` • ${saved.partySize} người` : ""}
        </p>
        <button
          type="button"
          onClick={() => setPhase("form")}
          className="mt-5 min-h-[48px] rounded-full border-2 px-6 py-3 text-base font-semibold"
          style={{ borderColor: palette.accent, color: palette.accent }}
        >
          Thay đổi câu trả lời
        </button>
      </section>
    );
  }

  return (
    <section className="mt-10 rounded-3xl border p-6 shadow-sm sm:p-8" style={cardStyle} aria-labelledby="rsvp-title">
      <div className="text-center">
        <p aria-hidden="true" className="text-2xl" style={{ color: palette.gold }}>♥</p>
        <h2 id="rsvp-title" className="mt-2 font-display text-2xl font-bold" style={{ color: palette.accent }}>
          Xác nhận tham dự
        </h2>
        <p className="mx-auto mt-2 max-w-md text-base leading-relaxed" style={{ color: palette.muted }}>
          Bạn dành chút thời gian cho cô dâu chú rể biết nhé — chỉ cần chạm chọn bên dưới.
        </p>
      </div>

      <label className="mt-6 block">
        <span className="text-sm font-semibold" style={{ color: palette.muted }}>Tên của bạn</span>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="name"
          placeholder="Tên khách mời"
          className="mt-1 min-h-[52px] w-full rounded-2xl border bg-white px-4 py-3 text-base outline-none"
          style={{ borderColor: `${palette.gold}88`, color: palette.text }}
        />
      </label>

      <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-label="Bạn có tham dự không?">
        {ATTENDING_OPTIONS.map((opt) => {
          const active = attending === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setAttending(opt.value)}
              className="min-h-[56px] rounded-2xl border-2 px-2 py-3 text-base font-semibold transition-colors"
              style={
                active
                  ? { background: palette.accent, borderColor: palette.accent, color: "#fff" }
                  : { background: "transparent", borderColor: `${palette.gold}88`, color: palette.text }
              }
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {attending !== "no" && (
        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-base font-semibold">Số người tham dự</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Giảm số người"
              disabled={partySize <= 1}
              onClick={() => setPartySize((n) => Math.max(1, n - 1))}
              className="flex h-12 w-12 items-center justify-center rounded-full border-2 text-2xl font-semibold disabled:opacity-30"
              style={{ borderColor: `${palette.gold}88`, color: palette.accent }}
            >
              −
            </button>
            <span className="w-10 text-center text-xl font-bold" aria-live="polite" aria-label={`${partySize} người`}>
              {partySize}
            </span>
            <button
              type="button"
              aria-label="Tăng số người"
              disabled={partySize >= 10}
              onClick={() => setPartySize((n) => Math.min(10, n + 1))}
              className="flex h-12 w-12 items-center justify-center rounded-full border-2 text-2xl font-semibold disabled:opacity-30"
              style={{ borderColor: `${palette.gold}88`, color: palette.accent }}
            >
              +
            </button>
          </div>
        </div>
      )}
      {attending !== "no" && (
        <p className="-mt-1 text-sm" style={{ color: palette.muted }}>Tính cả bạn, tối đa 10 người.</p>
      )}

      <label className="mt-5 block">
        <span className="text-sm font-semibold" style={{ color: palette.muted }}>
          Lời nhắn cho cô dâu chú rể <span className="font-normal">(không bắt buộc)</span>
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          rows={2}
          placeholder="Ví dụ: mình ăn chay, hoặc chúc mừng hai bạn…"
          className="mt-1 w-full resize-none rounded-2xl border bg-white px-4 py-3 text-base outline-none"
          style={{ borderColor: `${palette.gold}88`, color: palette.text }}
        />
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl px-4 py-3 text-center text-base" style={{ background: `${palette.gold}22`, color: palette.text }}>
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!attending || !name.trim() || phase === "sending"}
        className="mt-6 min-h-[56px] w-full rounded-full px-6 py-4 text-base font-bold text-white shadow-sm transition-opacity disabled:opacity-40"
        style={{ background: palette.accent }}
      >
        {phase === "sending"
          ? "Đang gửi…"
          : !attending
            ? "Chọn một mục ở trên để gửi"
            : !name.trim()
              ? "Nhập tên của bạn để gửi"
              : "Gửi xác nhận"}
      </button>
    </section>
  );
}

export default function GuestInvitationView({
  data,
  guestName,
  effectsOverride,
  blurred,
  revealedField,
  onSensitiveClick,
  editable,
  onFieldTap,
  onCustomTextTap,
  customTexts,
  editedFields,
  editedCustomTexts,
  fromWizard,
  textEffectOverride,
  slideStyleOverride,
  photosOverride,
  invitationId,
  guestToken,
}: {
  data: InvitationData;
  guestName?: string;
  /** Id thiệp trên máy chủ — cần cho RSVP. Không truyền (demo/wizard) =
   *  không hiện thẻ xác nhận tham dự. */
  invitationId?: string;
  /** Token link khách chính thức (?gt=) — có token mới hiện RSVP và mới
   *  gửi được xác nhận. Không hiện token ra mặt khách. */
  guestToken?: string;
  /** Trang khách chính thức (đã trả tiền / máy chủ) hay link tự tạo.
   *  Giữ trong giao diện props cho nơi gọi; phần hiển thị không còn phân
   *  biệt (dòng ghi nguồn Chung Đôi hiện như nhau). */
  serverMode?: boolean;
  /** Ghi đè bộ hiệu ứng của mẫu (vd ?fx= để thử biến thể khác — chỉ để
   *  thử, không đổi dữ liệu thiệp). Không truyền = preset của mẫu. */
  effectsOverride?: TemplateEffects;
  /** Ghi đè hiệu ứng chữ trong slideshow (vd ?tx=sand|scatter — chỉ để
   *  thử, không đổi dữ liệu thiệp). Không truyền = scatter ("scatter"). */
  textEffectOverride?: TextEffectId;
  /** Ghi đè kiểu slide ảnh trong intro (vd ?slide=romantic-brochure —
   *  chỉ để thử, không đổi dữ liệu thiệp). Không truyền = slideshow
   *  Polaroid scrapbook mặc định. */
  slideStyleOverride?: SlideStyleId;
  /** Demo nhiều ảnh (?photos=N trên trang demo — chỉ để thử, không đổi
   *  dữ liệu thiệp). Không truyền = chỉ ảnh thật của thiệp (data.photoUrl). */
  photosOverride?: string[];
  /** Demo: mờ tên/ngày/giờ/địa điểm (cả phong bì lẫn thiệp). Trang demo
   *  chỉ để xem — không truyền onSensitiveClick nên bấm vào ô mờ không
   *  làm gì; việc sửa diễn ra ở wizard. */
  blurred?: boolean;
  revealedField?: SensitiveField | null;
  onSensitiveClick?: (field: SensitiveField) => void;
  /** Chế độ sửa cho khách (mẫu chuẩn #1): bấm vào nội dung thì mở box sửa
   *  tại chỗ đó. Không truyền = thiệp chỉ đọc như cũ, không đổi gì. */
  editable?: boolean;
  onFieldTap?: (field: StdEditField, rect: { top: number; left: number; bottom: number; width: number }) => void;
  onCustomTextTap?: (key: string, rect: { top: number; left: number; bottom: number; width: number }) => void;
  customTexts?: Record<string, string>;
  editedFields?: Set<string>;
  editedCustomTexts?: Set<string>;
  /** Mở từ wizard demo: hiện nút "Quay lại sửa thiệp" (history.back). */
  fromWizard?: boolean;
}) {
  // Luồng intro thay phong bì: cover (1 lần) → bộ sưu tập → thiệp.
  const [introDone, setIntroDone] = useState(false);
  const [coverDone, setCoverDone] = useState(false);
  const reduce = useReducedMotion();
  // Vụ nổ khi bấm "Xem thiệp" (giữ từ phong bì cũ, spec §4h): hạt vàng bay
  // ra + vụ nổ rồi mới hiện thiệp — khoảnh khắc "wow" đầu tiên. Giảm
  // chuyển động thì vào ngay, không nổ.
  const [bursting, setBursting] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  // Đếm chương (C11): mục nào đang ở giữa khung (data-chapter trong
  // InvitationPreview) thì số chương đổi theo. Mẫu không-deco không có
  // data-chapter nên số ẩn.
  const [chapter, setChapter] = useState(0);
  const [chapterTotal, setChapterTotal] = useState(0);
  useEffect(() => {
    if (!introDone) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-chapter]"));
    if (els.length === 0) return;
    setChapterTotal(Math.max(...els.map((el) => Number(el.dataset.chapter || 0))));
    // Khi 2 mục cùng lọt vào dải giữa (vd ở đầu trang, hero ngắn trên điện
    // thoại nên hero + thông tin cùng chạm dải), chương HIỆN TẠI là mục
    // trên cùng (đầu tiên theo thứ tự tài liệu) — không lấy mục cuối cùng
    // trong danh sách entries (trước đây ở scrollY 0 hiện 02/06 thay vì
    // 01/06 vì thông tin lấn hero).
    const order = new Map(els.map((el, i) => [el, i] as const));
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        visible.sort((a, b) => (order.get(a.target as HTMLElement) ?? 0) - (order.get(b.target as HTMLElement) ?? 0));
        setChapter(Number((visible[0].target as HTMLElement).dataset.chapter || 0));
      },
      { rootMargin: "-40% 0px -40% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [introDone, data?.templateId]);
  const fx = effectsOverride ?? getTemplateEffects(data.templateId);
  const palette = getTemplate(data.templateId).palette;
  const extras = data as InvitationData & GuestExtras;

  // Nhạc nền: chỉ phát sau tương tác đầu tiên của khách (chạm mở bìa /
  // bấm "Xem thiệp") — không tự phát trước đó. Danh sách nhạc ở
  // src/lib/music.ts; bài chưa có URL thật thì không hiện nút nhạc, trang
  // thiệp không bao giờ vỡ vì nhạc. Chế độ sửa (editable) không phát để
  // không chen vào lúc cô dâu chú rể đang sửa nội dung.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicStartedRef = useRef(false);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  // Đã chạm mở thiệp (đã thử phát nhạc) thì hiện nút tắt/bật — kể cả khi
  // trình duyệt chặn lần phát đầu, khách vẫn bấm nút để bật tay được.
  const [musicAttempted, setMusicAttempted] = useState(false);
  const musicId = editable ? undefined : extras.musicId;
  useEffect(() => {
    musicStartedRef.current = false;
    setMusicPlaying(false);
    setMusicAttempted(false);
    setMusicUrl(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (!musicId) return;
    // Bài chưa có URL thật (chưa có file nhạc có giấy phép) thì không
    // hiện nút nhạc — thiệp im lặng như thiệp giấy, không lỗi gì.
    const track = getMusicTrack(musicId);
    if (isMusicPlayable(track)) setMusicUrl(track!.url);
  }, [musicId]);
  useEffect(
    () => () => {
      audioRef.current?.pause();
      audioRef.current = null;
    },
    []
  );
  const startMusic = useCallback(() => {
    if (!musicUrl || musicStartedRef.current) return;
    musicStartedRef.current = true;
    setMusicAttempted(true);
    try {
      const audio = new Audio(musicUrl);
      audio.loop = true;
      audio.volume = 0.5;
      audioRef.current = audio;
      audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {
          // Trình duyệt chặn phát: im lặng, khách bấm nút nhạc để bật.
          musicStartedRef.current = false;
          setMusicPlaying(false);
        });
    } catch {
      musicStartedRef.current = false;
    }
  }, [musicUrl]);
  const toggleMusic = () => {
    const audio = audioRef.current;
    if (audio && musicPlaying) {
      audio.pause();
      setMusicPlaying(false);
      return;
    }
    if (audio) {
      audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => setMusicPlaying(false));
      return;
    }
    startMusic();
  };
  // Nút nhạc nổi nhỏ, theo màu mẫu — chỉ hiện khi thiệp có nhạc và khách
  // đã chạm mở thiệp (trước đó không có gì để tắt).
  const musicBtn = musicUrl && musicAttempted ? (
    <button
      type="button"
      onClick={toggleMusic}
      aria-label={musicPlaying ? "Tắt nhạc nền" : "Bật nhạc nền"}
      aria-pressed={musicPlaying}
      className="fixed bottom-5 right-5 z-[60] flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg"
      style={{ background: palette.accent }}
    >
      {musicPlaying ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 18V6l10-2v11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
          <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 18V6l10-2v11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
          <circle cx="6.5" cy="18" r="2.5" fill="currentColor" opacity="0.55" />
          <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" opacity="0.55" />
          <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </button>
  ) : null;

  const handleEnter = () => {
    startMusic();
    if (reduce) {
      setIntroDone(true);
      return;
    }
    setBurstKey((k) => k + 1);
    // Vụ nổ bắn ngay khi bấm (~0ms) rồi mới hiện thiệp ở 650ms.
    window.setTimeout(() => setBursting(true), 50);
    window.setTimeout(() => setIntroDone(true), 650);
    // Vụ nổ sống tới ~1.9s (hạt bay 1.4s + tàn) — dài hơn lúc chuyển
    // (650ms) để hạt bay hết đà trên nền thiệp mới, không bị cắt giữa chừng.
    window.setTimeout(() => setBursting(false), 2000);
  };
  // Lớp phủ vụ nổ — PORTAL ra document.body, render MỘT LẦN ở vị trí ổn
  // định (con đầu của fragment trả về, cả 2 nhánh intro/thiệp đều có
  // cùng vị trí) để sống qua lúc intro đổi sang thiệp. Bài học QA19:
  // để overlay trong từng nhánh như trước thì khi introDone đổi, React tháo
  // nhánh cũ + gắn nhánh mới → BurstParticles bị gắn lại từ đầu ở 650ms
  // rồi bị cắt ở 1100ms (chỉ bay được ~450ms) nên mắt không thấy hạt nào.
  // Portal cũng tránh bị overflow-hidden của intro/cột thiệp cắt và luôn
  // nằm trên cùng (z-70). Chỉ render khi bursting (sau cú chạm, client).
  // count 0 (biến thể Tối Giản) = không nổ, không chớp — vào thiệp ngay
  // theo biên đạo thường. Màu hạt theo preset (Lễ Hội = nhiều màu).
  const burstOverlay = bursting && (fx.burst?.count ?? 40) > 0 && typeof document !== "undefined" ? createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center">
      {/* Chớp vàng tỏa tròn — "pop" nhìn rõ ngay cả trước khi hạt bay xa. */}
      <motion.div
        className="absolute h-96 w-96 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(246,211,101,0.55) 0%, rgba(201,168,106,0.25) 45%, transparent 70%)" }}
        initial={{ scale: 0.4, opacity: 0.9 }}
        animate={{ scale: 2.0, opacity: 0 }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
      <div className="relative">
        <BurstParticles
          key={burstKey}
          count={fx.burst?.count ?? 40}
          size={[8, 16]}
          colors={fx.burst?.colors ?? ["#c9a86a", "#e8c87e", "#f6d365", "#fff0e7", "#710001"]}
          duration={fx.burst?.duration ?? 1.1}
          spread={fx.burst?.spread ?? 220}
        />
      </div>
    </div>,
    document.body
  ) : null;

  const qr = useMemo(
    () => vietQrUrl(data.bankCode, data.accountNumber, data.accountName),
    [data]
  );

  // Cột thiệp trang khách: bản gốc rộng ~872px, bắt đầu sát mép trên
  // viewport (full-bleed, QA vòng 8). Khung cũ max-w-3xl (768px) + px-4
  // py-10 cho cột chỉ ~737px và thừa 40px kem phía trên — chỉ mẫu deco
  // dùng cột rộng không padding trên; mẫu khác giữ nguyên.
  const isDeco = !!getTemplate(data.templateId).decorationImages;
  // Mẫu kính (Vườn Kính Xanh): bố cục có cấu trúc như mẫu deco (cột rộng,
  // album coverflow trong InvitationPreview) — xem specs/vuon-kinh.md.
  const isGlass = !!getTemplate(data.templateId).glassBody;
  // Demo mở từ wizard: nút quay lại (history.back) nổi góc trái, hiện ở cả
  // 2 nhánh intro/thiệp. Khách mời thật không có nút này.
  const backBtn = fromWizard ? (
    <button
      type="button"
      onClick={() => window.history.back()}
      className="fixed left-3 top-3 z-[60] rounded-full border bg-white/95 px-4 py-2 text-sm font-semibold text-[#7a1f2b] shadow-md"
    >
      ← Quay lại sửa thiệp
    </button>
  ) : null;

  // Kiểu slideshow render từ bản đồ chung (slide-style-render): thêm
  // kiểu mới không cần sửa ở đây nữa — thư viện tự đồng bộ theo.
  const Slideshow = resolveSlideStyleComponent(slideStyleOverride);

  // INTRO thay phong bì: cover (1 lần) → bộ sưu tập ảnh khách + chữ chạy
  // → bấm "Xem thiệp" thì vụ nổ + vào thiệp. Cover không chứa tên/ngày/
  // ảnh mẫu; bộ sưu tập chỉ dùng ảnh + chữ thật từ data (không có ảnh thì
  // chỉ còn chữ trên nền theo biến thể).
  if (!introDone) {
    return (
      <>
        {backBtn}
        {burstOverlay}
        {musicBtn}
        {/* Chạm đầu tiên = mở phong bì: nhạc bắt đầu từ cú chạm này
            (tương tác thật nên trình duyệt cho phát). Bìa tự chuyển theo
            giờ mà khách chưa chạm thì nhạc vẫn chờ, không tự phát. */}
        <div onPointerDownCapture={startMusic} onKeyDownCapture={startMusic}>
          {!coverDone ? (
            <IntroCover data={data} fx={fx} onDone={() => setCoverDone(true)} />
          ) : (
            <Slideshow data={data} fx={fx} blurred={blurred} guestName={guestName} onEnter={handleEnter} textEffect={textEffectOverride} photos={photosOverride} />
          )}
        </div>
        {/* Hạt phim (C9): vân nhiễu phủ mờ lên toàn trang intro, như giấy
            ảnh cũ — vân tĩnh nên hiện cả khi giảm chuyển động. */}
        {fx.cinema?.grain !== false && (
          <div aria-hidden="true" className="film-grain pointer-events-none fixed inset-0 z-[45]" />
        )}
      </>
    );
  }

  return (
    <>
      {backBtn}
      {burstOverlay}
    <SmoothScroll lerp={0.09}>
      <ScrollProgress color="linear-gradient(90deg,#c9a86a,#710001)" disabled={fx.progressBar === false} chapter={fx.cinema?.chapters === false || chapterTotal === 0 ? null : { current: chapter, total: chapterTotal }} />
      <div className={isDeco || isGlass ? "mx-auto w-full max-w-[872px] px-4 py-0 sm:px-0" : "mx-auto max-w-3xl px-4 py-10"}>
        <InvitationPreview
          data={data}
          guestName={guestName}
          motion
          effectsOverride={effectsOverride}
          blurred={blurred}
          revealedField={revealedField}
          onSensitiveClick={onSensitiveClick}
          editable={editable}
          onFieldTap={onFieldTap}
          onCustomTextTap={onCustomTextTap}
          customTexts={customTexts}
          editedFields={editedFields}
          editedCustomTexts={editedCustomTexts}
        />

      {/* Album — mẫu deco/kính đã có album coverflow ngay sau khối THÔNG TIN trong
          InvitationPreview nên ẩn section riêng này để không trùng (vòng 11).
          Khối thêm/bớt: ẩn khi khách tắt album (hoặc chưa có ảnh). */}
      {!isDeco && !isGlass && isBlockVisible(data, "album") && (
      <section className="mt-10" aria-labelledby="album-title">
        <h2 id="album-title" className="text-center font-display text-2xl font-bold text-[#7a1f2b]">Album ảnh cưới</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PRESET_PHOTOS.map((p) => (
            <img key={p.url} src={p.url} alt={p.label} loading="lazy" className="aspect-square w-full rounded-2xl object-cover shadow-sm" />
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-[#7a6a68]">Ảnh minh họa từ Unsplash (ảnh cưới công khai).</p>
      </section>
      )}

      {/* Mừng cưới */}
      {qr && (
        <section className="mt-10 rounded-2xl border bg-white p-6 text-center shadow-sm" aria-labelledby="gift-title">
          <h2 id="gift-title" className="font-display text-2xl font-bold text-[#7a1f2b]">Mừng cưới</h2>
          <p className="mt-2 text-sm text-[#5a4a48]">
            Quét mã VietQR để chuyển khoản mừng cưới tới {data.accountName} — {data.bankCode} {data.accountNumber}.
          </p>
          <img src={qr} alt={`Mã QR VietQR mừng cưới tới tài khoản ${data.accountNumber} ngân hàng ${data.bankCode}`} loading="lazy" className="mx-auto mt-4 h-56 w-56 rounded-2xl border object-contain" />
          <p className="mt-2 text-sm"><strong>{data.accountName}</strong> • {data.bankCode} • {data.accountNumber}</p>
        </section>
      )}

      {/* Xác nhận tham dự — gần cuối thiệp, chỉ trên link khách chính
          thức và khi cô dâu chú rể không tắt RSVP. */}
      {invitationId && guestToken && !editable && !blurred && extras.rsvpEnabled !== false && (
        <RsvpCard invitationId={invitationId} guestToken={guestToken} guestName={guestName} palette={palette} />
      )}

      {/* Dòng ghi nguồn + vòng lặp giới thiệu: nhỏ, theo màu mẫu, nằm
          cuối thiệp như chữ ký nhà in trên thiệp giấy — không phải banner
          quảng cáo, không nhấp nháy, không chen vào thiệp của đôi uyên ương. */}
      <footer className="mt-12 pb-16 text-center">
        <p aria-hidden="true" className="text-sm tracking-[0.5em]" style={{ color: palette.gold }}>❦</p>
        <p className="mt-3 text-sm" style={{ color: palette.muted }}>
          Thiệp online bởi <span className="font-semibold" style={{ color: palette.accent }}>Chung Đôi</span>
        </p>
        <Link
          href="/"
          className="mt-2 inline-block min-h-[44px] rounded-full border px-5 py-2.5 text-sm font-semibold"
          style={{ borderColor: `${palette.gold}88`, color: palette.accent }}
        >
          Tạo thiệp của bạn
        </Link>
      </footer>
      </div>
    </SmoothScroll>
    {musicBtn}
    {fx.cinema?.grain !== false && (
      <div aria-hidden="true" className="film-grain pointer-events-none fixed inset-0 z-[45]" />
    )}
    </>
  );
}
