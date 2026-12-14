"use client";

import { useRef, useState } from "react";
import type { DiagramSpec } from "@/lib/types";
import DiagramRenderer from "./DiagramRenderer";

export default function ZoomDiagram({ spec, triggerOnly = false }: {
  spec: DiagramSpec;
  triggerOnly?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(0);
  return (
    <>
      <button type="button" className={triggerOnly ? "diagram-link" : "diagram-preview"}
        aria-haspopup="dialog" onClick={() => { setZoom(1); dialog.current?.showModal(); }}>
        {!triggerOnly && <span className="diagram-fit"><DiagramRenderer spec={spec} /></span>}
        <span className="diagram-link">Увеличить рисунок</span>
      </button>
      <dialog ref={dialog} className="diagram-modal" aria-label="Рисунок к заданию"
        onClose={() => setZoom(0)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-2">
          <button type="button" aria-label="Уменьшить" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>−</button>
          <span>{zoom * 100}%</span>
          <button type="button" aria-label="Увеличить" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>+</button>
          <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
        </div>
        <div className="diagram-scroll">
          {zoom > 0 && <div style={{ width: zoom * 100 + "%" }}><DiagramRenderer spec={spec} /></div>}
        </div>
      </dialog>
    </>
  );
}
