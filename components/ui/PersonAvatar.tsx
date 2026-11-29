import { useEffect, useState } from "react";

type Props = {
  /** Whose photo: the signed URL is minted from that record's stored imageKey (S19). */
  subject: "teen" | "general";
  id: string;
  /** Only used to know whether there is a photo, and to refetch after it changes. */
  imageKey?: string | null;
  alt?: string;
  size?: number;
};

export default function PersonAvatar({ subject, id, imageKey, alt = "Photo", size = 80 }: Props) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imageKey || !id) return;

    async function fetchSignedUrl() {
      try {
        const res = await fetch("/api/lieutenants/get-image-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, id }),
        });

        const data = await res.json();
        if (data.url) setUrl(data.url);
      } catch (err) {
        console.error("Failed to get signed URL", err);
      }
    }

    fetchSignedUrl();
  }, [subject, id, imageKey]);

  if (!imageKey) {
    return (
      <div className={`rounded-full bg-neutral-200 flex items-center justify-center text-neutral-500`} style={{ width: size, height: size }}>
        ?
      </div>
    );
  }

  if (!url) {
    return <div className={`rounded-full bg-neutral-100 animate-pulse`} style={{ width: size, height: size }}></div>;
  }

  return <img src={url} alt={alt} className="rounded-full object-cover" style={{ width: size, height: size }} />;
}
