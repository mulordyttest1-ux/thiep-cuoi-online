/**
 * Đo phễu khách — KHÔNG cần đổi schema, chạy ngay trên cột history sẵn có.
 *
 * Mỗi bước khách đi qua ghi 1 HistoryEntry kind "phễu":
 *   label = newValue = mã bước (whitelist dưới đây), oldValue = "", at = ISO.
 * Chỉ ghi LẦN ĐẦU mỗi bước cho mỗi thiệp (dedupe phía máy chủ): phễu cần
 * biết khách đã tới bước nào và lúc nào, không cần đếm số lần quay lại.
 * Không lưu tên khách, không lưu token trong sự kiện.
 *
 * HistoryEntry mới nhất đứng trước (quy ước sẵn có của history, route save
 * cắt slice(0, 500)) nên mốc phễu cũng chèn lên đầu để sống lâu nhất
 * trước khi bị cắt bởi lịch sử sửa.
 *
 * File này thuần logic (không import server-store) để trang Quản lý
 * (client) dùng chung được phần đọc/tóm tắt.
 */
import type { HistoryEntry, StoredInvitation } from "./access";

/** Các bước phễu theo đúng thứ tự khách đi: mở link → chốt in → thấy ưu
 *  đãi → chọn mẫu → thêm ảnh → thanh toán → tạo link khách → gửi khách
 *  đầu tiên. Whitelist cứng: bước ngoài danh sách này bị API từ chối. */
export const FUNNEL_STEPS = [
  "open_link",
  "print_lock",
  "see_offer",
  "choose_template",
  "add_photos",
  "payment",
  "create_guest_links",
  "first_guest_sent",
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

/** Nhãn tiếng Việt cho trang Quản lý (mặt khách không bao giờ thấy). */
export const FUNNEL_STEP_LABEL: Record<FunnelStep, string> = {
  open_link: "Mở link",
  print_lock: "Chốt in",
  see_offer: "Thấy ưu đãi online",
  choose_template: "Chọn mẫu online",
  add_photos: "Thêm ảnh",
  payment: "Thanh toán",
  create_guest_links: "Tạo link khách",
  first_guest_sent: "Gửi khách đầu tiên",
};

export function isFunnelStep(value: unknown): value is FunnelStep {
  return typeof value === "string" && (FUNNEL_STEPS as readonly string[]).includes(value);
}

export interface FunnelMark {
  step: FunnelStep;
  at: string; // ISO — lần đầu khách tới bước này
}

/** Các mốc phễu đã ghi trong history, xếp theo thứ tự bước (không theo
 *  thời gian ghi). Dữ liệu cũ/hỏng (label ngoài whitelist) bị bỏ qua;
 *  nếu lỡ có trùng bước thì lấy mốc sớm nhất. */
export function funnelStepsOf(history: HistoryEntry[] | null | undefined): FunnelMark[] {
  const earliest = new Map<FunnelStep, string>();
  for (const h of history ?? []) {
    if (h?.kind !== "phễu" || !isFunnelStep(h.label)) continue;
    const prev = earliest.get(h.label);
    if (!prev || h.at < prev) earliest.set(h.label, h.at);
  }
  return FUNNEL_STEPS.filter((s) => earliest.has(s)).map((s) => ({
    step: s,
    at: earliest.get(s) as string,
  }));
}

/**
 * Ghi mốc phễu vào bản ghi (thuần — không tự lưu; route gọi updateInvitation
 * rồi dùng hàm này trong patch). Bước đã có thì trả nguyên bản ghi cũ và
 * recorded=false, để route khỏi ghi DB / khỏi chạm updatedAt.
 * Dành cho các route máy chủ khác (chốt in, webhook thanh toán, tạo link
 * khách…) gọi khi bước đó xảy ra ở phía máy chủ.
 */
export function recordFunnelStep(
  rec: StoredInvitation,
  step: FunnelStep,
  now = new Date()
): { rec: StoredInvitation; recorded: boolean } {
  const history = rec.history ?? [];
  if (history.some((h) => h?.kind === "phễu" && h.label === step)) {
    return { rec, recorded: false };
  }
  const at = now.toISOString();
  const entry: HistoryEntry = { kind: "phễu", label: step, oldValue: "", newValue: step, at };
  return { rec: { ...rec, history: [entry, ...history], updatedAt: at }, recorded: true };
}
