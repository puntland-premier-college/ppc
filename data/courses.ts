import type { ContentPreviewModule, Course, CourseModule, CourseProgress, TeachingCourse } from '@/types'

export const courses: Course[] = [
  {
    id: 'mock-course-cs101',
    code: 'CS101',
    name: 'Programming Fundamentals',
    programId: 'BCS',
    instructorId: 'INS-2026-001',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S1',
    placement: 'Year 1 — Semester 1',
    department: 'Computer Science',
    students: 32,
    lessons: 12,
    assignments: 4,
    liveClasses: 3,
    progress: 72,
    status: 'Active',
  },
  {
    id: 'mock-course-bus102',
    code: 'BUS102',
    name: 'Business Communication',
    programId: 'BBA',
    instructorId: 'INS-2026-014',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S1',
    placement: 'Year 1 — Semester 1',
    department: 'Business',
    students: 28,
    lessons: 10,
    assignments: 3,
    liveClasses: 2,
    progress: 84,
    status: 'Active',
  },
  {
    id: 'mock-course-acc101',
    code: 'ACC101',
    name: 'Introduction to Accounting',
    programId: 'DBA',
    instructorId: 'INS-2026-022',
    academicYearId: 'DBA-Y1',
    semesterId: 'DBA-Y1-S1',
    placement: 'Year 1 — Semester 1',
    department: 'Accounting',
    students: 18,
    lessons: 8,
    assignments: 2,
    liveClasses: 1,
    progress: 61,
    status: 'Draft',
  },
  {
    id: 'mock-course-eng101',
    code: 'ENG101',
    name: 'Academic English',
    programId: 'GDS',
    instructorId: '',
    academicYearId: '',
    semesterId: '',
    placement: 'Module 1',
    department: 'Languages',
    students: 0,
    lessons: 5,
    assignments: 1,
    liveClasses: 0,
    progress: 0,
    status: 'Archived',
  },
  {
    id: 'mock-course-mkt201',
    code: 'MKT201',
    name: 'Marketing Principles',
    programId: 'BBA',
    instructorId: 'INS-2026-014',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S2',
    placement: 'Year 1 — Semester 2',
    department: 'Business',
    students: 46,
    lessons: 14,
    assignments: 7,
    liveClasses: 2,
    progress: 47,
    status: 'Active',
  },
]

/** Courses taught by the signed-in instructor (INS-2026-001 and related demo set). */
export const teachingCourses: TeachingCourse[] = [
  {
    id: 'mock-course-cs101',
    code: 'CS101',
    name: 'Programming Fundamentals',
    programId: 'BCS',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S1',
    placement: 'Year 1 — Semester 1',
    students: 42,
    lessons: 18,
    assignments: 6,
    completion: 82,
    status: 'Active',
    updated: '28 Sep 2026',
    accent: 'navy',
  },
  {
    id: 'mock-course-acc101',
    code: 'ACC101',
    name: 'Introduction to Accounting',
    programId: 'DBA',
    academicYearId: 'DBA-Y1',
    semesterId: 'DBA-Y1-S1',
    placement: 'Year 1 — Semester 1',
    students: 58,
    lessons: 16,
    assignments: 5,
    completion: 68,
    status: 'Active',
    updated: '26 Sep 2026',
    accent: 'orange',
  },
  {
    id: 'mock-course-bus102',
    code: 'BUS102',
    name: 'Business Communication',
    programId: 'BBA',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S1',
    placement: 'Year 1 — Semester 1',
    students: 51,
    lessons: 12,
    assignments: 4,
    completion: 91,
    status: 'Active',
    updated: '24 Sep 2026',
    accent: 'gold',
  },
  {
    id: 'mock-course-mkt201',
    code: 'MKT201',
    name: 'Marketing Principles',
    programId: 'BBA',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S2',
    placement: 'Year 1 — Semester 2',
    students: 46,
    lessons: 14,
    assignments: 7,
    completion: 47,
    status: 'Draft',
    updated: '20 Sep 2026',
    accent: 'blue',
  },
]

