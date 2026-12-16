export async function compressImage(
    file: File,
    maxSide = 1600,
    quality = 0.82
): Promise<Blob> {
    if (
        !file.type.startsWith('image/') ||
        file.type === 'image/gif' ||
        file.type === 'image/svg+xml'
    ) {
        return file;
    }
    let bitmap: ImageBitmap | undefined;
    try {
        bitmap = await createImageBitmap(file);
        const scale = Math.min(
            1,
            maxSide / Math.max(bitmap.width, bitmap.height)
        );
        const w = Math.round(bitmap.width * scale);
        const h = Math.round(bitmap.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return file;
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, 'image/jpeg', quality)
        );
        return blob && blob.size < file.size ? blob : file;
    } catch {
        return file;
    } finally {
        bitmap?.close();
    }
}

export function imageAttachmentData(file: File, blob: Blob) {
    const mimeType = blob.type || file.type;
    const filename =
        mimeType === 'image/jpeg' && file.type !== 'image/jpeg'
            ? `${file.name.replace(/\.[^.]+$/, '')}.jpg`
            : file.name;

    return {
        filename,
        mime_type: mimeType,
        size: blob.size,
        blob,
    };
}
