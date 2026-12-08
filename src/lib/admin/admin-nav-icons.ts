import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  Library,
  LineChart,
  Mail,
  Megaphone,
  MessageCircleQuestion,
  NotebookPen,
  Percent,
  ReceiptText,
  Route,
  Send,
  UserCog,
  Users,
  UsersRound,
} from 'lucide-react';

import { FACILITY_COURSE_ADMIN_ID, type AdminNavItem } from '@/lib/admin/admin-nav';

/** Icons keyed by href — keeps lucide imports out of the data module. */
export const ADMIN_NAV_ICONS: Record<string, LucideIcon> = {
  '/admin': BarChart3,
  '/admin/users': Users,
  '/admin/courses': BookOpen,
  [`/admin/courses/${FACILITY_COURSE_ADMIN_ID}`]: Building2,
  '/ccw-training': GraduationCap,
  '/admin/discounts': Percent,
  '/admin/yearly-membership': BadgeCheck,
  '/admin/unfulfilled-payments': ReceiptText,
  '/admin/iicrc-cec': Send,
  '/admin/practical-assessments': ClipboardCheck,
  '/admin/contacts': Mail,
  '/admin/marketing': Megaphone,
  '/admin/business-coaching': Users,
  '/admin/coaching-chapters': UsersRound,
  '/admin/coaching-members': UserCog,
  '/admin/coaching-actions': ClipboardCheck,
  '/admin/coaching-learning-paths': Route,
  '/admin/coaching-monthly-review': NotebookPen,
  '/admin/coaching-questions': MessageCircleQuestion,
  '/admin/coaching-knowledge': Library,
  '/admin/coaching-accountability': LineChart,
  '/admin/ccw-roadshow': CalendarDays,
  '/admin/analytics': BarChart3,
  '/admin/retention': LineChart,
};

export function iconForAdminNavItem(item: AdminNavItem): LucideIcon {
  return ADMIN_NAV_ICONS[item.href] ?? BarChart3;
}