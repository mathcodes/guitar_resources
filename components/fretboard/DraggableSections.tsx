"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DndContext, DragOverlay, pointerWithin, type CollisionDetection, KeyboardSensor, PointerSensor, closestCenter,
  useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export type Section = { id: string; label: string; node: ReactNode };
type Layout = { order: string[]; parked: string[] };
const KEY = "fretboard-layout-v1";

function load(): Layout {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p.order) && Array.isArray(p.parked)) return p;
    }
  } catch { /* storage unavailable */ }
  return { order: [], parked: [] };
}

/** Reconcile saved layout with the current sections (new ids append, stale ids drop). */
function reconcile(l: Layout, ids: string[]): Layout {
  const known = new Set(ids);
  const order = l.order.filter((i) => known.has(i));
  for (const i of ids) if (!order.includes(i)) order.push(i);
  return { order, parked: l.parked.filter((i) => known.has(i)) };
}

function Box({ s, onPark }: { s: Section; onPark: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  return (
    <div ref={setNodeRef} className={"dnd-box" + (isDragging ? " dragging" : "")}
      style={{ transform: CSS.Transform.toString(transform), transition }}>
      <div className="dnd-tools">
        <button type="button" className="dnd-btn" aria-label={`Park ${s.label} to the side`} title="Park to the side" onClick={onPark}>⇥</button>
        <button type="button" ref={setActivatorNodeRef} className="dnd-btn dnd-grip" aria-label={`Drag ${s.label}`} title="Drag to reorder" {...attributes} {...listeners}>⠿</button>
      </div>
      {s.node}
    </div>
  );
}

function Chip({ s, onRestore }: { s: Section; onRestore: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: s.id });
  return (
    <button type="button" ref={setNodeRef} className="dnd-chip" onClick={onRestore}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.5 : 1 }}
      title="Click to restore, or drag back into the page" {...attributes} {...listeners}>
      ⠿ {s.label}
    </button>
  );
}

// the grip sits at a box's right edge, so judge by the pointer first (reliable for the narrow rail)
const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : closestCenter(args);
};

function Rail({ active, parked, onRestore, onReset }: { active: boolean; parked: Section[]; onRestore: (id: string) => void; onReset: (() => void) | null }) {
  const { setNodeRef, isOver } = useDroppable({ id: "rail" });
  return (
    <aside ref={setNodeRef} className={"dnd-rail" + (isOver || active ? " live" : "") + (isOver ? " over" : "")} aria-label="Parked sections">
      <p className="dnd-rail-title">Parked</p>
      {parked.length === 0 && <p className="dnd-rail-hint">Drag a box here to set it aside.</p>}
      {parked.map((s) => <Chip key={s.id} s={s} onRestore={() => onRestore(s.id)} />)}
      {onReset && <button type="button" className="dnd-reset" onClick={onReset}>Reset layout</button>}
    </aside>
  );
}

export default function DraggableSections({ sections }: { sections: Section[] }) {
  const idKey = sections.map((s) => s.id).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ids = useMemo(() => idKey.split("|"), [idKey]);
  const [layout, setLayout] = useState<Layout>(() => ({ order: ids, parked: [] }));
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => { setLayout(reconcile(load(), ids)); setReady(true); }, [ids]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* ignore */ }
  }, [layout, ready]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const L = reconcile(layout, ids);
  const visible = L.order.filter((i) => !L.parked.includes(i));

  const park = (id: string) => setLayout({ ...L, parked: [...L.parked, id] });
  const restore = (id: string) => setLayout({ ...L, parked: L.parked.filter((p) => p !== id) });

  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    const id = String(e.active.id), over = e.over ? String(e.over.id) : null;
    if (!over) return;
    const isParked = L.parked.includes(id);
    if (over === "rail") { if (!isParked) park(id); return; }
    if (isParked) {
      // dropped a chip into the page: restore it just before the box it landed on
      const order = L.order.filter((i) => i !== id);
      const at = order.indexOf(over);
      order.splice(at < 0 ? order.length : at, 0, id);
      setLayout({ order, parked: L.parked.filter((p) => p !== id) });
    } else if (id !== over) {
      const from = L.order.indexOf(id), to = L.order.indexOf(over);
      if (from >= 0 && to >= 0) setLayout({ ...L, order: arrayMove(L.order, from, to) });
    }
  };

  const changed = L.parked.length > 0 || L.order.some((v, i) => v !== ids[i]);

  return (
    <DndContext sensors={sensors} collisionDetection={collide}
      onDragStart={(e) => setActive(String(e.active.id))} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="dnd-layout">
        <div className="dnd-main">
          <SortableContext items={visible} strategy={verticalListSortingStrategy}>
            {L.order.map((id) => {
              const s = byId.get(id)!;
              const parked = L.parked.includes(id);
              // parked boxes stay mounted (hidden) so playback and settings keep their state
              return <div key={id} hidden={parked}>{!parked ? <Box s={s} onPark={() => park(id)} /> : s.node}</div>;
            })}
          </SortableContext>
        </div>
        <Rail active={!!active} parked={L.parked.map((id) => byId.get(id)!)} onRestore={restore}
          onReset={changed ? () => setLayout({ order: ids, parked: [] }) : null} />
      </div>
      <DragOverlay>{active && !L.parked.includes(active) ? <div className="dnd-ghost">{byId.get(active)?.label}</div> : null}</DragOverlay>
    </DndContext>
  );
}
