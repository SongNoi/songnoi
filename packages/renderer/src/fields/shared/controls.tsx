// Shared class recipes and the SVG icons of the built-in parts (spec R16, R17; ADR 0013).
// `sn:` is the renderer's Tailwind prefix; no truncation classes anywhere (R16).

/** Visible focus indicator for any control (R17). */
export const focusRing =
  "sn:focus-visible:outline-2 sn:focus-visible:outline-offset-2 sn:focus-visible:outline-neutral-900"

/** Text input, textarea and select. */
export const inputClass = `sn:w-full sn:rounded-md sn:border sn:border-neutral-600 sn:bg-white sn:px-3 sn:py-2 sn:text-neutral-900 sn:break-words ${focusRing}`

/** Secondary button. */
export const buttonClass = `sn:mt-1 sn:rounded-md sn:border sn:border-neutral-600 sn:px-3 sn:py-1 sn:text-sm ${focusRing}`

const PATHS = {
  star: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  heart:
    "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
}

/** Decorative icon; `filled` changes the shape fill, not only the colour. */
export function Icon({ name, filled }: { name: keyof typeof PATHS; filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      className="sn:size-8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} fill={filled ? "currentColor" : "none"} />
    </svg>
  )
}
