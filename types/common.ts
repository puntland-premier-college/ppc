export type Accent = 'navy' | 'orange' | 'gold' | 'blue' | 'red'

export type PublishStatus = 'Published' | 'Draft'

export interface ActivityItem {
  text: string
  entity: string
  time: string
}
