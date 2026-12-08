const TIME_ZONE = 'Europe/Zurich';

const dateTime = new Intl.DateTimeFormat('de-CH', { timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' });
const date = new Intl.DateTimeFormat('de-CH', { timeZone: TIME_ZONE, dateStyle: 'medium' });
const number = new Intl.NumberFormat('de-CH');

/** Speicherung in UTC, Anzeige in Europe/Zurich. */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => date.format(new Date(iso));
export const formatNumber = (value: number) => number.format(value);

const day = new Intl.DateTimeFormat('de-CH', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const dayShort = new Intl.DateTimeFormat('de-CH', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
/** Kalenderdatum (YYYY-MM-DD) ohne Zeitzonenverschiebung, z. B. «Mo., 07.12.2026». */
export const formatDay = (isoDate: string) => day.format(new Date(`${isoDate}T00:00:00Z`));
export const formatDayShort = (isoDate: string) => dayShort.format(new Date(`${isoDate}T00:00:00Z`));

export const AUDIT_LABELS: Record<string, string> = {
  'tenant.create': 'Mandant erstellt',
  'tenant.seed': 'Demodaten angelegt',
  'tenant.update': 'Mandant geändert',
  'module.enable': 'Modul aktiviert',
  'module.disable': 'Modul deaktiviert',
  'member.add': 'Mitglied hinzugefügt',
  'member.update': 'Mitglied geändert',
  'role.create': 'Rolle erstellt',
  'role.update': 'Rolle geändert',
  'role.delete': 'Rolle gelöscht',
  'contact.create': 'Kontakt erfasst',
  'contact.update': 'Kontakt geändert',
  'contact.delete': 'Kontakt gelöscht',
  'project.create': 'Projekt erfasst',
  'project.update': 'Projekt geändert',
  'project.delete': 'Projekt gelöscht',
  'asset.create': 'Anlage erfasst',
  'asset.update': 'Anlage geändert',
  'asset.delete': 'Anlage gelöscht',
  'maintenance.create': 'Auftrag erfasst',
  'maintenance.update': 'Auftrag geändert',
  'maintenance.status': 'Auftragsstatus geändert',
  'maintenance.delete': 'Auftrag gelöscht',
  'maintenance.export': 'Aufträge exportiert',
  'maintenance_plan.create': 'Wartungsplan erfasst',
  'maintenance_plan.update': 'Wartungsplan geändert',
  'maintenance_plan.delete': 'Wartungsplan gelöscht',
  'task.create': 'Aufgabe erfasst',
  'task.update': 'Aufgabe geändert',
  'task.status': 'Aufgabenstatus geändert',
  'task.delete': 'Aufgabe gelöscht',
  'time.create': 'Zeit erfasst',
  'time.update': 'Zeit geändert',
  'time.delete': 'Zeit gelöscht',
  'time.submit': 'Zeit eingereicht',
  'time.approve': 'Zeit freigegeben',
  'time.reject': 'Zeit zurückgewiesen',
  'time.export': 'Zeiten exportiert',
  'config.publish': 'Konfiguration veröffentlicht',
  'config.restore': 'Konfiguration zurückgesetzt',
  'asset.upload': 'Logo hochgeladen',
  'access.denied': 'Zugriff verweigert',
  'auth.login': 'Anmeldung',
};

export const TEMPLATE_LABELS: Record<string, string> = {
  energy: 'Energieversorgung',
  engineering: 'Ingenieurwesen',
  craft: 'Handwerk',
};
