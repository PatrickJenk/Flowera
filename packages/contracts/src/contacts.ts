import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';

export const contactTypeSchema = z.enum(['person', 'company']);
export type ContactType = z.infer<typeof contactTypeSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const contactFields = {
  name: z.string().trim().min(1, 'Name ist erforderlich').max(160),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Ungültige E-Mail-Adresse')
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  phone: optionalText(40).refine((value) => value == null || /^[+0-9 ()/-]{5,40}$/.test(value), 'Ungültige Telefonnummer'),
  street: optionalText(160),
  postalCode: optionalText(12),
  city: optionalText(80),
  country: z.string().trim().length(2, 'Ländercode mit 2 Buchstaben').toUpperCase().default('CH'),
  notes: optionalText(2000),
  companyId: uuidSchema.nullable().optional(),
};

export const createContactSchema = z.object({ type: contactTypeSchema, ...contactFields });
export type CreateContactInput = z.input<typeof createContactSchema>;

/** Der Typ eines Kontakts ist nach dem Erstellen unveränderlich. */
export const updateContactSchema = z.object(contactFields).partial();
export type UpdateContactInput = z.input<typeof updateContactSchema>;

export const contactQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  type: contactTypeSchema.optional(),
  sort: z.enum(['name', '-name', 'createdAt', '-createdAt']).default('name'),
});
export type ContactQuery = z.infer<typeof contactQuerySchema>;

export interface Contact {
  id: string;
  type: ContactType;
  name: string;
  email: string | null;
  phone: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string;
  notes: string | null;
  company: { id: string; name: string } | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
