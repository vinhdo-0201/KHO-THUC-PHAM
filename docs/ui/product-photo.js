export async function preparePhoto(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP, tối đa 12 MB.');
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    try { await img.decode(); } catch { throw new Error('Không đọc được ảnh. Hãy chọn tệp ảnh khác.'); }
    const canvas = document.createElement('canvas');
    for (const size of [900, 700, 520, 360, 240]) {
      const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
      if (jpeg.length <= 104000) return jpeg;
    }
    throw new Error('Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.');
  } finally { URL.revokeObjectURL(src); }
}
