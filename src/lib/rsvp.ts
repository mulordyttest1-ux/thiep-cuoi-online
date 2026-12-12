/**
 * RSVP thật (khách mời xác nhận tham dự) — KHÔNG cần đổi schema, chạy ngay
 * trên cột messages sẵn có: mỗi RSVP là 1 ChatMessage from "rsvp", text là
 * JSON {guestName, attending, partySize, note}, at = ISO lúc gửi.
 *
 * Quy ước:
 *  - Cùng guestName gửi lại thì THAY THẾ bản cũ (khách đổi ý), không nhân đôi.
 *  - Tối đa MAX_RSVPS khách mời / thiệp; gửi mới vượt trần bị từ chối,
 *    nhưng khách đã có RSVP vẫn sửa được của mình.
 *  - Mọi nơi hiện chat phải lọc bỏ from "rsvp"; cắt chat (route chat) phải
 *    giữ nguyên mọi dòng rsvp, chỉ cắt tin chat thường.
 *
 * File này thuần logic (không import server-store) để client dùng chung
 * được phần parse/tóm tắt khi hiện danh sách cho cặp đôi.
 */
import type { ChatMessage } from "./access";

export type RsvpAttending = "yes" | "no" | "maybe";

export interface RsvpInput {
  guestName: string;
  attending: RsvpAttending;
  partySize: number; // số người đi cùng tính cả khách mời, 1–10
  note: string;
}

export interface RsvpEntry extends RsvpInput {
  at: string; // ISO
}

export interface RsvpCounts {
  yes: number; // số RSVP trả lời đi được
  no: number;
  maybe: number;
  /** Tổng số người dự kiến tới = cộng partySize của riêng nhóm "yes"
   *  (nhóm "maybe" chưa chắc nên không tính vào số ghế). */
  totalGuests: number;
}

export const MAX_RSVPS = 1000;
export const RSVP_NAME_MAX = 80;
export const RSVP_NOTE_MAX = 300;
export const RSVP_PARTY_MIN = 1;
export const RSVP_PARTY_MAX = 10;

const ATTENDING_VALUES: readonly string[] = ["yes", "no", "maybe"];

/**
 * Kiểm tra + chuẩn hoá dữ liệu RSVP khách mời gửi lên. Không tin dữ liệu
 * gửi lên: whitelist trường, trần độ dài, partySize nguyên 1–10.
 * partySize/note thiếu thì mặc định 1 / "" (khách chỉ cần chọn đi hay
 * không); có gửi mà sai kiểu/ngoài khoảng thì từ chối.
 */
export function validateRsvpInput(
  body: unknown
): { ok: true; value: RsvpInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const guestName = typeof b.guestName === "string" ? b.guestName.trim() : "";
  if (!guestName) return { ok: false, error: "Chưa nhập tên." };
  if (guestName.length > RSVP_NAME_MAX) {
    return { ok: false, error: `Tên tối đa ${RSVP_NAME_MAX} ký tự.` };
  }
  if (typeof b.attending !== "string" || !ATTENDING_VALUES.includes(b.attending)) {
    return { ok: false, error: "Chưa chọn đi được hay không." };
  }
  let partySize = 1;
  if (b.partySize !== undefined && b.partySize !== null) {
    if (
      typeof b.partySize !== "number" ||
      !Number.isInteger(b.partySize) ||
      b.partySize < RSVP_PARTY_MIN ||
      b.partySize > RSVP_PARTY_MAX
    ) {
      return {
        ok: false,
        error: `Số người đi phải từ ${RSVP_PARTY_MIN} đến ${RSVP_PARTY_MAX}.`,
      };
    }
    partySize = b.partySize;
  }
  let note = "";
  if (b.note !== undefined && b.note !== null) {
    if (typeof b.note !== "string") return { ok: false, error: "Lời nhắn không hợp lệ." };
    note = b.note.trim();
    if (note.length > RSVP_NOTE_MAX) {
      return { ok: false, error: `Lời nhắn tối đa ${RSVP_NOTE_MAX} ký tự.` };
    }
  }
  return {
    ok: true,
    value: { guestName, attending: b.attending as RsvpAttending, partySize, note },
  };
}

