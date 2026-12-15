'use client'

import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  List,
  Plus,
  UserRound,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type ReactNode } from 'react'

import { AssignInstructorModal } from '@/components/admin/courses/assign-instructor-modal'
import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import {
  AddCurriculumCourseModal,
  EditPlacementModal,
  RemoveCurriculumCourseModal,
} from '@/components/admin/courses/curriculum-modals'
import { ProgramIcon, programDurationLabel } from '@/components/admin/courses/programs-landing'
import { Notice } from '@/components/shared/notice'
import { SearchInput } from '@/components/shared/search-input'
import type { CourseFormOptions } from '@/lib/admin/courses'
import { setProgramSemesterCount } from '@/lib/admin/curriculum-actions'
import {
  courseTypeLabel,
  CURRICULUM_COURSE_TYPES,
  groupCurriculumBySemester,
  MAX_CURRICULUM_SEMESTERS,
  semesterLabel,
  sumCredits,
  formatSemesterDates,
  type CalendarSemester,
  type CurriculumItem,
  type CurriculumProgramSummary,
} from '@/lib/admin/curriculum-shared'
import type { Course } from '@/types'

type Tab = 'curriculum' | 'list' | 'structure' | 'instructors'

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'curriculum', label: 'Curriculum', icon: <BookOpen aria-hidden /> },
  { id: 'list', label: 'Course List', icon: <List aria-hidden /> },
  { id: 'structure', label: 'Curriculum Structure', icon: <Layers aria-hidden /> },
  { id: 'instructors', label: 'Assign Instructors', icon: <UserRound aria-hidden /> },
]

const STATUS_LABEL = { active: 'Active', inactive: 'Inactive', archived: 'Archived' } as const

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function TypeBadge({ type }: { type: CurriculumItem['courseType'] }) {
  return <span className={`curriculum-type type-${type}`}>{courseTypeLabel(type)}</span>
}

function StatusPill({ status }: { status: CurriculumItem['courseStatus'] }) {
  return <span className={`curriculum-status status-${status}`}>{STATUS_LABEL[status]}</span>
}

type ModalState =
  | { kind: 'add'; semester: number }
  | { kind: 'edit'; item: CurriculumItem }
  | { kind: 'remove'; item: CurriculumItem }
  | { kind: 'master'; course: Course }
  | { kind: 'instructor'; course: Course }
  | null

