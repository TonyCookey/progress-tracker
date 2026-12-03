"use client";

import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import Button from "./Button";
import Card from "./Card";
import LinkButton from "./LinkButton";

/** Full-page state when a record can't be shown (missing, not theirs, or a failed request). */
export default function LoadFailed({ message, backHref, backLabel, onRetry }: { message: string; backHref: string; backLabel: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto max-w-xl p-4 md:p-8">
      <Card className="text-center">
        <p className="text-sm text-neutral-600">{message}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <LinkButton href={backHref} variant="secondary" leftIcon={<ArrowLeftIcon className="h-4 w-4" />}>
            {backLabel}
          </LinkButton>
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
        </div>
      </Card>
    </div>
  );
}
