/**
 * Kiểm tra nhanh trước khi khách chốt in — "chọn để sửa", không phải
 * tường lỗi. Mỗi mục chưa ổn kèm sẵn các phương án đúng để khách chạm
 * một cái là sửa xong (fixOptions), thay vì phải tự nghĩ/gõ lại.
 *
 * Hai mức:
 *  - "blocking": thiếu hẳn tên cô dâu/chú rể hoặc ngày (thiếu/sai ngày)
 *    — không chốt được vì thiệp in ra sẽ sai trắng.
 *  - "warning": mọi thứ còn lại (vị thứ, giờ, địa điểm, thứ tự lễ/tiệc,
 *    ngày âm ghi tay lệch) — khách xem xong vẫn chốt được.
 *
 * Ngày âm: dữ liệu thiệp không lưu ngày âm riêng (tự tính từ ngày dương
 * bằng lunar.ts), nên lệch âm/dương chỉ xảy ra khi có chữ ghi tay nhắc
 * ngày âm (vd câu mẫu khách sửa "Tức ngày 8 tháng 12..."). Hàm nhận thêm
 * các đoạn chữ đó qua `extraTexts` để đối chiếu; không có thì mục ngày
 * âm chỉ hiện để khách tự xác nhận (lunarSummary).
 */
import { getLunarParts } from "./lunar";
import type { InvitationData } from "./types";

export type PrelockSeverity = "blocking" | "warning";

export interface PrelockFixOption {
  label: string;
  patch: Partial<InvitationData>;
}

export interface PrelockCheck {
  id: string;
  severity: PrelockSeverity;
  /** Câu thân thiện hiện cho khách, không thuật ngữ kỹ thuật. */
  title: string;
  detail?: string;
  /** Phương án đúng sẵn, chạm là sửa. Rỗng khi khách phải tự bổ sung
   *  (tên, ngày — hệ thống không được tự bịa). */
  fixOptions: PrelockFixOption[];
}

export interface PrelockResult {
  checks: PrelockCheck[];
  blocking: PrelockCheck[];
  warnings: PrelockCheck[];
  /** Ngày âm tự tính để khách đối chiếu, vd "Lễ: tức ngày 8 tháng 12 năm Bính Ngọ". */
  lunarSummary: string[];
}

// Vị thứ đúng chuẩn: Trưởng/Thứ/Út/Quý/Ái + Nam/Nữ (vd "Út Nam", "Ái Nữ").
const VITHU_RE = /^(Trưởng|Thứ|Út|Quý|Ái)\s+(Nam|Nữ)$/;
const VITHU_GROOM = ["Trưởng Nam", "Thứ Nam", "Út Nam", "Quý Nam"];
const VITHU_BRIDE = ["Ái Nữ", "Thứ Nữ", "Út Nữ", "Quý Nữ", "Trưởng Nữ"];
const VITHU_BARE = ["Trưởng", "Thứ", "Út", "Quý", "Ái"];

function vithuCheck(
  side: "groom" | "bride",
  value: string | undefined
): PrelockCheck | null {
  const who = side === "groom" ? "chú rể" : "cô dâu";
  const field = side === "groom" ? "groomBirthOrder" : "brideBirthOrder";
  const options = side === "groom" ? VITHU_GROOM : VITHU_BRIDE;
  const v = (value ?? "").trim().normalize("NFC");
  if (VITHU_RE.test(v)) return null;
  // Đã ghi nửa vời kiểu "Út": phương án đúng theo bên đưa lên đầu.
  const bare = VITHU_BARE.find((b) => v === b || v.startsWith(`${b} `));
  const suffix = side === "groom" ? "Nam" : "Nữ";
  const suggested = bare ? `${bare} ${suffix}` : null;
  const ordered = suggested
    ? [suggested, ...options.filter((o) => o !== suggested)]
    : options;
  return {
    id: `vithu-${side}`,
    severity: "warning",
    title: v
      ? `Thứ bậc của ${who} đang ghi “${v}” — chọn lại cho đúng mẫu in nhé`
      : `Chưa ghi thứ bậc của ${who} (con trưởng, con thứ, con út…)`,
    detail: "Chạm một phương án dưới đây là xong, không cần gõ.",
    fixOptions: ordered.map((o) => ({ label: o, patch: { [field]: o } })),
  };
}

