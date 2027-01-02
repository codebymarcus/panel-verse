export function AdjustmentSlider({ label, value, onChange }: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <label>
      {label}
      <span aria-hidden="true">{value}%</span>
      <input type="range" min={50} max={150} step={5} value={value}
        aria-valuetext={`${value}%`}
        onChange={event => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  )
}
