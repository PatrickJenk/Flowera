import { z } from 'zod';

/** Einheitliches Fehlerformat aller API Antworten. */
export interface ApiError {
  code: string;
  message: string;
  requestId?: string;
  fields?: Record<string, string>;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const uuidSchema = z.uuid({ message: 'Ungültige ID' });

/** Kurzname eines Mandanten, wird in URLs verwendet. */
export const slugSchema = z
  .string()
  .trim()
  .min(3, 'Mindestens 3 Zeichen')
  .max(40, 'Höchstens 40 Zeichen')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Nur Kleinbuchstaben, Ziffern und Bindestriche');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ message: 'Ungültige E-Mail-Adresse' }));

export const displayNameSchema = z.string().trim().min(2, 'Mindestens 2 Zeichen').max(120);

function channel(hex: string, offset: number): number {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG Kontrastverhältnis einer Farbe gegenüber Weiss. */
export function contrastWithWhite(hex: string): number {
  const luminance = 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
  return 1.05 / (luminance + 0.05);
}

/** Markenfarbe; muss mit weisser Schrift WCAG AA (4.5:1) erfüllen. */
export const brandColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Farbe im Format #RRGGBB')
  .transform((value) => value.toUpperCase())
  .refine((value) => contrastWithWhite(value) >= 4.5, {
    message: 'Zu wenig Kontrast zu weisser Schrift (mindestens 4.5:1)',
  });
