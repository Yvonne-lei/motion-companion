import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export function useDraggableFollowVideo() {
  const windowRef = useRef<HTMLElement>(null)
  // Relative positions keep the window inside the stage after rotation or resizing.
  const [position, setPosition] = useState({ x: 1, y: 0 })
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const endDrag = () => { drag.current = null }
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0 || !windowRef.current) return
    const rectangle = windowRef.current.getBoundingClientRect()
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rectangle.left, top: rectangle.top }
  }
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current
    const element = windowRef.current
    const stage = element?.closest('.motion-stage')
    if (!start || start.id !== event.pointerId || !element || !stage) return
    const frame = stage.getBoundingClientRect()
    const rectangle = element.getBoundingClientRect()
    const availableWidth = frame.width - rectangle.width - 16
    const availableHeight = frame.height - rectangle.height - 40
    setPosition({
      x: availableWidth > 0 ? clamp((start.left + event.clientX - start.x - frame.left - 8) / availableWidth) : 0,
      y: availableHeight > 0 ? clamp((start.top + event.clientY - start.y - frame.top - 32) / availableHeight) : 0,
    })
  }
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = { ArrowLeft: [-.08, 0], ArrowRight: [.08, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[event.key]
    if (event.key === 'Home') { event.preventDefault(); setPosition({ x: 1, y: 0 }); return }
    if (!direction) return
    event.preventDefault()
    setPosition((current) => ({ x: clamp(current.x + direction[0]), y: clamp(current.y + direction[1]) }))
  }
  return {
    windowRef,
    style: {
      '--follow-left': `${position.x * 100}%`, '--follow-top': `${position.y * 100}%`,
      '--follow-inset-x': `${8 - position.x * 16}px`, '--follow-inset-y': `${32 - position.y * 40}px`,
      '--follow-shift-x': `${-position.x * 100}%`, '--follow-shift-y': `${-position.y * 100}%`,
    } as CSSProperties,
    handleProps: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onLostPointerCapture: endDrag, onKeyDown },
  }
}
