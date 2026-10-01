import { siteConfig } from '@/config/site'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <img src={siteConfig.logo} alt={`${siteConfig.fullName} logo`} />
      <span className={compact ? 'sr-only' : ''}>{siteConfig.name}</span>
    </div>
  )
}
