import type { PublicProgram } from '@/types'

export const publicPrograms: PublicProgram[] = [
  {
    slug: 'bachelor-of-business-administration',
    title: 'Bachelor of Business Administration',
    type: 'Bachelor Degree',
    duration: '3 years',
    description: 'Build the strategic, financial, and leadership skills to grow organisations and shape the future of business.',
    accent: 'navy',
    headline: 'Turn ambition into leadership.',
    overview:
      'Our Bachelor of Business Administration gives you a strong foundation in modern business, with practical projects and expert guidance that connect your learning to the world of work.',
    stats: [
      { value: '3 years', label: 'Flexible duration' },
      { value: 'Online', label: 'Study format' },
      { value: '24', label: 'Core courses' },
    ],
    previewLabel: 'Year 1',
    previewCourses: ['Business Communication', 'Principles of Management', 'Financial Accounting', 'Marketing Fundamentals'],
  },
  {
    slug: 'diploma-in-information-technology',
    title: 'Diploma in Information Technology',
    type: 'Diploma',
    duration: '2 years',
    description: 'Develop practical skills in software, networks, and digital systems for a fast-moving technology career.',
    accent: 'orange',
    headline: 'Build skills for a digital career.',
    overview:
      'Our Diploma in Information Technology combines software, networking, and systems fundamentals with hands-on practice that prepares you for technical roles.',
    stats: [
      { value: '2 years', label: 'Flexible duration' },
      { value: 'Online', label: 'Study format' },
      { value: '16', label: 'Core courses' },
    ],
    previewLabel: 'Year 1',
    previewCourses: ['Programming Fundamentals', 'Introduction to Computing', 'Computer Networks', 'Database Systems'],
  },
  {
    slug: 'professional-project-management',
    title: 'Professional Project Management',
    type: 'Short Course',
    duration: '12 weeks',
    description: 'Learn the tools and methods to plan, deliver, and lead successful projects with confidence.',
    accent: 'gold',
    headline: 'Deliver projects with confidence.',
    overview:
      'This short course takes you through the full project lifecycle, from planning and scheduling to risk management and delivery, with a certificate on completion.',
    stats: [
      { value: '12 weeks', label: 'Flexible duration' },
      { value: 'Online', label: 'Study format' },
      { value: '4', label: 'Modules' },
    ],
    previewLabel: 'Modules',
    previewCourses: ['Project Foundations', 'Planning & Scheduling', 'Risk & Quality Management', 'Project Closure'],
  },
]

export function getPublicProgram(slug: string) {
  return publicPrograms.find((program) => program.slug === slug)
}
