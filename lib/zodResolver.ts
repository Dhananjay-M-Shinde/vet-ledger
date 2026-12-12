import type { FieldError, FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * Lightweight React Hook Form resolver for Zod v4 without needing @hookform/resolvers.
 */
export function zodResolver<TFieldValues extends FieldValues>(
  schema: ZodType<TFieldValues>
): Resolver<TFieldValues> {
  return (values) => {
    const result = schema.safeParse(values);
    if (result.success) {
      return {
        values: result.data,
        errors: {},
      };
    }

    const errors: FieldErrors<TFieldValues> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0];
      if (key === undefined) {
        continue;
      }
      const fieldName = String(key) as keyof TFieldValues;
      if (!errors[fieldName]) {
        const fieldError: FieldError = {
          type: issue.code,
          message: issue.message,
        };
        errors[fieldName] = fieldError as FieldErrors<TFieldValues>[keyof TFieldValues];
      }
    }

    return {
      values: {},
      errors,
    };
  };
}
