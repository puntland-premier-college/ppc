import type { AcademicYear, Program, ProgramCategory, ProgramType, ShortCourseModule } from '@/types'

export const programs: Program[] = [
  {
    code: 'BCS',
    name: 'Bachelor of Computer Science',
    type: 'Bachelor Degree',
    department: 'Computer Science',
    duration: '4 Years',
    students: 248,
    units: 32,
    status: 'Active',
  },
  {
    code: 'BBA',
    name: 'Bachelor of Business Administration',
    type: 'Bachelor Degree',
    department: 'Business',
    duration: '4 Years',
    students: 186,
    units: 28,
    status: 'Active',
  },
  {
    code: 'DBA',
    name: 'Diploma in Business Administration',
    type: 'Diploma',
    department: 'Business',
    duration: '2 Years',
    students: 124,
    units: 16,
    status: 'Active',
  },
  {
    code: 'GDS',
    name: 'Graphic Design Short Course',
    type: 'Short Course',
    department: 'Creative Arts',
    duration: '12 Weeks',
    students: 42,
    units: 5,
    status: 'Draft',
  },
]

export const programTypeLabels: Record<ProgramCategory, ProgramType> = {
  Bachelor: 'Bachelor Degree',
  Diploma: 'Diploma',
  'Short Course': 'Short Course',
}

export const departments = ['Computer Science', 'Business', 'Accounting', 'Languages'] as const

/** Academic structure of the Bachelor of Computer Science program. */
export const programStructure: AcademicYear[] = [
  {
    name: 'Year 1',
    semesters: [
      {
        name: 'Semester 1',
        courses: [
          { code: 'CS101', name: 'Programming Fundamentals', instructor: 'Dr. Ahmed Mohamed', credits: 3 },
          { code: 'MATH101', name: 'Mathematics I', instructor: 'Dr. Leah Kamau', credits: 3 },
          { code: 'CS102', name: 'Introduction to Computing', instructor: 'Dr. Ahmed Mohamed', credits: 2 },
        ],
      },
      {
        name: 'Semester 2',
        courses: [
          { code: 'CS201', name: 'Data Structures', instructor: 'Dr. Ahmed Mohamed', credits: 3 },
          { code: 'MATH201', name: 'Mathematics II', instructor: 'Dr. Leah Kamau', credits: 3 },
          { code: 'CS202', name: 'Computer Architecture', instructor: 'Dr. David Ochieng', credits: 3 },
        ],
      },
    ],
  },
  {
    name: 'Year 2',
    semesters: [
      { name: 'Semester 1', courses: [{ code: 'CS301', name: 'Database Systems', instructor: 'Dr. Ahmed Mohamed', credits: 3 }] },
      { name: 'Semester 2', courses: [] },
    ],
  },
  {
    name: 'Year 3',
    semesters: [
      { name: 'Semester 1', courses: [] },
      { name: 'Semester 2', courses: [] },
    ],
  },
  {
    name: 'Year 4',
    semesters: [
      { name: 'Semester 1', courses: [] },
      { name: 'Semester 2', courses: [] },
    ],
  },
]

export const shortCourseModules: ShortCourseModule[] = [
  { name: 'Module 1: Design Principles', lessons: 6, status: 'Published' },
  { name: 'Module 2: Visual Composition', lessons: 8, status: 'Draft' },
  { name: 'Module 3: Portfolio Project', lessons: 5, status: 'Draft' },
]

export function getProgram(code: string) {
  return programs.find((program) => program.code === code)
}

export function getProgramByName(name: string) {
  return programs.find((program) => program.name === name)
}
