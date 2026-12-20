"use client";

import { ReactNode, useEffect, useRef } from "react";

export default function ProfilePhotoImpression({ profileId, photoIndex, enabled = true, children }: { profileId: string; photoIndex: number; enabled?: boolean; children: ReactNode }) {
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const element = elementRef.current;
    if (!element) return;
    const photo = element.querySelector("img");
    if (!photo) return;
    let sent = false;
    const record = () => {
      if (sent) return;
      sent = true;
      void fetch(`/api/profiles/${encodeURIComponent(profileId)}/photo-views`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photoIndex }),
      }).then(async (response) => {
        if (!response.ok) throw new Error(`Photo impression request failed (${response.status})`);
      }).catch((error: unknown) => console.error("Could not record profile photo impression", error));
    };

    if (typeof IntersectionObserver === "undefined") {
      record();
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
        observer.disconnect();
        record();
      }
    }, { threshold: 0.5 });
    observer.observe(photo);
    return () => observer.disconnect();
  }, [enabled, profileId, photoIndex]);

  return <div ref={elementRef} data-profile-photo-index={photoIndex}>{children}</div>;
}
