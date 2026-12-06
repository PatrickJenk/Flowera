import { applyDecorators, BadRequestException, type PipeTransform } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import { z, type ZodType } from 'zod';

export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Validiert Body oder Query mit einem gemeinsamen Zod Contract. */
export class ZodPipe<T extends ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Eingaben ungültig', fields: zodFieldErrors(result.error) });
    }
    return result.data;
  }
}

type JsonSchema = Record<string, unknown>;
const toSchema = (schema: ZodType): JsonSchema => z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as JsonSchema;

export const ZodBody = (schema: ZodType) => applyDecorators(ApiBody({ schema: toSchema(schema) }));

export function ZodQuery(schema: z.ZodObject) {
  const json = toSchema(schema) as { properties?: Record<string, JsonSchema>; required?: string[] };
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([name, property]) =>
      ApiQuery({ name, required: json.required?.includes(name) ?? false, schema: property }),
    ),
  );
}

export const UuidPipe = new ZodPipe(z.uuid({ message: 'Ungültige ID' }));
