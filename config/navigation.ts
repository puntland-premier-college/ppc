import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  UserRound,
  Users,
  Video,
  Wallet,
} from 'lucide-react'


export type Portal = 'student' | 'instructor' | 'admin'

export interface NavItem {
  label: string
  icon: LucideIcon
  /** Items without an href are placeholders for sections that are not built yet. */
  href?: string
  /** Server action triggered instead of navigation (e.g. sign out). */
  action?: "signOut"
  /** Nested items for expandable sidebar groups (admin Academic Management). */
  children?: NavItem[]
}

export interface PortalNavigation {
  label: string
  root: string
  main: NavItem[]
  footer: NavItem[]
}

export const portalNavigation: Record<Portal, PortalNavigation> = {
  student: {
    label: 'My learning',
    root: '/student',
    main: [
      { label: 'Overview', icon: LayoutDashboard, href: '/student' },
      { label: 'My programs', icon: BookOpen, href: '/student/programs' },
      { label: 'My courses', icon: BookOpen, href: '/student/courses' },
      { label: 'Assignments', icon: ClipboardCheck, href: '/student/assignments' },
      { label: 'Exams', icon: ClipboardCheck, href: '/student/exams' },
      { label: 'Calendar', icon: CalendarDays, href: '/student/calendar' },
      { label: 'Results', icon: Check, href: '/student/results' },
      { label: 'Finance', icon: Wallet, href: '/student/finance' },
      { label: 'Profile', icon: UserRound, href: '/student/profile' },
    ],
    footer: [
      { label: 'Logout', icon: LogOut, action: 'signOut' },
      { label: 'Back to website', icon: ArrowRight, href: '/' },
    ],
  },
  instructor: {
    label: 'Instructor portal',
    root: '/instructor',
    main: [
      { label: 'Overview', icon: LayoutDashboard, href: '/instructor' },
      { label: 'My courses', icon: BookOpen, href: '/instructor/courses' },
      { label: 'Assignments', icon: ClipboardCheck, href: '/instructor/assignments' },
      { label: 'Exams', icon: ClipboardCheck, href: '/instructor/exams' },
      { label: 'Live classes', icon: Video, href: '/instructor/live-classes' },
      { label: 'Students', icon: Users, href: '/instructor/students' },
      { label: 'Profile', icon: UserRound, href: '/instructor/profile' },
    ],
    footer: [
      { label: 'Settings', icon: Settings },
      { label: 'Logout', icon: LogOut, action: 'signOut' },
      { label: 'Student portal', icon: ArrowRight, href: '/student' },
    ],
  },
  admin: {
    label: 'Admin portal',
    root: '/admin',
    main: [
      { label: 'Overview', icon: LayoutDashboard, href: '/admin' },
      { label: 'Students', icon: Users, href: '/admin/students' },
      { label: 'Instructors', icon: UserRound, href: '/admin/instructors' },
      {
        label: 'Academic Management',
        icon: CalendarDays,
        children: [
          { label: 'Faculties', icon: GraduationCap, href: '/admin/academics/faculties' },
          { label: 'Departments', icon: BookOpen, href: '/admin/academics/departments' },
          { label: 'Programs', icon: GraduationCap, href: '/admin/academics/programs' },
          { label: 'Academic Years', icon: CalendarDays, href: '/admin/academics/academic-years' },
          { label: 'Semesters', icon: BookOpen, href: '/admin/academic/semesters' },
        ],
      },
      { label: 'Courses', icon: BookOpen, href: '/admin/courses' },
      { label: 'Enrollment', icon: ClipboardCheck, href: '/admin/enrollments' },
      { label: 'Exams & Results', icon: ClipboardCheck, href: '/admin/exams' },
      { label: 'Finance', icon: Wallet, href: '/admin/finance/fees' },
      { label: 'Certificates', icon: GraduationCap },
      { label: 'Reports', icon: BarChart3, href: '/admin/reports' },
    ],
    footer: [
      { label: 'Settings', icon: Settings },
      { label: 'Profile', icon: UserRound },
      { label: 'Logout', icon: LogOut, action: 'signOut' },
    ],
  },
}

export function isNavItemActive(pathname: string, href: string, root: string) {
  if (href === root) return pathname === root
  if (href === '/admin/finance/fees') return pathname.startsWith('/admin/finance')
  if (href === '/admin/academics/programs') {
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`) ||
      pathname === '/admin/programs' ||
      pathname.startsWith('/admin/programs/')
    )
  }
  if (href === '/admin/academics/academic-years') {
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`) ||
      pathname.startsWith('/admin/academic/years')
    )
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function isNavGroupActive(pathname: string, item: NavItem, root: string) {
  if (item.href && isNavItemActive(pathname, item.href, root)) return true
  return (item.children ?? []).some(
    (child) => child.href && isNavItemActive(pathname, child.href, root),
  )
}
