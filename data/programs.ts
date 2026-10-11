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

export const departments = ['Computer Science', 'Business', 'Accounting', 'Languages', 'Creative Arts'] as const

/** Degree/diploma academic structures keyed by program code. */
export const programStructures: Record<string, AcademicYear[]> = {
  BCS: [
    {
      id: 'BCS-Y1',
      name: 'Year 1',
      semesters: [
        {
          id: 'BCS-Y1-S1',
          name: 'Semester 1',
          courses: [
            { courseCode: 'CS101', instructorId: 'INS-2026-001', credits: 3 },
            { courseCode: 'MATH101', instructorId: 'INS-2026-014', credits: 3 },
            { courseCode: 'CS102', instructorId: 'INS-2026-001', credits: 2 },
          ],
        },
        {
          id: 'BCS-Y1-S2',
          name: 'Semester 2',
          courses: [
            { courseCode: 'CS201', instructorId: 'INS-2026-001', credits: 3 },
            { courseCode: 'MATH201', instructorId: 'INS-2026-014', credits: 3 },
            { courseCode: 'CS202', instructorId: 'INS-2026-022', credits: 3 },
          ],
        },
      ],
    },
    {
      id: 'BCS-Y2',
      name: 'Year 2',
      semesters: [
        {
          id: 'BCS-Y2-S1',
          name: 'Semester 1',
          courses: [
            { courseCode: 'CS204', instructorId: 'INS-2026-001', credits: 3 },
            { courseCode: 'CS301', instructorId: 'INS-2026-001', credits: 3 },
          ],
        },
        { id: 'BCS-Y2-S2', name: 'Semester 2', courses: [] },
      ],
    },
    {
      id: 'BCS-Y3',
      name: 'Year 3',
      semesters: [
        {
          id: 'BCS-Y3-S1',
          name: 'Semester 1',
          courses: [],
        },
        {
          id: 'BCS-Y3-S2',
          name: 'Semester 2',
          courses: [{ courseCode: 'CS305', instructorId: 'INS-2026-001', credits: 3 }],
        },
      ],
    },
    {
      id: 'BCS-Y4',
      name: 'Year 4',
      semesters: [
        { id: 'BCS-Y4-S1', name: 'Semester 1', courses: [] },
        { id: 'BCS-Y4-S2', name: 'Semester 2', courses: [] },
      ],
    },
  ],
  BBA: [
    {
      id: 'BBA-Y1',
      name: 'Year 1',
      semesters: [
        {
          id: 'BBA-Y1-S1',
          name: 'Semester 1',
          courses: [
            { courseCode: 'BUS102', instructorId: 'INS-2026-014', credits: 3 },
            { courseCode: 'BBA101', instructorId: 'INS-2026-022', credits: 3 },
            { courseCode: 'BBA104', instructorId: 'INS-2026-014', credits: 3 },
          ],
        },
        {
          id: 'BBA-Y1-S2',
          name: 'Semester 2',
          courses: [{ courseCode: 'MKT201', instructorId: 'INS-2026-014', credits: 3 }],
        },
      ],
    },
    {
      id: 'BBA-Y2',
      name: 'Year 2',
      semesters: [
        { id: 'BBA-Y2-S1', name: 'Semester 1', courses: [] },
        { id: 'BBA-Y2-S2', name: 'Semester 2', courses: [] },
      ],
    },
    {
      id: 'BBA-Y3',
      name: 'Year 3',
      semesters: [
        { id: 'BBA-Y3-S1', name: 'Semester 1', courses: [] },
        { id: 'BBA-Y3-S2', name: 'Semester 2', courses: [] },
      ],
    },
    {
      id: 'BBA-Y4',
      name: 'Year 4',
      semesters: [
        { id: 'BBA-Y4-S1', name: 'Semester 1', courses: [] },
        { id: 'BBA-Y4-S2', name: 'Semester 2', courses: [] },
      ],
    },
  ],
  DBA: [
    {
      id: 'DBA-Y1',
      name: 'Year 1',
      semesters: [
        {
          id: 'DBA-Y1-S1',
          name: 'Semester 1',
          courses: [
            { courseCode: 'ACC101', instructorId: 'INS-2026-022', credits: 3 },
            { courseCode: 'DBA101', instructorId: 'INS-2026-014', credits: 3 },
          ],
        },
        {
          id: 'DBA-Y1-S2',
          name: 'Semester 2',
          courses: [{ courseCode: 'DBA102', instructorId: 'INS-2026-022', credits: 3 }],
        },
      ],
    },
    {
      id: 'DBA-Y2',
      name: 'Year 2',
      semesters: [
        { id: 'DBA-Y2-S1', name: 'Semester 1', courses: [] },
        { id: 'DBA-Y2-S2', name: 'Semester 2', courses: [] },
      ],
    },
  ],
}

/** Short-course module structures keyed by program code. */
export const shortCourseStructures: Record<string, ShortCourseModule[]> = {
  GDS: [
    { id: 'GDS-M1', name: 'Module 1: Design Principles', lessons: 6, status: 'Published' },
    { id: 'GDS-M2', name: 'Module 2: Visual Composition', lessons: 8, status: 'Draft' },
    { id: 'GDS-M3', name: 'Module 3: Portfolio Project', lessons: 5, status: 'Draft' },
  ],
}

export function getProgram(code: string) {
  return programs.find((program) => program.code === code)
}

export function getProgramByName(name: string) {
  return programs.find((program) => program.name === name)
}

export function getProgramStructure(programId: string) {
  return programStructures[programId] ?? []
}

export function getShortCourseStructure(programId: string) {
  return shortCourseStructures[programId] ?? []
}

export function getAcademicYear(academicYearId: string) {
  for (const years of Object.values(programStructures)) {
    const year = years.find((item) => item.id === academicYearId)
    if (year) return year
  }
  return undefined
}

export function getSemester(semesterId: string) {
  for (const years of Object.values(programStructures)) {
    for (const year of years) {
      const semester = year.semesters.find((item) => item.id === semesterId)
      if (semester) return semester
    }
  }
  return undefined
}

export function getStructureCourseName(courseCode: string) {
  const catalogNames: Record<string, string> = {
    CS101: 'Programming Fundamentals',
    CS102: 'Introduction to Computing',
    CS201: 'Data Structures',
    CS202: 'Computer Architecture',
    CS204: 'Data Structures & Algorithms',
    CS301: 'Database Systems',
    CS305: 'Software Engineering',
    MATH101: 'Mathematics I',
    MATH201: 'Mathematics II',
    BUS102: 'Business Communication',
    BBA101: 'Financial Accounting',
    BBA104: 'Introduction to Economics',
    MKT201: 'Marketing Principles',
    ACC101: 'Introduction to Accounting',
    DBA101: 'Business Fundamentals',
    DBA102: 'Business Operations',
    ENG101: 'Academic English',
  }
  return catalogNames[courseCode] ?? courseCode
}
