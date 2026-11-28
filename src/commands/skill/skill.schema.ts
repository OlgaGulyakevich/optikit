import { z } from 'zod';

/** Validated config for the `skill` command (argv boundary → SkillConfig). */
export const skillSchema = z.object({
  /** The skill to print; omitted, the skills are listed. */
  name: z.string().min(1).optional(),
  /** The agent's folder of skills to put thin skills into. */
  install: z.string().min(1).optional(),
});

export type SkillConfig = z.infer<typeof skillSchema>;
