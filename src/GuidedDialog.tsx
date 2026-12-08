import { useEffect, useId, useRef, type ReactNode } from 'react'

export default function GuidedDialog({ title, children, onCancel }: {
  title: string
  children: ReactNode
  onCancel: () => void
}) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])

  return <dialog ref={ref} className="guided-dialog" aria-labelledby={id} onCancel={event => {
    event.preventDefault()
    onCancel()
  }}>
    <h2 id={id}>{title}</h2>
    {children}
  </dialog>
}
