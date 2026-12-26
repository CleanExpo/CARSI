import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  CircleHelp,
  GraduationCap,
  Home,
  ListOrdered,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';

export type LearnerNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/** Primary learner IA. Pathway/team entries use {@link LearnerContextualNavBlock} (entitlement + explainers). */
/** Shown in the sidebar when the learner has an active individual yearly membership. */
export const LEARNER_NAV_MEMBER_HQ: LearnerNavItem = {
  href: '/dashboard/membership',
  label: 'Member HQ',
  icon: Sparkles,
};

export const LEARNER_NAV_PRIMARY: LearnerNavItem[] = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/dashboard/student', label: 'My Learning', icon: GraduationCap },
  { href: '/dashboard/courses', label: 'Course Catalogue', icon: BookOpen },
];

export const LEARNER_NAV_RECORDS: LearnerNavItem[] = [
  { href: '/dashboard/student/leaderboard', label: 'Achievements', icon: ListOrdered },
];

export const LEARNER_NAV_ACCOUNT: LearnerNavItem[] = [
  { href: '/dashboard/student/profile', label: 'Profile', icon: User },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/help', label: 'Help', icon: CircleHelp },
];

export const LEARNER_MOBILE_TABS: LearnerNavItem[] = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/dashboard/student', label: 'Learning', icon: GraduationCap },
  { href: '/dashboard/courses', label: 'Catalogue', icon: BookOpen },
];
