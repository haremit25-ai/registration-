export interface ResizeImageOptions {
  maxSide?: number;
  preferPng?: boolean;
  quality?: number;
  maxDataUrlLength?: number;
}

export function resizeImageFileToDataUrl(
  file: File,
  options: ResizeImageOptions = {}
): Promise<string> {
  const {
    maxSide = 400,
    preferPng = true,
    quality = 0.86,
    maxDataUrlLength = 420_000,
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let width = img.naturalWidth || 400;
        let height = img.naturalHeight || 400;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = preferPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);

        if (dataUrl.length > maxDataUrlLength) {
          dataUrl = canvas.toDataURL('image/webp', quality);
        }
        if (dataUrl.length > maxDataUrlLength) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

