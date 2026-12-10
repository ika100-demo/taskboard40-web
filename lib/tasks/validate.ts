export const TITLE_MAX = 200;
export const TITLE_REQUIRED = "Enter a title.";
export const TITLE_TOO_LONG = "The title can be at most 200 characters.";

export type FieldErrors = Partial<Record<"title" | "due_date", string>>;

export function validateTask(fields: {
  title?: unknown;
  due_date?: unknown;
}): FieldErrors {
  const { title } = fields;
  if (typeof title !== "string" || title.trim() === "") {
    return { title: TITLE_REQUIRED };
  }
  if ([...title].length > TITLE_MAX) {
    return { title: TITLE_TOO_LONG };
  }
  return {};
}
