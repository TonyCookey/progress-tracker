"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";

// Photos from thedavidsarmy.com.
const PHOTOS = [
  { src: "/assets/login/squad-lineup.jpg", alt: "Squads lined up at a David's Army service" },
  { src: "/assets/login/jump.jpg", alt: "Campers jumping at Camp David" },
  { src: "/assets/login/camp-crew.jpg", alt: "Teens and leaders at Camp David" },
];
const INTERVAL = 6000;

/** Picture side of the signed-out screens: cross-fading photos behind the logo. */
export default function PhotoSlider({ className }: { className?: string }) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Only photos already shown (and the next one) are downloaded.
  const [loaded, setLoaded] = useState(1);

  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const preload = setTimeout(() => setLoaded((n) => Math.max(n, Math.min(current + 2, PHOTOS.length))), INTERVAL / 3);
    const next = setTimeout(() => setCurrent((current + 1) % PHOTOS.length), INTERVAL);
    return () => {
      clearTimeout(preload);
      clearTimeout(next);
    };
  }, [playing, current]);

  return (
    <section aria-label="David's Army in photos" className={clsx("relative overflow-hidden bg-neutral-900", className)}>
      {PHOTOS.map((photo, i) =>
        i < loaded || i === current ? (
          <Image
            key={photo.src}
            src={photo.src}
            alt={photo.alt}
            fill
            priority={i === 0}
            sizes="(min-width: 1024px) 55vw, 100vw"
            aria-hidden={i !== current}
            className={clsx("object-cover transition-opacity duration-1000 motion-reduce:transition-none", i === current ? "opacity-100" : "opacity-0")}
          />
        ) : null,
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 lg:p-10">
        <Image src="/assets/davids-army-logo-white.png" alt="David's Army: raising giant killers" width={311} height={160} priority className="h-16 w-auto lg:h-28" />
        <div className="flex items-center">
          <div className="hidden sm:flex">
            {PHOTOS.map((photo, i) => (
              <button
                key={photo.src}
                type="button"
                aria-label={`Photo ${i + 1} of ${PHOTOS.length}`}
                aria-current={i === current}
                onClick={() => {
                  setLoaded((n) => Math.max(n, i + 1));
                  setCurrent(i);
                }}
                className="group rounded px-1 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className={clsx("block h-1.5 rounded-full transition-all", i === current ? "w-6 bg-white" : "w-1.5 bg-white/60 group-hover:bg-white")} />
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={playing ? "Pause photos" : "Play photos"}
            onClick={() => setPlaying(!playing)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </section>
  );
}