const cs101Modules: CourseModule[] = [
  {
    id: 'CS101-M1',
    courseCode: 'CS101',
    number: 1,
    title: 'Introduction to Programming',
    lessons: [
      { id: 'CS101-M1-L1', title: 'What is Programming?', type: 'Video', duration: '12 min', status: 'Published', updated: '28 Sep 2026' },
      { id: 'CS101-M1-L2', title: 'Programming Concepts', type: 'PDF', duration: '18 min', status: 'Published', updated: '27 Sep 2026' },
      { id: 'CS101-M1-L3', title: 'Module 1 Quiz', type: 'Quiz', duration: '15 min', status: 'Draft', updated: '25 Sep 2026' },
    ],
  },
  {
    id: 'CS101-M2',
    courseCode: 'CS101',
    number: 2,
    title: 'Variables and Data Types',
    lessons: [
      {
        id: 'CS101-M2-L1',
        title: 'Understanding Variables',
        type: 'Written Lesson',
        duration: '20 min',
        status: 'Published',
        updated: '24 Sep 2026',
      },
      { id: 'CS101-M2-L2', title: 'Data Types in Practice', type: 'Video', duration: '16 min', status: 'Published', updated: '23 Sep 2026' },
      { id: 'CS101-M2-L3', title: 'Variables Assignment', type: 'Assignment', duration: '30 min', status: 'Draft', updated: '21 Sep 2026' },
    ],
  },
  {
    id: 'CS101-M3',
    courseCode: 'CS101',
    number: 3,
    title: 'Control Flow',
    lessons: [
      { id: 'CS101-M3-L1', title: 'Conditional Statements', type: 'Video', duration: '14 min', status: 'Published', updated: '18 Sep 2026' },
      { id: 'CS101-M3-L2', title: 'Loops and Iteration', type: 'PDF', duration: '22 min', status: 'Published', updated: '17 Sep 2026' },
    ],
  },
  {
    id: 'CS101-M4',
    courseCode: 'CS101',
    number: 4,
    title: 'Functions',
    lessons: [
      {
        id: 'CS101-M4-L1',
        title: 'Writing Reusable Functions',
        type: 'Written Lesson',
        duration: '25 min',
        status: 'Draft',
        updated: '14 Sep 2026',
      },
    ],
  },
  { id: 'CS101-M5', courseCode: 'CS101', number: 5, title: 'Final Review', lessons: [] },
]

const bus102Modules: CourseModule[] = [
  {
    id: 'BUS102-M1',
    courseCode: 'BUS102',
    number: 1,
    title: 'Communication Foundations',
    lessons: [
      { id: 'BUS102-M1-L1', title: 'Workplace Communication', type: 'Video', duration: '15 min', status: 'Published', updated: '22 Sep 2026' },
      { id: 'BUS102-M1-L2', title: 'Audience Analysis', type: 'PDF', duration: '12 min', status: 'Published', updated: '21 Sep 2026' },
    ],
  },
  {
    id: 'BUS102-M2',
    courseCode: 'BUS102',
    number: 2,
    title: 'Business Writing',
    lessons: [
      { id: 'BUS102-M2-L1', title: 'Emails and Memos', type: 'Written Lesson', duration: '18 min', status: 'Published', updated: '19 Sep 2026' },
      { id: 'BUS102-M2-L2', title: 'Business Case Writing', type: 'Assignment', duration: '40 min', status: 'Published', updated: '18 Sep 2026' },
    ],
  },
  {
    id: 'BUS102-M3',
    courseCode: 'BUS102',
    number: 3,
    title: 'Presentations',
    lessons: [
      { id: 'BUS102-M3-L1', title: 'Presentation Structure', type: 'Video', duration: '16 min', status: 'Published', updated: '16 Sep 2026' },
      { id: 'BUS102-M3-L2', title: 'Delivery Practice', type: 'Quiz', duration: '20 min', status: 'Draft', updated: '15 Sep 2026' },
    ],
  },
]

const acc101Modules: CourseModule[] = [
  {
    id: 'ACC101-M1',
    courseCode: 'ACC101',
    number: 1,
    title: 'Accounting Basics',
    lessons: [
      { id: 'ACC101-M1-L1', title: 'What is Accounting?', type: 'Video', duration: '14 min', status: 'Published', updated: '20 Sep 2026' },
      { id: 'ACC101-M1-L2', title: 'The Accounting Equation', type: 'PDF', duration: '20 min', status: 'Published', updated: '19 Sep 2026' },
    ],
  },
  {
    id: 'ACC101-M2',
    courseCode: 'ACC101',
    number: 2,
    title: 'Financial Statements',
    lessons: [
      {
        id: 'ACC101-M2-L1',
        title: 'Reading the Balance Sheet',
        type: 'Written Lesson',
        duration: '22 min',
        status: 'Published',
        updated: '17 Sep 2026',
      },
      { id: 'ACC101-M2-L2', title: 'Income Statement Basics', type: 'Video', duration: '18 min', status: 'Draft', updated: '16 Sep 2026' },
      { id: 'ACC101-M2-L3', title: 'Statements Quiz', type: 'Quiz', duration: '15 min', status: 'Draft', updated: '15 Sep 2026' },
    ],
  },
]

const mkt201Modules: CourseModule[] = [
  {
    id: 'MKT201-M1',
    courseCode: 'MKT201',
    number: 1,
    title: 'Marketing Foundations',
    lessons: [
      { id: 'MKT201-M1-L1', title: 'What is Marketing?', type: 'Video', duration: '12 min', status: 'Published', updated: '18 Sep 2026' },
      { id: 'MKT201-M1-L2', title: 'Customer Value', type: 'PDF', duration: '16 min', status: 'Published', updated: '17 Sep 2026' },
    ],
  },
  {
    id: 'MKT201-M2',
    courseCode: 'MKT201',
    number: 2,
    title: 'Strategy and Positioning',
    lessons: [
      { id: 'MKT201-M2-L1', title: 'Segmentation Basics', type: 'Written Lesson', duration: '20 min', status: 'Draft', updated: '14 Sep 2026' },
      { id: 'MKT201-M2-L2', title: 'Campaign Proposal', type: 'Assignment', duration: '45 min', status: 'Draft', updated: '13 Sep 2026' },
    ],
  },
]

