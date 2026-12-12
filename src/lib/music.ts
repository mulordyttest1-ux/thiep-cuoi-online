/**
 * Nhạc nền thiệp online — danh sách NGẮN để khách CHỌN, không phải thư
 * viện để khách phải tìm/nghĩ (kim chỉ nam: chọn giữa phương án đúng sẵn).
 *
 * TODO (chưa có URL dùng được): chưa kiểm chứng được nguồn nhạc nào vừa
 * miễn phí bản quyền cho mục đích thương mại, vừa có URL ổn định lâu dài
 * (không hết hạn, không đổi link) để gắn thẳng vào thiệp khách trả tiền.
 * Vì vậy `url` để TRỐNG có chủ đích: giao diện hiện lựa chọn + tắt nút
 * nghe thử một cách nhẹ nhàng ("Nghe thử sắp có"), lựa chọn của khách vẫn
 * được lưu (musicId) để khi có file nhạc thật chỉ cần điền URL vào đây là
 * thiệp đã chọn tự có nhạc. TUYỆT ĐỐI không điền URL nhạc thương mại /
 * link nghe lậu / link CDN hết hạn vào đây.
 *
 * Khi bổ sung nhạc thật: chỉ dùng bản ghi có giấy phép rõ ràng (tự sản
 * xuất, mua giấy phép, hoặc thư viện royalty-free cho phép dùng thương
 * mại) và tự host file (vd Supabase Storage / public) để URL ổn định.
 * Điền `url` + ghi nguồn/giấy phép vào `licenseNote` trong cùng lần sửa.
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
  { id: "piano-nhe-nhang", title: "Piano nhẹ nhàng", mood: "Dịu dàng, lãng mạn", url: "" },
  { id: "dan-tranh-am-ap", title: "Đàn tranh ấm áp", mood: "Truyền thống, gần gũi", url: "" },
  { id: "guitar-moc-mac", title: "Guitar mộc mạc", mood: "Trẻ trung, thân mật", url: "" },
  { id: "nhac-khong-loi-sang", title: "Không lời tươi sáng", mood: "Vui tươi, rộn ràng", url: "" },
  { id: "piano-trang-trong", title: "Piano trang trọng", mood: "Sang trọng, cổ điển", url: "" },
];

/** Bản nhạc khách đã chọn, hoặc null khi tắt nhạc / id không còn trong danh sách. */
export function getMusicTrack(musicId: string | undefined | null): MusicTrack | null {
  if (!musicId) return null;
  return MUSIC_TRACKS.find((t) => t.id === musicId) ?? null;
}

/** Chỉ nghe thử / phát được khi đã có URL thật (xem TODO đầu file). */
export function isMusicPlayable(track: MusicTrack | null | undefined): boolean {
  return Boolean(track && /^https?:\/\//.test(track.url));
}
