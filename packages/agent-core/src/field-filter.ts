import { FieldSchema } from './types.js';

/**
 * Strips any fields not explicitly permitted for the given role BEFORE the prompt is built.
 * Unknown fields not in the schema are also dropped (fail-closed).
 */
export function filterFields<T extends Record<string, unknown>>(
  record: T,
  role: string,
  schema: FieldSchema<T>
): Partial<T> {
  const filtered: Partial<T> = {};
  for (const key of Object.keys(schema) as Array<keyof T>) {
    const rule = schema[key];
    if (rule && rule.allowedRoles.includes(role)) {
      if (key in record) {
        filtered[key] = record[key];
      }
    }
  }
  return filtered;
}

export function filterRecords<T extends Record<string, unknown>>(
  records: T[],
  role: string,
  schema: FieldSchema<T>
): Array<Partial<T>> {
  return records.map((r) => filterFields(r, role, schema));
}