function parseTime(t: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((t ?? "").trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  return hh * 60 + mm;
}

function lunarNote(dateStr: string): string | null {
  const l = getLunarParts(dateStr);
  if (!l) return null;
  return `tức ngày ${l.day} tháng ${Math.abs(l.month)}${l.month < 0 ? " nhuận" : ""} năm ${l.yearName}`;
}

/** Chữ ghi tay nhắc ngày âm có lệch ngày âm tự tính không. */
function lunarMismatch(
  dateStr: string,
  label: string,
  extraTexts: string[]
): PrelockCheck | null {
  const l = getLunarParts(dateStr);
  if (!l) return null;
  for (const text of extraTexts) {
    const m = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+.*?(?:năm\s+)?(Giáp|Ất|Bính|Đinh|Mậu|Kỷ|Canh|Tân|Nhâm|Quý)\s+(Tý|Sửu|Dần|Mão|Thìn|Tỵ|Ngọ|Mùi|Thân|Dậu|Tuất|Hợi))?/i.exec(
      text
    );
    if (!m) continue;
    // Chỉ coi là nhắc ngày ÂM khi câu có chữ "âm" hoặc "Tức ngày".
    if (!/âm|tức ngày/i.test(text)) continue;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const yearName = m[3] && m[4] ? `${m[3]} ${m[4]}` : null;
    if (day !== l.day || month !== Math.abs(l.month) || (yearName && yearName !== l.yearName)) {
      return {
        id: `lunar-${label}`,
        severity: "warning",
        title: `Ngày âm ghi tay có vẻ chưa khớp ngày ${label}`,
        detail: `Theo ngày dương đã chọn, ngày ${label} ${lunarNote(dateStr)}. Bạn kiểm tra lại giúp mình nhé.`,
        fixOptions: [],
      };
    }
  }
  return null;
}

