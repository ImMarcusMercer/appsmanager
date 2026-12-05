import sharp from "sharp";
export async function sanitizeImage(bytes: Buffer) {
  if (bytes.length === 0 || bytes.length > 3 * 1024 * 1024)
    throw new Error("Images must be between 1 byte and 3 MB.");
  try {
    const image = sharp(bytes, {
      limitInputPixels: 16000000,
      failOn: "warning",
      sequentialRead: true,
    });
    const metadata = await image.metadata();
    if (
      !["png", "jpeg", "webp"].includes(metadata.format ?? "") ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > 4096 ||
      metadata.height > 4096 ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error("Unsupported dimensions or format");
    // Fully decode/re-encode, strip metadata, and cap processing time and output bytes.
    const output = await image
      .rotate()
      .webp({ quality: 85 })
      .timeout({ seconds: 5 })
      .toBuffer();
    if (output.length > 3 * 1024 * 1024) throw new Error("Output too large");
    return output;
  } catch {
    throw new Error(
      "Choose a valid PNG, JPEG, or WebP up to 4096 × 4096 pixels.",
    );
  }
}
