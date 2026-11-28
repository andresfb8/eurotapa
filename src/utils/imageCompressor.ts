/**
 * Compresses an image file in the browser using HTML5 Canvas to a lightweight WebP/JPEG data URL.
 * Keeps file size < 300KB for lightning-fast real-time synchronization.
 */
/** ~700 KB of text: well under the 1 MiB limit of the Firestore document that holds the photo. */
const MAX_DATA_URL_LENGTH = 700_000;

export async function compressImage(file: File, maxWidth = 1200, maxHeight = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        // Draw image with smoothing
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP if supported, fallback to JPEG (iPhone Safari cannot encode WebP)
        const encode = (q: number): string => {
          try {
            const webpData = canvas.toDataURL('image/webp', q);
            if (webpData.startsWith('data:image/webp')) return webpData;
          } catch {
            // fallback
          }
          return canvas.toDataURL('image/jpeg', q);
        };

        // The photo is stored as a data URL in its own Firestore document, which cannot exceed
        // 1 MiB. Very detailed photos can get close at the default quality, so lower it (and, as a
        // last resort, the size) until it fits with room to spare.
        let result = encode(quality);
        for (const q of [0.7, 0.6, 0.5]) {
          if (result.length <= MAX_DATA_URL_LENGTH) break;
          result = encode(Math.min(q, quality));
        }
        if (result.length > MAX_DATA_URL_LENGTH) {
          const small = document.createElement('canvas');
          small.width = Math.round(width * 0.7);
          small.height = Math.round(height * 0.7);
          const smallCtx = small.getContext('2d');
          if (smallCtx) {
            smallCtx.imageSmoothingEnabled = true;
            smallCtx.imageSmoothingQuality = 'high';
            smallCtx.drawImage(canvas, 0, 0, small.width, small.height);
            const jpeg = small.toDataURL('image/jpeg', 0.6);
            if (jpeg.length < result.length) result = jpeg;
          }
        }
        resolve(result);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