/** RSVP -> text JSON lưu trong ChatMessage.text (chỉ 4 trường whitelist). */
export function serializeRsvpText(input: RsvpInput): string {
  return JSON.stringify({
    guestName: input.guestName,
    attending: input.attending,
    partySize: input.partySize,
    note: input.note,
  });
}

export function makeRsvpMessage(input: RsvpInput, at = new Date().toISOString()): ChatMessage {
  return { from: "rsvp", text: serializeRsvpText(input), at };
}

/** ChatMessage -> RsvpEntry, hoặc null nếu không phải RSVP / dữ liệu hỏng.
 *  Đọc phòng thủ: dòng rsvp cũ hoặc bị sửa tay sai định dạng thì bỏ qua
 *  thay vì làm vỡ cả danh sách. */
export function parseRsvpMessage(msg: ChatMessage | null | undefined): RsvpEntry | null {
  if (!msg || msg.from !== "rsvp" || typeof msg.text !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(msg.text);
  } catch {
    return null;
  }
  const checked = validateRsvpInput(parsed);
  if (!checked.ok) return null;
  return { ...checked.value, at: typeof msg.at === "string" ? msg.at : "" };
}

/** Toàn bộ RSVP trong messages, theo thứ tự gửi (gửi lại thì xuống cuối).
 *  Trùng guestName (dữ liệu cũ) thì bản mới nhất thắng. */
export function rsvpsOf(chat: ChatMessage[] | null | undefined): RsvpEntry[] {
  const byName = new Map<string, RsvpEntry>();
  for (const msg of chat ?? []) {
    const entry = parseRsvpMessage(msg);
    if (!entry) continue;
    byName.delete(entry.guestName);
    byName.set(entry.guestName, entry);
  }
  return Array.from(byName.values());
}

export function summarizeRsvps(rsvps: RsvpEntry[]): RsvpCounts {
  const counts: RsvpCounts = { yes: 0, no: 0, maybe: 0, totalGuests: 0 };
  for (const r of rsvps) {
    counts[r.attending] += 1;
    if (r.attending === "yes") counts.totalGuests += r.partySize;
  }
  return counts;
}

/**
 * Thêm/thay RSVP vào messages: cùng guestName thì bỏ bản cũ, bản mới
 * xuống cuối (thứ tự = lần gửi gần nhất). Vượt trần MAX_RSVPS với tên mới
 * thì ok=false và messages giữ nguyên.
 */
export function upsertRsvp(
  chat: ChatMessage[] | null | undefined,
  input: RsvpInput,
  at = new Date().toISOString()
): { ok: true; chat: ChatMessage[]; entry: RsvpEntry } | { ok: false; error: string } {
  const messages = chat ?? [];
  const existing = rsvpsOf(messages);
  const isUpdate = existing.some((r) => r.guestName === input.guestName);
  if (!isUpdate && existing.length >= MAX_RSVPS) {
    return { ok: false, error: "Danh sách xác nhận đã đầy." };
  }
  const kept = messages.filter((m) => parseRsvpMessage(m)?.guestName !== input.guestName);
  const entry: RsvpEntry = { ...input, at };
  return { ok: true, chat: [...kept, makeRsvpMessage(input, at)], entry };
}

/**
 * Cắt messages khi chat dài: giữ MỌI dòng rsvp + `keepChat` tin chat
 * thường gần nhất, nguyên thứ tự gốc. Route chat dùng hàm này thay cho
 * slice(-500) cũ — slice thẳng sẽ đẩy RSVP cũ ra khỏi danh sách khi cặp
 * đôi chat nhiều.
 */
export function trimChatPreservingRsvp(
  chat: ChatMessage[],
  keepChat = 400
): ChatMessage[] {
  let chatCount = 0;
  for (const m of chat) if (m.from !== "rsvp") chatCount += 1;
  let drop = chatCount - keepChat;
  if (drop <= 0) return chat;
  return chat.filter((m) => {
    if (m.from === "rsvp") return true;
    if (drop > 0) {
      drop -= 1;
      return false;
    }
    return true;
  });
}
