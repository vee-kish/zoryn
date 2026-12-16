import { useEffect, useState } from 'react';
import { db, type Id } from '@/db/database';

export function AttachmentImage({
    id,
    alt = '',
    className = '',
}: {
    id?: Id | null;
    alt?: string;
    className?: string;
}) {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        let objectUrl: string | null = null;
        let active = true;
        if (id == null) {
            setUrl(null);
            return;
        }
        db.attachments.get(id).then((a) => {
            if (!active || !a?.blob) return;
            objectUrl = URL.createObjectURL(a.blob);
            setUrl(objectUrl);
        });
        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [id]);

    if (!url) return null;
    return <img src={url} alt={alt} className={className} />;
}
