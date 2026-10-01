interface FilterTabsProps<T extends string> {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  className: string
  label?: string
}

export function FilterTabs<T extends string>({ options, value, onChange, className, label }: FilterTabsProps<T>) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={value === option ? 'active' : ''}
          onClick={() => onChange(option)}
          aria-pressed={value === option}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
