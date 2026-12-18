"use client";

/**
 * Shrink a photo on the phone to at most `max` px on the long side, as JPEG.
 * Redrawing through a canvas also drops EXIF, so no location leaves the phone.
 */
export async function shrinkPhoto(file: File, max = 2000): Promise<{ content_type: string; data: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("That file isn't a photo this phone can open");
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.85;
  let blob: Blob | null = null;
  for (let i = 0; i < 4; i++) {
    blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size < 2.5 * 1024 * 1024) break;
    quality -= 0.15;
  }
  if (!blob) throw new Error("Couldn't read that photo");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { content_type: "image/jpeg", data: btoa(bin) };
}
