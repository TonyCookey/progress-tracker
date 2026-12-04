import { ReactNode } from "react";
import Image from "next/image";
import PhotoSlider from "./PhotoSlider";

// Shared two-column frame for the signed-out screens (login, forgot, reset): photos on one
// side, the form on the other. On phones the photos become a banner above the form.
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <PhotoSlider className="h-52 shrink-0 sm:h-64 lg:sticky lg:top-0 lg:h-screen lg:w-[55%]" />
      <main className="flex flex-1 items-start justify-center px-5 py-8 sm:px-8 lg:items-center lg:py-12">
        <div className="w-full max-w-md">
          <Image src="/assets/davids-army-logo.png" alt="David's Army" width={484} height={312} priority className="mb-8 hidden h-24 w-auto lg:block" />
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 lg:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-neutral-600">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
