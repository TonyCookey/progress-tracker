/** A name without leading, trailing or doubled spaces, for showing and sorting. */
export const sortName = (name: string | null | undefined) => (name ?? "").trim().replace(/\s+/g, " ");
