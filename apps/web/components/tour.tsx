"use client";
import { useEffect, useRef, useState } from "react";

export type Stop = {
  // Matches a data-tour attribute. Without one the card sits in the middle.
  at?: string;
  title: string;
  text: string;
  tab?: string;
  assistant?: boolean;
};
type Place = { spot?: DOMRect; left: number; top: number };

export function Tour({
  stops,
  visit,
  close,
  last,
}: {
  stops: Stop[];
  visit: (stop: Stop) => void;
  close: () => void;
  last: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    card = useRef<HTMLDivElement>(null),
    title = useRef<HTMLHeadingElement>(null);
  const [index, go] = useState(0),
    [place, put] = useState<Place | null>(null);
  const stop = stops[index];
  useEffect(() => {
    const node = dialog.current!;
    if (!node.open) node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    visit(stop);
    const find = () =>
      stop.at
        ? document.querySelector<HTMLElement>(`[data-tour="${stop.at}"]`)
        : null;
    function measure() {
      const box = card.current;
      if (!box) return;
      const wide = window.innerWidth,
        high = window.innerHeight,
        w = box.offsetWidth,
        h = box.offsetHeight,
        gap = 16;
      const spot = find()?.getBoundingClientRect();
      if (!spot || !spot.width)
        return put({ left: (wide - w) / 2, top: (high - h) / 2 });
      let left = Math.min(Math.max(gap, spot.left), wide - w - gap),
        top = spot.bottom + gap;
      if (top + h > high - gap) top = spot.top - h - gap;
      if (top < gap) {
        // No room above or below, so sit beside it or over its lower edge.
        top = Math.min(Math.max(gap, spot.top), high - h - gap);
        if (spot.left - w - gap > gap) left = spot.left - w - gap;
        else if (spot.right + gap + w < wide) left = spot.right + gap;
        else top = high - h - gap;
      }
      put({ spot, left, top });
    }
    // Wait for the tab or panel this stop opens before measuring it.
    const timer = window.setTimeout(() => {
      const node = find();
      node?.scrollIntoView({
        block:
          node.offsetHeight > window.innerHeight * 0.5 ? "start" : "center",
      });
      measure();
      title.current?.focus({ preventScroll: true });
    }, 60);
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(timer);
      resize.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
    // visit changes on every render of the workspace, and only the stop matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  const end = index === stops.length - 1;
  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-labelledby="tour-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !end) go(index + 1);
        if (e.key === "ArrowLeft" && index) go(index - 1);
      }}
    >
      <div
        className={"spot" + (place?.spot ? "" : " whole")}
        style={
          place?.spot && {
            left: place.spot.left - 6,
            top: place.spot.top - 6,
            width: place.spot.width + 12,
            height: place.spot.height + 12,
          }
        }
      />
      <div
        ref={card}
        className="card"
        style={
          place
            ? { left: place.left, top: place.top }
            : { visibility: "hidden" }
        }
      >
        <small>
          Step {index + 1} of {stops.length}
        </small>
        <h2 id="tour-title" ref={title} tabIndex={-1}>
          {stop.title}
        </h2>
        <p aria-live="polite">{stop.text}</p>
        <div className="flex">
          <button onClick={close}>{end ? "Close" : "Skip tour"}</button>
          <span className="spacer" />
          {index > 0 && <button onClick={() => go(index - 1)}>Back</button>}
          <button
            className="primary"
            onClick={() => (end ? close() : go(index + 1))}
          >
            {end ? last : "Next"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
