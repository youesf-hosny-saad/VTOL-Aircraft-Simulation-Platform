import React, { useRef } from 'react';

interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical'; // horizontal = drag up/down, vertical = drag left/right
  onDelta: (delta: number) => void;
  onDoubleClick?: () => void;
  title?: string;
}

/** Thin draggable splitter between panels. */
export const ResizeHandle: React.FC<ResizeHandleProps> = ({ direction, onDelta, onDoubleClick, title }) => {
  const last = useRef<number | null>(null);
  const isH = direction === 'horizontal';

  return (
    <div
      role="separator"
      aria-orientation={isH ? 'horizontal' : 'vertical'}
      title={title ?? 'Drag to resize · double-click to hide'}
      onDoubleClick={onDoubleClick}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = isH ? e.clientY : e.clientX;
        document.body.style.cursor = isH ? 'row-resize' : 'col-resize';
      }}
      onPointerMove={(e) => {
        if (last.current === null) return;
        const cur = isH ? e.clientY : e.clientX;
        const d = cur - last.current;
        if (d !== 0) {
          onDelta(d);
          last.current = cur;
        }
      }}
      onPointerUp={(e) => {
        last.current = null;
        document.body.style.cursor = '';
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      className={`group relative z-10 shrink-0 touch-none bg-slate-800/80 transition-colors hover:bg-cyan-500/60 ${
        isH ? 'h-1.5 w-full cursor-row-resize' : 'h-full w-1.5 cursor-col-resize'
      }`}
    >
      <div
        className={`absolute rounded-full bg-slate-500 group-hover:bg-cyan-200 ${
          isH ? 'left-1/2 top-1/2 h-0.5 w-10 -translate-x-1/2 -translate-y-1/2' : 'left-1/2 top-1/2 h-10 w-0.5 -translate-x-1/2 -translate-y-1/2'
        }`}
      />
    </div>
  );
};
