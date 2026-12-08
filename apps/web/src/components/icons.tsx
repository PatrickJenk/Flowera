import {
  Building2,
  Cable,
  ClipboardList,
  Clock,
  Contact,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Puzzle,
  ShieldCheck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/** Zuordnung der Icon-Namen aus den Modul-Manifesten. */
export const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  contact: Contact,
  projects: FolderKanban,
  time: Clock,
  assets: Cable,
  maintenance: Wrench,
  tasks: ListChecks,
  users: Users,
  roles: ShieldCheck,
  audit: ClipboardList,
  tenants: Building2,
  modules: Puzzle,
};
