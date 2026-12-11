"use client";

import { useState, useTransition } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { IconGripVertical } from "@tabler/icons-react";
import { cx } from "@/components/ui";
import { reorderBlocksAction } from "../../actions";

export type SortableBlock = { id: string; label: string | null; content: React.ReactNode; footer: React.ReactNode };

/** A workout's blocks, reorderable by dragging the grip. Letters follow the order (A, B, C…) unless a block has a custom label. */
export function SortableBlocks({ workoutId, blocks }: { workoutId: string; blocks: SortableBlock[] }) {
  const serverOrder = blocks.map((b) => b.id).join();
  // A local order only applies until the server's order changes (after a save, add or delete).
  const [local, setLocal] = useState<{ base: string; order: string[] } | null>(null);
  const order = local && local.base === serverOrder ? local.order : serverOrder ? serverOrder.split(",") : [];
  const setOrder = (next: string[]) => setLocal({ base: serverOrder, order: next });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const byId = new Map(blocks.map((b) => [b.id, b]));
  const autoLetters = blocks.every((b) => !b.label || /^[A-Z]$/.test(b.label));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id)));
    setOrder(next);
    setError(null);
    start(async () => {
      const r = await reorderBlocksAction(workoutId, next);
      if (r?.error) {
        setError(r.error);
        setOrder(serverOrder.split(","));
      }
    });
  }

  return (
    <DndContext id={`blocks-${workoutId}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        <div className={cx("space-y-3", pending && "opacity-80")}>
          {order.map((id, i) => {
            const b = byId.get(id);
            if (!b) return null;
            return <Row key={id} block={b} letter={autoLetters ? String.fromCharCode(65 + i) : b.label} />;
          })}
        </div>
      </SortableContext>
      {error && <p className="text-sm text-bad">{error}</p>}
    </DndContext>
  );
}

function Row({ block, letter }: { block: SortableBlock; letter: string | null }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        "relative rounded-xl border border-line bg-bg p-3",
        isDragging && "z-10 border-brand shadow-xl shadow-brand/20",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder block ${letter ?? ""}`}
          className="-ml-1 mt-0.5 cursor-grab touch-none rounded p-0.5 text-muted hover:text-ink active:cursor-grabbing"
        >
          <IconGripVertical size={18} aria-hidden />
        </button>
        {letter && <span className="mt-px font-semibold text-brand">{letter}.</span>}
        <div className="min-w-0 flex-1">{block.content}</div>
      </div>
      {block.footer}
    </div>
  );
}
