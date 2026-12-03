import Link from "next/link";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";

export default function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm text-neutral-500 hover:text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 md:min-h-0">
      <ArrowLeftIcon className="h-4 w-4" /> {children}
    </Link>
  );
}
