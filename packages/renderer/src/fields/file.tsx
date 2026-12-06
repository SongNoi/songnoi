import { useRef, useState } from "react"
import { fileField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { buttonClass, focusRing } from "./shared/controls"
import { NumericSetting } from "./shared/numeric-setting"
import { PanelBody, TextSetting, usePanel } from "./shared/settings"

interface Row {
  key: number
  name: string
  status: "uploading" | "done" | "failed"
  id?: string
}

const MB = 1_000_000

// Exact (case-insensitive) or `type/*` prefix; a file without a type fails a restricted field.
const typeAllowed = (type: string, allowed: readonly string[]) =>
  allowed.some((entry) => {
    const want = entry.toLowerCase()
    const have = type.toLowerCase()
    return want.endsWith("/*") ? have.startsWith(want.slice(0, -1)) : have === want
  })

export const fileFieldUI = defineFieldUI(fileField, {
  Render: function FileRender(props) {
    const { config, t, required, invalid, ids, upload, fieldId } = props
    const [rows, setRows] = useState<Row[]>([])
    const [refusals, setRefusals] = useState<string[]>([])
    const rowsRef = useRef<Row[]>([]) // latest list, for uploads that settle later
    const nextKey = useRef(0)
    const picker = useRef<HTMLInputElement>(null)
    const button = useRef<HTMLButtonElement>(null)

    if (!upload) {
      return (
        <p id={ids.input} tabIndex={-1} className="sn:text-sm sn:text-neutral-700">
          {t.text("field.file.unavailable")}
        </p>
      )
    }

    // Value: IDs of finished rows in list order; a pending row makes the part report it (R13).
    const commit = (next: Row[]) => {
      rowsRef.current = next
      setRows(next)
      const done = next.flatMap((row) => (row.status === "done" && row.id ? [row.id] : []))
      props.onChange(
        done.length > 0 ? done : undefined,
        next.some((row) => row.status === "uploading") ? "upload_pending" : undefined,
      )
    }
    const settle = (key: number, status: "done" | "failed", id?: string) => {
      commit(rowsRef.current.map((row) => (row.key === key ? { ...row, status, id } : row)))
    }

    const pick = (files: File[]) => {
      const messages: string[] = []
      let kept = rowsRef.current.filter((row) => row.status !== "failed").length
      const accepted: Row[] = []
      for (const file of files) {
        const name = file.name
        if (config.allowedTypes && !typeAllowed(file.type, config.allowedTypes)) {
          messages.push(t.text("field.file.wrong_type", { name }))
        } else if (config.maxSize !== undefined && file.size > config.maxSize) {
          messages.push(t.text("field.file.too_large", { name, max: config.maxSize / MB }))
        } else if (kept >= config.maxFiles) {
          messages.push(t.text("field.file.too_many", { name }))
        } else {
          kept++
          const key = nextKey.current++
          accepted.push({ key, name, status: "uploading" })
          // Wrapped so a synchronous throw is a failed upload, like a rejection.
          new Promise<string>((resolve) => {
            resolve(upload(file, fieldId))
          }).then(
            (id) => {
              settle(key, id ? "done" : "failed", id || undefined)
            },
            () => {
              settle(key, "failed")
            },
          )
        }
      }
      setRefusals(messages)
      if (accepted.length > 0) commit([...rowsRef.current, ...accepted])
    }

    return (
      <div
        role="group"
        aria-labelledby={ids.label}
        aria-describedby={
          required
            ? [ids.describedBy, `${ids.input}-required`].filter(Boolean).join(" ")
            : ids.describedBy
        }
        aria-invalid={invalid}
      >
        {required && (
          <span id={`${ids.input}-required`} className="sn:sr-only">
            {t.text("form.required")}
          </span>
        )}
        <input
          ref={picker}
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          className="sn:sr-only"
          multiple={config.maxFiles > 1}
          accept={config.allowedTypes?.join(",")}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = "" // the same file can be chosen again
            pick(files)
          }}
        />
        <button
          ref={button}
          id={ids.input}
          type="button"
          className={buttonClass}
          onBlur={() => {
            props.onBlur()
          }}
          onClick={() => picker.current?.click()}
        >
          {t.text("field.file.choose", { n: config.maxFiles })}
        </button>
        <div role="status" className="sn:text-sm sn:text-red-700">
          {refusals.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
        {rows.length > 0 && (
          <ul className="sn:mt-2 sn:flex sn:flex-col sn:gap-1">
            {rows.map((row) => (
              <li key={row.key} className="sn:flex sn:flex-wrap sn:items-center sn:gap-2">
                <span className="sn:break-words">{row.name}</span>
                <span className="sn:text-sm sn:text-neutral-600">
                  {t.text(`field.file.${row.status}`)}
                </span>
                <button
                  type="button"
                  className={`sn:rounded-md sn:border sn:border-neutral-600 sn:px-2 sn:text-sm ${focusRing}`}
                  onClick={() => {
                    commit(rowsRef.current.filter((other) => other.key !== row.key))
                    button.current?.focus() // the row is about to disappear; keep focus in the field
                  }}
                >
                  {t.text("field.file.remove", { name: row.name })}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  },
  Settings: function FileSettings(props) {
    const panel = usePanel(props, ["maxFiles", "maxSize", "allowedTypes"])
    const { t } = props
    const types = panel.draft.allowedTypes
    return (
      <PanelBody panel={panel}>
        <NumericSetting panel={panel} name="maxFiles" label="settings.max_files" />
        <NumericSetting panel={panel} name="maxSize" label="settings.max_size" scale={1_000_000} />
        <TextSetting
          panel={panel}
          name="allowedTypes"
          label={t.text("settings.allowed_types")}
          hint={t.text("settings.allowed_types_hint")}
          initial={Array.isArray(types) ? types.join(", ") : ""}
          onText={(text) => {
            const list = text
              .split(",")
              .map((entry) => entry.trim())
              .filter(Boolean)
            panel.patch({ allowedTypes: list.length > 0 ? list : undefined })
          }}
        />
      </PanelBody>
    )
  },
})
