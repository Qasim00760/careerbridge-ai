/** Crop the photo to a centred square and shrink it, so it stays small in the page and the PDF. */
export async function preparePhoto(file: File, size = 320): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file (JPG or PNG).");
  if (file.size > 8 * 1024 * 1024) throw new Error("The photo is larger than 8 MB. Choose a smaller one.");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}
