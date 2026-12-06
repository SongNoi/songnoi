import type { MouseEvent, Ref } from "react"

/** One summary line. With `fieldId` it is a link to that field; without, plain text (set level). */
export interface SummaryItem {
  key: string
  text: string
  fieldId?: string
  /** `href` target: the field's first input id. */
  href?: string
}

export interface ErrorSummaryProps {
  id: string
  title: string
  items: readonly SummaryItem[]
  onSelect: (fieldId: string) => void
  ref?: Ref<HTMLDivElement>
}

/** The error summary of the last failed submit (R7). Internal: the renderer focuses it. */
export function ErrorSummary({ id, title, items, onSelect, ref }: ErrorSummaryProps) {
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="region"
      aria-labelledby={id}
      className="sn:mb-6 sn:rounded-md sn:border-2 sn:border-red-700 sn:p-4 sn:break-words sn:focus-visible:outline-2 sn:focus-visible:outline-offset-2 sn:focus-visible:outline-red-700"
    >
      <h3 id={id} className="sn:font-semibold sn:text-red-800">
        {title}
      </h3>
      <ul className="sn:mt-2 sn:list-disc sn:ps-5">
        {items.map((item) => (
          <li key={item.key}>
            {item.fieldId === undefined ? (
              item.text
            ) : (
              <a
                href={item.href ?? "#"}
                className="sn:text-red-800 sn:underline"
                onClick={(event: MouseEvent) => {
                  event.preventDefault()
                  onSelect(item.fieldId ?? "")
                }}
              >
                {item.text}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
