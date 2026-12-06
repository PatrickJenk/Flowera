import type { Response } from 'express';

/**
 * Liefert eine gespeicherte Bilddatei aus. Strikte Header verhindern, dass Browser
 * den Inhalt anders interpretieren oder als Dokument mit Skripten ausführen.
 */
export function sendAsset(res: Response, asset: { contentType: string; data: Uint8Array }): void {
  res.setHeader('Content-Type', asset.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.end(Buffer.from(asset.data));
}
