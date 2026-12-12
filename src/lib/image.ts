/**
 * Nén ảnh tự động lúc tải lên (thiệp cưới ChungĐôi).
 *
 * Vấn đề: khách thường gửi ảnh gốc từ điện thoại (3–8 MB); trước đây
 * app lưu nguyên ảnh gốc thành data URL base64 (còn phình thêm ~33%),
 * khách mở thiệp phải tải nguyên cục đó về nên nặng và chậm.
 *
 * Cách làm: lúc khách chọn ảnh, thu nhỏ + nén ngay trong trình duyệt
 * trước khi lưu — khách không cần biết gì, không bấm thêm nút nào.
 * Thông số: cạnh dài nhất tối đa 1600px (ảnh nhỏ hơn thì giữ nguyên,
 * KHÔNG upscale); xuất JPEG chất lượng 0.82 (đủ đẹp trên điện thoại).
 * Ảnh PNG/WebP chỉ resize, giữ nguyên định dạng để không mất nền
 * trong suốt. Ảnh không phải JPEG/PNG/WebP thì trả về nguyên bản.
 * Hướng ảnh (EXIF orientation) được giữ đúng bằng createImageBitmap
 * với imageOrientation 'from-image', có fallback sang <img>.
 *
 * Cắt ảnh tránh mất mặt (face-safe crop): khi chỗ gọi truyền
 * `targetAspectRatio` (rộng/cao, vd 4/5 cho khung dọc), ảnh được cắt về
 * đúng tỉ lệ đó trước khi nén. Ưu tiên nhận diện khuôn mặt bằng
 * FaceDetector có sẵn của trình duyệt (feature-detect, bọc try/catch,
 * có trần thời gian) để khung cắt ôm quanh mặt; không có/không thấy mặt
 * thì lệch khung lên 1/3 trên — nơi mặt người thường nằm trong ảnh cưới.
 * Không truyền tỉ lệ thì giữ nguyên toàn khung như trước (tương thích
 * mọi chỗ gọi cũ).
 *
 * Hàm không bao giờ làm hỏng luồng tải lên vì lỗi xử lý ảnh: lỗi thì
 * fallback về data URL gốc của file. Chỉ khi bản thân file không đọc
 * được thì mới throw để chỗ gọi hiện thông báo lỗi như cũ.
 */

const MAX_EDGE_PX = 1600;
const JPEG_QUALITY = 0.82;

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Không đọc được file ảnh."));
    };
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.readAsDataURL(file);
  });
}

type DecodedImage = { width: number; height: number; bitmap: ImageBitmap | null; img: HTMLImageElement | null };

