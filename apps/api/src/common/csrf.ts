import type { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF Schutz für Cookie-Sessions: Zustandsändernde Anfragen müssen vom
 * konfigurierten Web-Origin stammen. Ergänzt SameSite=Lax Cookies.
 */
export function csrfOriginCheck(webOrigin: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.header('origin');
    const fetchSite = req.header('sec-fetch-site');
    if (origin === webOrigin || (!origin && fetchSite === 'same-origin')) return next();
    res.status(403).json({ code: 'CSRF_REJECTED', message: 'Anfrage von unzulässiger Herkunft', requestId: req.flowera?.requestId });
  };
}
