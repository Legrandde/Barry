// Joystick tactile de la balade libre
import { useEffect, useRef, type PointerEvent } from "react";

const RADIUS = 44;

export default function Joystick({ label, onMove }: { label: string; onMove: (x: number, y: number) => void }) {
  const knob = useRef<HTMLDivElement>(null);
  const moveRef = useRef(onMove);
  useEffect(() => {
    moveRef.current = onMove;
  });
  // Retiré pendant l'appui (jeu à proximité, fin de la balade) : on s'arrête de marcher
  useEffect(() => () => moveRef.current(0, 0), []);

  const place = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
    onMove(x / RADIUS, -y / RADIUS);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2;
    const y = e.clientY - r.top - r.height / 2;
    const k = Math.min(1, RADIUS / (Math.hypot(x, y) || 1));
    place(x * k, y * k);
  };
  return (
    <div
      data-tour-ui
      role="group"
      aria-label={label}
      className="absolute z-20 left-5 bottom-28 [@media(max-height:500px)]:bottom-16 w-32 h-32 rounded-full border border-line bg-card/60 flex items-center justify-center touch-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={drag}
      onPointerUp={() => place(0, 0)}
      onPointerCancel={() => place(0, 0)}
    >
      <div ref={knob} className="w-14 h-14 rounded-full bg-amber-500 pointer-events-none" />
    </div>
  );
}
