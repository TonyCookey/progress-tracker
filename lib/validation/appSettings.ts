import { z } from "zod";

export const accessSettingsSchema = z
  .object({
    crossBaseReads: z.boolean(),
  })
  .strict();