const eng101Modules: CourseModule[] = [
  {
    id: 'ENG101-M1',
    courseCode: 'ENG101',
    number: 1,
    title: 'Academic Writing',
    lessons: [
      { id: 'ENG101-M1-L1', title: 'Essay Structure', type: 'PDF', duration: '20 min', status: 'Published', updated: '10 Sep 2026' },
      { id: 'ENG101-M1-L2', title: 'Citation Basics', type: 'Written Lesson', duration: '15 min', status: 'Draft', updated: '9 Sep 2026' },
    ],
  },
]

/** Modules and lessons keyed by course code. */
export const courseModulesByCode: Record<string, CourseModule[]> = {
  CS101: cs101Modules,
  BUS102: bus102Modules,
  ACC101: acc101Modules,
  MKT201: mkt201Modules,
  ENG101: eng101Modules,
}

/** Compact previews for the admin course details page, keyed by course code. */
export const coursePreviewByCode: Record<string, ContentPreviewModule[]> = {
  CS101: [
    {
      id: 'CS101-P1',
      name: 'Module 1',
      lessons: [
        { id: 'CS101-P1-L1', name: 'Variables and Data Types', status: 'Published' },
        { id: 'CS101-P1-L2', name: 'Control Flow', status: 'Published' },
        { id: 'CS101-P1-L3', name: 'Functions and Scope', status: 'Draft' },
      ],
    },
    {
      id: 'CS101-P2',
      name: 'Module 2',
      lessons: [
        { id: 'CS101-P2-L1', name: 'Arrays and Objects', status: 'Published' },
        { id: 'CS101-P2-L2', name: 'Debugging Basics', status: 'Draft' },
      ],
    },
  ],
  BUS102: [
    {
      id: 'BUS102-P1',
      name: 'Module 1',
      lessons: [
        { id: 'BUS102-P1-L1', name: 'Workplace Communication', status: 'Published' },
        { id: 'BUS102-P1-L2', name: 'Audience Analysis', status: 'Published' },
      ],
    },
    {
      id: 'BUS102-P2',
      name: 'Module 2',
      lessons: [
        { id: 'BUS102-P2-L1', name: 'Business Writing', status: 'Published' },
        { id: 'BUS102-P2-L2', name: 'Presentations', status: 'Draft' },
      ],
    },
  ],
  ACC101: [
    {
      id: 'ACC101-P1',
      name: 'Module 1',
      lessons: [
        { id: 'ACC101-P1-L1', name: 'Accounting Basics', status: 'Published' },
        { id: 'ACC101-P1-L2', name: 'Financial Statements', status: 'Draft' },
      ],
    },
  ],
  MKT201: [
    {
      id: 'MKT201-P1',
      name: 'Module 1',
      lessons: [
        { id: 'MKT201-P1-L1', name: 'Marketing Foundations', status: 'Published' },
        { id: 'MKT201-P1-L2', name: 'Strategy and Positioning', status: 'Draft' },
      ],
    },
  ],
  ENG101: [
    {
      id: 'ENG101-P1',
      name: 'Module 1',
      lessons: [
        { id: 'ENG101-P1-L1', name: 'Essay Structure', status: 'Published' },
        { id: 'ENG101-P1-L2', name: 'Citation Basics', status: 'Draft' },
      ],
    },
  ],
}

/** Per-course progress of the student opened in the admin and instructor details pages. */
export const studentCourseProgress: CourseProgress[] = [
  {
    courseCode: 'CS101',
    progress: 72,
    lessons: '18 / 25',
    assignments: '8 / 10',
    activity: '2 days ago',
    assessment: 'On track',
  },
  {
    courseCode: 'BUS102',
    progress: 84,
    lessons: '21 / 25',
    assignments: '9 / 10',
    activity: 'Today',
    assessment: 'On track',
  },
  {
    courseCode: 'ACC101',
    progress: 61,
    lessons: '15 / 25',
    assignments: '6 / 10',
    activity: '4 days ago',
    assessment: 'In progress',
  },
  {
    courseCode: 'MKT201',
    progress: 91,
    lessons: '23 / 25',
    assignments: '10 / 10',
    activity: 'Yesterday',
    assessment: 'On track',
  },
]

export function getCourse(code: string) {
  return courses.find((course) => course.code === code)
}

export function getTeachingCourse(code: string) {
  return teachingCourses.find((course) => course.code === code)
}

export function getCourseModules(courseCode: string) {
  return courseModulesByCode[courseCode] ?? []
}

export function getCoursePreview(courseCode: string) {
  return coursePreviewByCode[courseCode] ?? []
}

export function getCourseName(code: string) {
  return getCourse(code)?.name ?? getTeachingCourse(code)?.name ?? code
}
