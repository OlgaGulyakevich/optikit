import { z } from 'zod';

/**
 * What a command reads: one path, folder or glob, or several. A shell expands an unquoted
 * `*.mp4` into many paths before optikit runs, so a single argument was not enough.
 */
export const inputSchema = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);

export type Input = z.infer<typeof inputSchema>;

/** The input as people typed it, for messages: several paths joined by spaces. */
export const describeInput = (input: Input): string => (typeof input === 'string' ? input : input.join(' '));