export function runPrelockChecks(
  data: InvitationData,
  extraTexts: string[] = []
): PrelockResult {
  const checks: PrelockCheck[] = [];
  const ceremonyDate = data.ceremonyDate?.trim() ? data.ceremonyDate.trim() : data.date;
  const ceremonyTime = data.ceremonyTime?.trim() ? data.ceremonyTime : data.time;

  // --- Chặn chốt: thiếu tên / thiếu hoặc sai ngày ---
  if (!data.groomName?.trim()) {
    checks.push({
      id: "groom-name",
      severity: "blocking",
      title: "Chưa có tên chú rể",
      detail: "Bấm vào chỗ tên chú rể trên thiệp để bổ sung nhé.",
      fixOptions: [],
    });
  }
  if (!data.brideName?.trim()) {
    checks.push({
      id: "bride-name",
      severity: "blocking",
      title: "Chưa có tên cô dâu",
      detail: "Bấm vào chỗ tên cô dâu trên thiệp để bổ sung nhé.",
      fixOptions: [],
    });
  }
  if (!data.date?.trim() || !getLunarParts(data.date)) {
    checks.push({
      id: "party-date",
      severity: "blocking",
      title: data.date?.trim() ? "Ngày tiệc chưa đúng" : "Chưa chọn ngày tiệc",
      detail: "Bấm vào ngày tiệc trên thiệp để chọn lại trên lịch nhé.",
      fixOptions: [],
    });
  }
  if (data.ceremonyDate?.trim() && !getLunarParts(data.ceremonyDate.trim())) {
    checks.push({
      id: "ceremony-date",
      severity: "blocking",
      title: "Ngày làm lễ chưa đúng",
      detail: "Bấm vào ngày lễ trên thiệp để chọn lại trên lịch nhé.",
      fixOptions: [],
    });
  }

  // --- Cảnh báo: vị thứ ---
  const vg = vithuCheck("groom", data.groomBirthOrder);
  if (vg) checks.push(vg);
  const vb = vithuCheck("bride", data.brideBirthOrder);
  if (vb) checks.push(vb);

  // --- Cảnh báo: giờ hợp lệ + thứ tự lễ trước tiệc ---
  const leMin = parseTime(ceremonyTime);
  const tiecMin = parseTime(data.time);
  if (leMin === null) {
    checks.push({
      id: "ceremony-time",
      severity: "warning",
      title: "Giờ làm lễ chưa rõ",
      detail: "Chọn giờ lễ thường gặp, hoặc bấm vào giờ lễ trên thiệp để chọn giờ khác.",
      fixOptions: ["09:00", "10:00", "08:00"].map((t) => ({
        label: `Lễ lúc ${t}`,
        patch: { ceremonyTime: t },
      })),
    });
  }
  if (tiecMin === null) {
    checks.push({
      id: "party-time",
      severity: "warning",
      title: "Giờ tiệc chưa rõ",
      detail: "Chọn giờ tiệc thường gặp, hoặc bấm vào giờ tiệc trên thiệp để chọn giờ khác.",
      fixOptions: ["11:00", "18:00", "17:30"].map((t) => ({
        label: `Tiệc lúc ${t}`,
        patch: { time: t },
      })),
    });
  }
  if (leMin !== null && tiecMin !== null && ceremonyDate && data.date) {
    const leAt = `${ceremonyDate}T${String(Math.floor(leMin / 60)).padStart(2, "0")}:${String(leMin % 60).padStart(2, "0")}`;
    const tiecAt = `${data.date}T${String(Math.floor(tiecMin / 60)).padStart(2, "0")}:${String(tiecMin % 60).padStart(2, "0")}`;
    if (leAt > tiecAt) {
      checks.push({
        id: "time-order",
        severity: "warning",
        title: "Giờ lễ đang sau giờ tiệc",
        detail: "Thường lễ diễn ra trước tiệc. Nếu hai bạn cố ý sắp xếp vậy thì cứ chốt như cũ.",
        fixOptions:
          data.date && getLunarParts(data.date)
            ? [
                {
                  label: "Lễ 09:00, tiệc 11:00 cùng ngày tiệc",
                  patch: { ceremonyDate: data.date, ceremonyTime: "09:00", time: "11:00" },
                },
              ]
            : [],
      });
    }
  }

  // --- Cảnh báo: địa điểm ---
  if (!data.ceremonyVenue?.trim()) {
    checks.push({
      id: "ceremony-venue",
      severity: "warning",
      title: "Chưa ghi nơi làm lễ",
      detail: "Chọn nhanh, hoặc bấm vào nơi làm lễ trên thiệp để ghi địa điểm khác.",
      fixOptions: [
        { label: "Tư gia nhà trai", patch: { ceremonyVenue: "Tư gia nhà trai" } },
        { label: "Tư gia nhà gái", patch: { ceremonyVenue: "Tư gia nhà gái" } },
      ],
    });
  }
  if (!data.venue?.trim()) {
    checks.push({
      id: "party-venue",
      severity: "warning",
      title: "Chưa ghi nơi tổ chức tiệc",
      detail: "Chọn nhanh, hoặc bấm vào nơi tiệc trên thiệp để ghi địa điểm khác.",
      fixOptions: [
        { label: "Tư gia nhà trai", patch: { venue: "Tư gia nhà trai" } },
        { label: "Tư gia nhà gái", patch: { venue: "Tư gia nhà gái" } },
      ],
    });
  }

  // --- Ngày âm: đối chiếu chữ ghi tay + tóm tắt để khách xác nhận ---
  const lunarSummary: string[] = [];
  if (ceremonyDate && getLunarParts(ceremonyDate)) {
    lunarSummary.push(`Ngày lễ ${lunarNote(ceremonyDate)}`);
    const mm = lunarMismatch(ceremonyDate, "lễ", extraTexts);
    if (mm) checks.push(mm);
  }
  if (data.date && getLunarParts(data.date)) {
    if (data.date !== ceremonyDate) lunarSummary.push(`Ngày tiệc ${lunarNote(data.date)}`);
    const mm = data.date !== ceremonyDate ? lunarMismatch(data.date, "tiệc", extraTexts) : null;
    if (mm && !checks.some((c) => c.id === mm.id)) checks.push(mm);
  }

  return {
    checks,
    blocking: checks.filter((c) => c.severity === "blocking"),
    warnings: checks.filter((c) => c.severity === "warning"),
    lunarSummary,
  };
}
