import { PhoneIcon } from "@heroicons/react/24/outline";
import Badge from "@/components/ui/Badge";
import type { HouseholdContact } from "./HouseholdForm";

/** Read-only household contacts with tap-to-call numbers. */
export default function ContactList({ contacts }: { contacts: HouseholdContact[] }) {
  return (
    <ul className="divide-y divide-neutral-100">
      {contacts.map((c, i) => (
        <li key={c.id ?? i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-neutral-900">
              {c.name}
              {c.isPrimary && contacts.length > 1 && (
                <Badge tone="accent" size="sm">
                  Primary
                </Badge>
              )}
            </p>
            {c.relationship && <p className="text-xs text-neutral-500">{c.relationship}</p>}
          </div>
          {c.phone ? (
            <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent-700 hover:underline md:min-h-0">
              <PhoneIcon className="h-4 w-4" /> {c.phone}
            </a>
          ) : (
            <span className="text-sm text-neutral-400">No phone</span>
          )}
        </li>
      ))}
    </ul>
  );
}