export function ProgramCurriculum({
  program,
  items,
  catalog,
  calendar,
  courses,
  options,
}: {
  program: CurriculumProgramSummary
  items: CurriculumItem[]
  catalog: Array<{ id: string; code: string; title: string; credits: number | null }>
  calendar: CalendarSemester[]
  courses: Course[]
  options: CourseFormOptions
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('curriculum')
  const [modal, setModal] = useState<ModalState>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const { semesters, unplaced } = useMemo(
    () => groupCurriculumBySemester(items, program.semesterCount),
    [items, program.semesterCount],
  )
  const semesterCount = Math.max(semesters.length, 1)
  const [open, setOpen] = useState<number[]>(() => (semesters.length ? [semesters[0].number] : []))
  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])
  const calendarByNumber = useMemo(() => {
    const map = new Map<number, CalendarSemester[]>()
    for (const s of calendar) map.set(s.semesterNumber, [...(map.get(s.semesterNumber) ?? []), s])
    return map
  }, [calendar])

  // Curriculum semester N is Semester N in Academic Management → Semesters (any academic year).
  function scheduleText(n: number): string {
    const runs = calendarByNumber.get(n) ?? []
    if (!runs.length) return `Not scheduled — add Semester ${n} in Academic Management → Semesters`
    return runs
      .map((r) => {
        const dates = formatSemesterDates(r.startDate, r.endDate)
        const students = r.students ? ` · ${r.students} student${r.students === 1 ? '' : 's'}` : ''
        return `${r.academicYearName}${dates ? ` · ${dates}` : ''}${students}`
      })
      .join('  |  ')
  }

  function scheduleNote(n: number) {
    const runs = calendarByNumber.get(n) ?? []
    return (
      <span className={`curriculum-semester-when${runs.length ? '' : ' is-missing'}`}>
        {runs.length ? (
          scheduleText(n)
        ) : (
          <Link href="/admin/academics/semesters">Not scheduled — add Semester {n} in Academic Management</Link>
        )}
      </span>
    )
  }

  const [query, setQuery] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const listed = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...items]
      .filter((item) => {
        if (semesterFilter === 'none' ? item.semesterNumber != null : semesterFilter && String(item.semesterNumber) !== semesterFilter)
          return false
        if (typeFilter && item.courseType !== typeFilter) return false
        return !q || `${item.code} ${item.title} ${item.instructorName ?? ''}`.toLowerCase().includes(q)
      })
      .sort(
        (a, b) =>
          (a.semesterNumber ?? 99) - (b.semesterNumber ?? 99) || a.sortOrder - b.sortOrder || a.code.localeCompare(b.code),
      )
  }, [items, query, semesterFilter, typeFilter])

  // Assign within this program: the modal asks for the academic year + semester, and the
  // action updates that semester's offering (opened automatically from the curriculum).
  function withProgram(course: Course): Course {
    return { ...course, offeringId: undefined, programId: program.code, academicYearId: '', semesterId: '' }
  }

  function saved(message: string) {
    setModal(null)
    setNotice({ tone: 'success', text: message })
  }

  function toggle(n: number) {
    setOpen((current) => (current.includes(n) ? current.filter((x) => x !== n) : [...current, n]))
  }

  function changeSemesterCount(next: number) {
    const fd = new FormData()
    fd.set('programId', program.id)
    fd.set('semesterCount', String(next))
    setNotice(null)
    startTransition(async () => {
      const result = await setProgramSemesterCount(fd)
      setNotice({ tone: result.ok ? 'success' : 'error', text: result.message })
      if (result.ok) router.refresh()
    })
  }

  function rowActions(item: CurriculumItem) {
    return (
      <div className="curriculum-row-actions">
        <Link className="text-link" href={`/admin/courses/${encodeURIComponent(item.code)}`}>
          View
        </Link>
        <button className="text-link" type="button" onClick={() => setModal({ kind: 'edit', item })}>
          Edit
        </button>
        <span className="course-more-wrap">
          <button
            className="icon-button table-more"
            type="button"
            aria-label={`More actions for ${item.code}`}
            aria-expanded={menuId === item.id}
            onClick={() => setMenuId(menuId === item.id ? null : item.id)}
          >
            •••
          </button>
          {menuId === item.id ? (
            <div className="course-more-menu" role="menu">
              {courseById.get(item.courseId) ? (
                <button
                  type="button"
                  role="menuitem"
                  className="text-link"
                  onClick={() => {
                    setMenuId(null)
                    setModal({ kind: 'instructor', course: withProgram(courseById.get(item.courseId)!) })
                  }}
                >
                  Assign instructor
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                className="text-link danger-text"
                onClick={() => {
                  setMenuId(null)
                  setModal({ kind: 'remove', item })
                }}
              >
                Remove from program
              </button>
            </div>
          ) : null}
        </span>
      </div>
    )
  }

  function courseTable({ rows, showSemester, total }: { rows: CurriculumItem[]; showSemester?: boolean; total?: string }) {
    return (
      <div className="curriculum-table-wrap">
        <table className="curriculum-table">
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Course Code</th>
              <th>Course Title</th>
              {showSemester ? <th>Semester</th> : null}
              <th className="center">Credit Hours</th>
              <th>Course Type</th>
              <th>Instructor</th>
              <th>Status</th>
              <th className="actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, index) => (
              <tr key={item.id}>
                <td className="num">{index + 1}</td>
                <td className="code">{item.code}</td>
                <td>
                  {item.title}
                  {!item.isRequired ? <small className="curriculum-optional">Optional</small> : null}
                </td>
                {showSemester ? (
                  <td>{item.semesterNumber ? semesterLabel(item.semesterNumber) : 'Not placed'}</td>
                ) : null}
                <td className="center">{item.credits ?? '—'}</td>
                <td>
                  <TypeBadge type={item.courseType} />
                </td>
                <td>{item.instructorName || '—'}</td>
                <td>
                  <StatusPill status={item.courseStatus} />
                </td>
                <td className="actions">
                  {rowActions(item)}
                </td>
              </tr>
            ))}
          </tbody>
          {total ? (
            <tfoot>
              <tr>
                <td colSpan={showSemester ? 9 : 8}>
                  <span>{total}</span>
                  <strong>{fmt(sumCredits(rows))} Credits</strong>
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    )
  }

  const programHref = `/admin/academics/programs/${encodeURIComponent(program.code)}`

  return (
    <section className="dashboard-content courses-management-page curriculum-page">
      <nav className="curriculum-breadcrumb" aria-label="Breadcrumb">
        <Link href="/admin/courses">Academic Programs</Link>
        <ChevronRight aria-hidden />
        <span>{program.name}</span>
        <ChevronRight aria-hidden />
        <span aria-current="page">Curriculum</span>
      </nav>

      <header className="curriculum-header">
        <Link className="curriculum-back" href="/admin/courses" aria-label="Back to academic programs">
          <ArrowLeft aria-hidden />
        </Link>
        <div>
          <h1>{program.name} – Curriculum</h1>
          <p>Manage the program curriculum, semesters and courses.</p>
        </div>
        <div className="curriculum-header-actions">
          <Link className="outline-button" href={programHref}>
            Program Details
          </Link>
          <button
            className="button"
            type="button"
            onClick={() => {
              setNotice(null)
              setModal({ kind: 'add', semester: open[0] ?? 1 })
            }}
          >
            <Plus aria-hidden /> Add Course
          </button>
        </div>
      </header>

      <div className="curriculum-program-card summary">
        <div className="curriculum-program-main">
          <span className={`curriculum-program-icon type-${program.programType}`}>
            <ProgramIcon type={program.programType} />
          </span>
          <div>
            <h3>{program.name}</h3>
            <span className="curriculum-program-code">Code: {program.code}</span>
            <span className={`curriculum-level-badge type-${program.programType}`}>{program.programTypeLabel}</span>
          </div>
        </div>
        <dl className="curriculum-program-facts">
          <div>
            <dt>Faculty</dt>
            <dd className="is-strong">{program.facultyName || '—'}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd className="is-strong">{program.departmentName || '—'}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{programDurationLabel(program)}</dd>
          </div>
          <div>
            <dt>Total Courses</dt>
            <dd className="is-number">{program.courseCount}</dd>
          </div>
          <div>
            <dt>Total Credits</dt>
            <dd className="is-number">{fmt(program.totalCredits)}</dd>
          </div>
        </dl>
        <span className={`curriculum-status big status-${program.status}`}>{STATUS_LABEL[program.status]}</span>
      </div>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <div className="curriculum-tabs" role="tablist" aria-label="Curriculum views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'is-selected' : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'curriculum' ? (
        <div role="tabpanel" aria-label="Program curriculum">
          <div className="curriculum-panel-heading">
            <div>
              <h2>Program Curriculum</h2>
              <p>Courses organized by semester. Expand a semester to view and manage its courses.</p>
            </div>
            <div className="curriculum-panel-actions">
              <button className="outline-button" type="button" onClick={() => setOpen(semesters.map((s) => s.number))}>
                <ChevronsUpDown aria-hidden /> Expand All
              </button>
              <button className="outline-button" type="button" onClick={() => setOpen([])}>
                <ChevronsDownUp aria-hidden /> Collapse All
              </button>
            </div>
          </div>

          {!semesters.length ? (
            <div className="managed-student-empty">
              <CalendarDays />
              <h2>No semesters yet</h2>
              <p>Set how many semesters this program has, then add its courses.</p>
              <button className="button" type="button" disabled={pending} onClick={() => changeSemesterCount(1)}>
                + Add first semester
              </button>
            </div>
          ) : (
            <div className="curriculum-accordion">
              {semesters.map((semester) => {
                const isOpen = open.includes(semester.number)
                return (
                  <section key={semester.number} className={`curriculum-semester${isOpen ? ' is-open' : ''}`}>
                    <div className="curriculum-semester-head">
                      <button
                        type="button"
                        className="curriculum-semester-toggle"
                        aria-expanded={isOpen}
                        onClick={() => toggle(semester.number)}
                      >
                        {isOpen ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
                        <CalendarDays aria-hidden />
                        <strong>{semester.label}</strong>
                      </button>
                      {scheduleNote(semester.number)}
                      <span className="curriculum-chip blue">
                        {semester.courseCount} Course{semester.courseCount === 1 ? '' : 's'}
                      </span>
                      <span className="curriculum-chip orange">{fmt(semester.credits)} Credits</span>
                      <button
                        type="button"
                        className="outline-button small"
                        onClick={() => {
                          setNotice(null)
                          setModal({ kind: 'add', semester: semester.number })
                        }}
                      >
                        <Plus aria-hidden /> Add Course
                      </button>
                    </div>
                    {isOpen ? (
                      semester.items.length ? (
                        courseTable({ rows: semester.items, total: `${semester.label} Total` })
                      ) : (
                        <p className="curriculum-empty-semester">
                          No courses in {semester.label} yet.{' '}
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => setModal({ kind: 'add', semester: semester.number })}
                          >
                            Add one
                          </button>
                        </p>
                      )
                    ) : null}
                  </section>
                )
              })}
              {unplaced.length ? (
                <section className="curriculum-semester is-open unplaced">
                  <div className="curriculum-semester-head">
                    <span className="curriculum-semester-toggle">
                      <strong>Not placed in a semester</strong>
                    </span>
                    <span className="curriculum-chip blue">{unplaced.length} Courses</span>
                    <span className="curriculum-chip orange">{fmt(sumCredits(unplaced))} Credits</span>
                  </div>
                  {courseTable({ rows: unplaced })}
                </section>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'list' ? (
        <div role="tabpanel" aria-label="Course list">
          <div className="curriculum-panel-heading">
            <div>
              <h2>Course List</h2>
              <p>Every course in this program in one list.</p>
            </div>
          </div>
          <div className="admin-student-filters curriculum-filters compact">
            <SearchInput value={query} onChange={setQuery} placeholder="Search code, title or instructor" label="Search courses" />
            <select value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)} aria-label="Filter by semester">
              <option value="">All Semesters</option>
              {semesters.map((s) => (
                <option key={s.number} value={String(s.number)}>
                  {s.label}
                </option>
              ))}
              {unplaced.length ? <option value="none">Not placed</option> : null}
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by course type">
              <option value="">All Types</option>
              {CURRICULUM_COURSE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          {listed.length ? (
            courseTable({ rows: listed, showSemester: true, total: `${listed.length} of ${items.length} courses` })
          ) : (
            <p className="curriculum-empty-semester">No courses match.</p>
          )}
        </div>
      ) : null}

      {tab === 'structure' ? (
        <div role="tabpanel" aria-label="Curriculum structure">
          <div className="curriculum-panel-heading">
            <div>
              <h2>Curriculum Structure</h2>
              <p>
                {semesters.length} semesters · {program.courseCount} courses · {fmt(program.totalCredits)} credit hours
              </p>
            </div>
            <div className="curriculum-panel-actions">
              <button
                className="outline-button"
                type="button"
                disabled={pending || semesterCount <= 1}
                onClick={() => changeSemesterCount(semesters.length - 1)}
              >
                Remove last semester
              </button>
              <button
                className="outline-button"
                type="button"
                disabled={pending || semesters.length >= MAX_CURRICULUM_SEMESTERS}
                onClick={() => changeSemesterCount(semesters.length + 1)}
              >
                <Plus aria-hidden /> Add semester
              </button>
            </div>
          </div>
          <div className="curriculum-structure-grid">
            {semesters.map((s) => (
              <button
                key={s.number}
                type="button"
                className="curriculum-structure-card"
                onClick={() => {
                  setTab('curriculum')
                  setOpen([s.number])
                }}
              >
                <span className="curriculum-structure-label">
                  <CalendarDays aria-hidden /> {s.label}
                </span>
                <strong>{fmt(s.credits)}</strong>
                <small>credit hours</small>
                <span className="curriculum-structure-meta">
                  {s.courseCount} course{s.courseCount === 1 ? '' : 's'}
                  {s.practicalCount ? ` · ${s.practicalCount} practical` : ''}
                </span>
                <span className="curriculum-structure-when">{scheduleText(s.number)}</span>
                <span
                  className="curriculum-structure-bar"
                  style={{
                    width: `${program.totalCredits ? Math.max(4, (s.credits / program.totalCredits) * 100) : 0}%`,
                  }}
                />
              </button>
            ))}
          </div>
          {unplaced.length ? (
            <Notice tone="error">
              {unplaced.length} course{unplaced.length === 1 ? ' is' : 's are'} not placed in a semester:{' '}
              {unplaced.map((u) => u.code).join(', ')}. Use Edit to place them.
            </Notice>
          ) : null}
        </div>
      ) : null}

      {tab === 'instructors' ? (
        <div role="tabpanel" aria-label="Assign instructors">
          <div className="curriculum-panel-heading">
            <div>
              <h2>Assign Instructors</h2>
              <p>
                {items.filter((i) => i.instructorName).length} of {items.length} courses have an instructor for this
                program.
              </p>
            </div>
          </div>
          <div className="curriculum-table-wrap">
            <table className="curriculum-table">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Course Title</th>
                  <th>Semester</th>
                  <th>Instructor</th>
                  <th className="actions">Action</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((item) => {
                  const course = courseById.get(item.courseId)
                  return (
                    <tr key={item.id}>
                      <td className="code">{item.code}</td>
                      <td>{item.title}</td>
                      <td>{item.semesterNumber ? semesterLabel(item.semesterNumber) : 'Not placed'}</td>
                      <td>{item.instructorName || <span className="curriculum-muted">Not assigned</span>}</td>
                      <td className="actions">
                        <button
                          className="outline-button small"
                          type="button"
                          disabled={!course}
                          onClick={() => course && setModal({ kind: 'instructor', course: withProgram(course) })}
                        >
                          {item.instructorName ? 'Change' : 'Assign'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {modal?.kind === 'add' ? (
        <AddCurriculumCourseModal
          programId={program.id}
          programName={program.name}
          semesterCount={semesterCount}
          initialSemester={modal.semester}
          catalog={catalog}
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      ) : null}
      {modal?.kind === 'edit' ? (
        <EditPlacementModal
          item={modal.item}
          semesterCount={semesterCount}
          onEditMaster={
            courseById.get(modal.item.courseId)
              ? () => setModal({ kind: 'master', course: courseById.get(modal.item.courseId)! })
              : null
          }
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      ) : null}
      {modal?.kind === 'remove' ? (
        <RemoveCurriculumCourseModal
          item={modal.item}
          programName={program.name}
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      ) : null}
      {modal?.kind === 'master' ? (
        <CourseFormModal
          course={modal.course}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(result) => saved(result.message)}
        />
      ) : null}
      {modal?.kind === 'instructor' ? (
        <AssignInstructorModal
          course={modal.course}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(result) => saved(result.message)}
        />
      ) : null}
    </section>
  )
}
