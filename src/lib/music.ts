/**
 * Nhạc nền thiệp online — danh sách NGẮN để khách CHỌN, không phải thư
 * viện để khách phải tìm/nghĩ (kim chỉ nam: chọn giữa phương án đúng sẵn).
 *
 * Nhạc tự sản xuất cho Chung Đôi (giai điệu gốc tổng hợp bằng máy,
 * 12/12/2026), tự host trong public/music/ — không vướng bản quyền,
 * URL ổn định. TUYỆT ĐỐI không điền URL nhạc thương mại / link nghe
 * lậu / link CDN hết hạn vào đây. Thay nhạc thật sau này: chỉ dùng bản
 * ghi có giấy phép rõ ràng, tự host, ghi nguồn vào licenseNote.
 */

export interface MusicTrack {
  id: string;
  /** Tên hiện cho khách — ngắn, không thuật ngữ. */
  title: string;
  /** Cảm xúc của bản nhạc, giúp khách chọn theo gu. */
  mood: string;
  /** URL file nhạc phát trực tiếp. Trống = chưa có file (xem TODO trên). */
  url: string;
  /** Nguồn + giấy phép của bản ghi; bắt buộc điền khi có url. */
  licenseNote?: string;
}

export const MUSIC_TRACKS: MusicTrack[] = [
  { id: "piano-nhe-nhang", title: "Piano nhẹ nhàng", mood: "Dịu dàng, lãng mạn", url: "/music/piano-nhe-nhang.mp3", licenseNote: "Giai điệu gốc tự sản xuất cho Chung Đôi, tự host" },
  { id: "dan-tranh-am-ap", title: "Đàn tranh ấm áp", mood: "Truyền thống, gần gũi", url: "/music/dan-tranh-am-ap.mp3", licenseNote: "Giai điệu gốc tự sản xuất cho Chung Đôi, tự host" },
  { id: "guitar-moc-mac", title: "Guitar mộc mạc", mood: "Trẻ trung, thân mật", url: "/music/guitar-moc-mac.mp3", licenseNote: "Giai điệu gốc tự sản xuất cho Chung Đôi, tự host" },
  { id: "nhac-khong-loi-sang", title: "Không lời tươi sáng", mood: "Vui tươi, rộn ràng", url: "/music/nhac-khong-loi-sang.mp3", licenseNote: "Giai điệu gốc tự sản xuất cho Chung Đôi, tự host" },
  { id: "piano-trang-trong", title: "Piano trang trọng", mood: "Sang trọng, cổ điển", url: "/music/piano-trang-trong.mp3", licenseNote: "Giai điệu gốc tự sản xuất cho Chung Đôi, tự host" },
];

/** Bản nhạc khách đã chọn, hoặc null khi tắt nhạc / id không còn trong danh sách. */
export function getMusicTrack(musicId: string | undefined | null): MusicTrack | null {
  if (!musicId) return null;
  return MUSIC_TRACKS.find((t) => t.id === musicId) ?? null;
}

/** Chỉ nghe thử / phát được khi đã có URL thật (xem TODO đầu file). */
export function isMusicPlayable(track: MusicTrack | null | undefined): boolean {
  return Boolean(track && /^(https?:\/\/|\/)/.test(track.url));
}
