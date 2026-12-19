import React, { useRef, useEffect } from 'react'
import { X } from 'lucide-react'
export function Modal({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      style={{ border: 0, color: 'inherit' }}
    >
      <div className="row">
        <h2>{title}</h2>
        <button className="ghost" aria-label="Close" onClick={close}>
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
