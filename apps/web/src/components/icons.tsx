import { Building2, ClipboardList, Contact, LayoutDashboard, Puzzle, ShieldCheck, Users, type LucideIcon } from 'lucide-react';

/** Zuordnung der Icon-Namen aus den Modul-Manifesten. */
export const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  contact: Contact,
  users: Users,
  roles: ShieldCheck,
  audit: ClipboardList,
  tenants: Building2,
  modules: Puzzle,
};
