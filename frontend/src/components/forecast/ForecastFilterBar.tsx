import { Card } from '../ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { Switch } from '../ui/switch'

interface FilterOption {
  label: string
  value: string
}

const horizons = [
  { label: '3 місяці', value: '3' },
  { label: '6 місяців', value: '6' },
  { label: '12 місяців', value: '12' },
] satisfies FilterOption[]

interface FilterSelectProps {
  id: string
  label: string
  value: string
  options: FilterOption[]
  disabled?: boolean
  onValueChange: (value: string) => void
}

function FilterSelect({ id, label, value, options, disabled, onValueChange }: FilterSelectProps) {
  return (
    <div className="grid gap-1.5 sm:w-[210px]">
      <label className="text-xs font-medium text-app-muted" htmlFor={id}>
        {label}
      </label>
      <Select disabled={disabled} value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} className="h-[38px] w-full bg-app-surface-muted shadow-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface FilterBarProps {
  regionId: string
  horizon: number
  regionOptions: FilterOption[]
  applySeasonality: boolean
  disabled?: boolean
  onRegionChange: (value: string) => void
  onHorizonChange: (value: number) => void
  onSeasonalityChange: (value: boolean) => void
}

export function FilterBar({
  regionId,
  horizon,
  regionOptions,
  applySeasonality,
  disabled,
  onRegionChange,
  onHorizonChange,
  onSeasonalityChange,
}: FilterBarProps) {
  return (
    <Card className="min-h-[88px] px-4 py-4 sm:px-6">
      <div className="flex h-full flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-4 sm:grid-cols-2">
          <FilterSelect
            id="forecast-horizon"
            label="Горизонт прогнозу"
            options={horizons}
            value={String(horizon)}
            onValueChange={(value) => onHorizonChange(Number(value))}
          />
          <FilterSelect
            id="target-region"
            label="Цільовий регіон"
            disabled={disabled}
            options={regionOptions}
            value={regionId}
            onValueChange={onRegionChange}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-10 w-full items-center justify-between gap-4 rounded-lg border border-app-border bg-app-surface-muted px-4 py-2 sm:w-auto">
            <span className="text-sm font-medium text-app-foreground">Враховувати сезонність</span>
            <Switch
              aria-label="Враховувати сезонність"
              checked={applySeasonality}
              onCheckedChange={onSeasonalityChange}
            />
          </div>
        </div>
      </div>
    </Card>
  )
}

export { FilterBar as ForecastFilterBar }
