"use client";

/** − 1 + box, styled after the boutique product form reference. */
export function QuantityStepper({ value, min = 1, max, onChange, label = "Quantity" }: { value: number; min?: number; max: number; onChange: (n: number) => void; label?: string }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold tracking-wide text-ink-soft">{label}</p>
      <div className="qty" role="group" aria-label={label}>
        <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Decrease quantity">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 8h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Increase quantity">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}
