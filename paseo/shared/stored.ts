import { z } from "zod";

/** What Paseo keeps on a session: free data under a key, which another version can have written. */
export type Metadata = Readonly<Record<string, unknown>>;

/** A list whose entries are read one by one: one that cannot be read leaves the others. */
export const listOf = <T extends z.ZodType>(entry: T) =>
  z.array(z.unknown()).transform((list): z.output<T>[] =>
    list.flatMap((one) => {
      const read = entry.safeParse(one);
      return read.success ? [read.data] : [];
    }),
  );

/** The same for the entries of a record. */
export const recordOf = <T extends z.ZodType>(entry: T) =>
  z.record(z.string(), z.unknown()).transform((stored): Record<string, z.output<T>> =>
    Object.fromEntries(
      Object.entries(stored).flatMap(([name, one]) => {
        const read = entry.safeParse(one);
        return read.success ? [[name, read.data] as const] : [];
      }),
    ),
  );

/** The fields that can be read, one by one, for an object whose fields are all optional. */
export function readFields<T extends z.ZodRawShape>(
  { shape }: z.ZodObject<T>,
  stored: unknown,
): Partial<z.output<z.ZodObject<T>>> {
  if (typeof stored !== "object" || stored === null) return {};
  const read = Object.entries(stored).flatMap(([name, value]) => {
    const field = shape[name] as z.ZodType | undefined;
    const { success, data } = field?.safeParse(value) ?? { success: false, data: undefined };
    return success ? [[name, data] as const] : [];
  });
  return Object.fromEntries(read) as Partial<z.output<z.ZodObject<T>>>;
}