async function decodeImage(file: File): Promise<DecodedImage> {
  // Đường chính: createImageBitmap tôn trọng EXIF orientation khi có
  // imageOrientation: 'from-image' — ảnh chụp dọc/ngang hiển thị đúng.
  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return { width: bitmap.width, height: bitmap.height, bitmap, img: null };
      }
      bitmap.close();
    }
  } catch {
    // Rơi xuống fallback bên dưới.
  }
  // Fallback: <img> (trình duyệt cũ không có createImageBitmap).
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không giải mã được ảnh."));
      el.src = objectUrl;
    });
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      return { width: img.naturalWidth, height: img.naturalHeight, bitmap: null, img };
    }
    throw new Error("Không giải mã được ảnh.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}


export interface CompressImageOptions {
  /** Tỉ lệ khung đích (rộng/cao). Bỏ trống = giữ nguyên toàn khung. */
  targetAspectRatio?: number;
  /** Cạnh dài nhất tối đa (px). Mặc định 1600 như trước. */
  maxEdgePx?: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Khung cắt về `targetAspectRatio` mà không cắt mất mặt: có hộp mặt thì
 * căn khung quanh tâm vùng mặt (gộp mọi mặt); không có thì căn ngang
 * giữa + lệch dọc lên 1/3 trên cho khung dọc, giữa cho khung ngang.
 * Hàm thuần, không đụng DOM — kiểm chứng được bằng số.
 */
export function computeFaceSafeCropRect(
  srcWidth: number,
  srcHeight: number,
  targetAspectRatio: number,
  faces: FaceBox[] = []
): CropRect {
  const srcRatio = srcWidth / srcHeight;
  let cropW = srcWidth;
  let cropH = srcHeight;
  if (srcRatio > targetAspectRatio) cropW = Math.round(srcHeight * targetAspectRatio);
  else cropH = Math.round(srcWidth / targetAspectRatio);
  cropW = clamp(cropW, 1, srcWidth);
  cropH = clamp(cropH, 1, srcHeight);

  let centerX = srcWidth / 2;
  // Khung dọc (portrait-ish): mặt thường ở 1/3 trên; khung ngang: giữa.
  let centerY = targetAspectRatio < 1 ? srcHeight / 3 : srcHeight / 2;
  const valid = faces.filter((f) => f.width > 0 && f.height > 0);
  if (valid.length > 0) {
    const x0 = Math.min(...valid.map((f) => f.x));
    const y0 = Math.min(...valid.map((f) => f.y));
    const x1 = Math.max(...valid.map((f) => f.x + f.width));
    const y1 = Math.max(...valid.map((f) => f.y + f.height));
    centerX = (x0 + x1) / 2;
    centerY = (y0 + y1) / 2;
  }
  return {
    x: Math.round(clamp(centerX - cropW / 2, 0, srcWidth - cropW)),
    y: Math.round(clamp(centerY - cropH / 2, 0, srcHeight - cropH)),
    width: cropW,
    height: cropH,
  };
}

type FaceDetectorLike = {
  detect: (source: ImageBitmap | HTMLImageElement) => Promise<
    Array<{ boundingBox?: { x: number; y: number; width: number; height: number } }>
  >;
};

/** Nhận diện mặt bằng API có sẵn của trình duyệt nếu có; mọi lỗi/timeout
 *  đều trả [] để rơi về lệch 1/3 trên — không bao giờ chặn tải ảnh. */
async function detectFaces(decoded: DecodedImage): Promise<FaceBox[]> {
  try {
    const ctor = (window as unknown as { FaceDetector?: new () => FaceDetectorLike }).FaceDetector;
    const source = decoded.bitmap ?? decoded.img;
    if (!ctor || !source) return [];
    const detector = new ctor();
    const found = await Promise.race([
      detector.detect(source),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500)),
    ]);
    return (found ?? [])
      .map((f) => f.boundingBox)
      .filter((b): b is FaceBox => Boolean(b && b.width > 0 && b.height > 0));
  } catch {
    return [];
  }
}

export async function compressImage(file: File, options: CompressImageOptions = {}): Promise<string> {
  try {
    const type = (file.type || "").toLowerCase();
    const isJpeg = type === "image/jpeg" || type === "image/jpg";
    const isPng = type === "image/png";
    const isWebp = type === "image/webp";
    // Định dạng lạ (GIF, BMP, HEIC...): giữ nguyên, không vỡ.
    if (!isJpeg && !isPng && !isWebp) return readAsDataURL(file);

    const decoded = await decodeImage(file);
    const ratio = options.targetAspectRatio;
    const crop: CropRect =
      ratio && ratio > 0
        ? computeFaceSafeCropRect(decoded.width, decoded.height, ratio, await detectFaces(decoded))
        : { x: 0, y: 0, width: decoded.width, height: decoded.height };
    const maxEdge = options.maxEdgePx && options.maxEdgePx > 0 ? options.maxEdgePx : MAX_EDGE_PX;
    const scale = Math.min(1, maxEdge / Math.max(crop.width, crop.height));
    const outWidth = Math.max(1, Math.round(crop.width * scale));
    const outHeight = Math.max(1, Math.round(crop.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return readAsDataURL(file);
    if (decoded.bitmap) {
      ctx.drawImage(decoded.bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, outWidth, outHeight);
      decoded.bitmap.close();
    } else if (decoded.img) {
      ctx.drawImage(decoded.img, crop.x, crop.y, crop.width, crop.height, 0, 0, outWidth, outHeight);
    }

    // PNG/WebP giữ nguyên định dạng (giữ nền trong suốt); JPEG xuất
    // lại với chất lượng 0.82.
    const outMime = isPng ? "image/png" : isWebp ? "image/webp" : "image/jpeg";
    const out = canvas.toDataURL(outMime, JPEG_QUALITY);
    return out || (await readAsDataURL(file));
  } catch {
    // Lỗi xử lý ảnh: trả về data URL gốc, luồng tải lên vẫn chạy.
    return readAsDataURL(file);
  }
}
