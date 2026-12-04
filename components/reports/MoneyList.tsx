import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";

export type MoneyItem = { description: string; amount: string };

type Props = {
  id: string;
  title: string;
  /** Used in labels, e.g. "expense" → "Add expense". */
  noun: string;
  hint?: string;
  placeholder: string;
  items: MoneyItem[];
  error?: string;
  onChange: (items: MoneyItem[]) => void;
};

export default function MoneyList({ id, title, noun, hint, placeholder, items, error, onChange }: Props) {
  const label = noun.charAt(0).toUpperCase() + noun.slice(1);
  const update = (i: number, change: Partial<MoneyItem>) => onChange(items.map((item, j) => (j === i ? { ...item, ...change } : item)));

  return (
    <div id={id} role="group" aria-label={title} className="mt-5">
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}
      <div className="mt-2 space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-start gap-2">
            <Input
              aria-label={`${label} ${i + 1} description`}
              placeholder={placeholder}
              maxLength={120}
              value={item.description}
              onChange={(e) => update(i, { description: e.target.value })}
            />
            <Input
              aria-label={`${label} ${i + 1} amount`}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="₦"
              wrapperClassName="!w-28 shrink-0 sm:!w-40"
              value={item.amount}
              onChange={(e) => update(i, { amount: e.target.value })}
            />
            <button
              type="button"
              aria-label={`Remove ${noun} ${i + 1}`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 md:h-9"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      {error && (
        <p className="mt-1 text-xs text-danger-500" role="alert">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className={items.length ? "mt-2" : ""}
        leftIcon={<PlusIcon className="h-4 w-4" />}
        onClick={() => onChange([...items, { description: "", amount: "" }])}
      >
        Add {noun}
      </Button>
    </div>
  );
}
