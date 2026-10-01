import type { ContentPreviewModule, Course, CourseModule, CourseProgress, TeachingCourse } from '@/types'

export const courses: Course[] = [
  {
    code: 'CS101',
    name: 'Programming Fundamentals',
    program: 'Bachelor of Computer Science',
    semester: 'Year 1 — Semester 1',
    instructor: 'Ahmed Mohamed',
    department: 'Computer Science',
    students: 32,
    lessons: 12,
    assignments: 4,
    liveClasses: 3,
    progress: 72,
    status: 'Active',
  },
  {
    code: 'BUS102',
    name: 'Business Communication',
    program: 'Bachelor of Business Administration',
    semester: 'Year 1 — Semester 1',
    instructor: 'Leah Kamau',
    department: 'Business',
    students: 28,
    lessons: 10,
    assignments: 3,
    liveClasses: 2,
    progress: 84,
    status: 'Active',
  },
  {
    code: 'ACC101',
    name: 'Introduction to Accounting',
    program: 'Diploma in Business Administration',
    semester: 'Year 1 — Semester 1',
    instructor: 'David Ochieng',
    department: 'Accounting',
    students: 18,
    lessons: 8,
    assignments: 2,
    liveClasses: 1,
    progress: 61,
    status: 'Draft',
  },
  {
    code: 'ENG101',
    name: 'Academic English',
    program: 'Graphic Design Short Course',
    semester: 'Module 1',
    instructor: '',
    department: 'Languages',
    students: 0,
    lessons: 5,
    assignments: 1,
    liveClasses: 0,
    progress: 0,
    status: 'Archived',
  },
]

/** Courses taught by the signed-in instructor. */
export const teachingCourses: TeachingCourse[] = [
  {
    code: 'CS101',
    name: 'Programming Fundamentals',
    program: 'Bachelor of Computer Science',
    semester: 'Year 1 — Semester 1',
    students: 42,
    lessons: 18,
    assignments: 6,
    completion: 82,
    status: 'Active',
    updated: '28 Sep 2026',
    accent: 'navy',
  },
  {
    code: 'ACC101',
    name: 'Introduction to Accounting',
    program: 'Bachelor of Business Administration',
    semester: 'Year 1 — Semester 1',
    students: 58,
    lessons: 16,
    assignments: 5,
    completion: 68,
    status: 'Active',
    updated: '26 Sep 2026',
    accent: 'orange',
  },
  {
    code: 'BUS102',
    name: 'Business Communication',
    program: 'Diploma in Business Administration',
    semester: '2026 academic year',
    students: 51,
    lessons: 12,
    assignments: 4,
    completion: 91,
    status: 'Active',
    updated: '24 Sep 2026',
    accent: 'gold',
  },
  {
    code: 'MKT201',
    name: 'Marketing Principles',
    program: 'Bachelor of Business Administration',
    semester: 'Year 2 — Semester 1',
    students: 46,
    lessons: 14,
    assignments: 7,
    completion: 47,
    status: 'Draft',
    updated: '20 Sep 2026',
    accent: 'blue',
  },
]

/** Content of the course open in the instructor lesson editor. */
export const courseModules: CourseModule[] = [
  {
    number: 1,
    title: 'Introduction to Programming',
    lessons: [
      { title: 'What is Programming?', type: 'Video', duration: '12 min', status: 'Published', updated: '28 Sep 2026' },
      { title: 'Programming Concepts', type: 'PDF', duration: '18 min', status: 'Published', updated: '27 Sep 2026' },
      { title: 'Module 1 Quiz', type: 'Quiz', duration: '15 min', status: 'Draft', updated: '25 Sep 2026' },
    ],
  },
  {
    number: 2,
    title: 'Variables and Data Types',
    lessons: [
      { title: 'Understanding Variables', type: 'Written Lesson', duration: '20 min', status: 'Published', updated: '24 Sep 2026' },
      { title: 'Data Types in Practice', type: 'Video', duration: '16 min', status: 'Published', updated: '23 Sep 2026' },
      { title: 'Variables Assignment', type: 'Assignment', duration: '30 min', status: 'Draft', updated: '21 Sep 2026' },
    ],
  },
  {
    number: 3,
    title: 'Control Flow',
    lessons: [
      { title: 'Conditional Statements', type: 'Video', duration: '14 min', status: 'Published', updated: '18 Sep 2026' },
      { title: 'Loops and Iteration', type: 'PDF', duration: '22 min', status: 'Published', updated: '17 Sep 2026' },
    ],
  },
  {
    number: 4,
    title: 'Functions',
    lessons: [{ title: 'Writing Reusable Functions', type: 'Written Lesson', duration: '25 min', status: 'Draft', updated: '14 Sep 2026' }],
  },
  { number: 5, title: 'Final Review', lessons: [] },
]

/** Content preview shown on the admin course details page. */
export const coursePreviewModules: ContentPreviewModule[] = [
  {
    name: 'Module 1',
    lessons: [
      { name: 'Variables and Data Types', status: 'Published' },
      { name: 'Control Flow', status: 'Published' },
      { name: 'Functions and Scope', status: 'Draft' },
    ],
  },
  {
    name: 'Module 2',
    lessons: [
      { name: 'Arrays and Objects', status: 'Published' },
      { name: 'Debugging Basics', status: 'Draft' },
    ],
  },
]

/** Per-course progress of the student opened in the admin and instructor details pages. */
export const studentCourseProgress: CourseProgress[] = [
  {
    code: 'CS101',
    name: 'Programming Fundamentals',
    progress: 72,
    lessons: '18 / 25',
    assignments: '8 / 10',
    activity: '2 days ago',
    assessment: 'On track',
  },
  {
    code: 'BUS102',
    name: 'Business Communication',
    progress: 84,
    lessons: '21 / 25',
    assignments: '9 / 10',
    activity: 'Today',
    assessment: 'On track',
  },
  {
    code: 'ACC101',
    name: 'Introduction to Accounting',
    progress: 61,
    lessons: '15 / 25',
    assignments: '6 / 10',
    activity: '4 days ago',
    assessment: 'In progress',
  },
  {
    code: 'MKT201',
    name: 'Marketing Principles',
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
