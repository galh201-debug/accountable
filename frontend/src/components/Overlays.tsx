import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
}

/** Focus the first field when a panel opens, and hand focus back when it closes. */
function useFocusOnOpen() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, select, textarea, button");
    first?.focus();
    return () => previous?.focus?.();
  }, []);
  return ref;
}

/** Click-outside-to-close, for pointers only: keyboard users have Escape and the Close or Cancel button. */
function Backdrop({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="scrim-dismiss"
      tabIndex={-1}
      aria-hidden="true"
      onMouseDown={(e) => {
        e.preventDefault(); // so the press cannot take focus away from where closing returns it
        onClose();
      }}
    />
  );
}

export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  const ref = useFocusOnOpen();
  return (
    <div className="scrim right">
      <Backdrop onClose={onClose} />
      <div className="side" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  const ref = useFocusOnOpen();
  return (
    <div className="scrim center">
      <Backdrop onClose={onClose} />
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
