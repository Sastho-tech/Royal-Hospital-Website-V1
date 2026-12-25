const MAX_SIDE = 1600;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read this image file.'));
    reader.readAsDataURL(blob);
  });
}

async function shrink(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Browsers that cannot write WebP return a PNG instead
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
}

/**
 * Shrinks a photo in the browser before upload, so that a 5 MB camera photo
 * does not slow the website down for every visitor. Returns a data URL.
 */
export async function prepareImageUpload(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Only PNG, JPEG, and WEBP image files are allowed.');
  }
  let result = file;
  try {
    const smaller = await shrink(file);
    if (smaller && smaller.size < file.size) result = smaller;
  } catch {
    // Upload the original when the browser cannot process it
  }
  if (result.size > MAX_UPLOAD_BYTES) throw new Error('Please choose an image smaller than 5 MB.');
  return toDataUrl(result);
}
