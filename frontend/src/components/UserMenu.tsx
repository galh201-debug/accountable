import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useSession } from "../auth/session";
import { initials } from "../lib/initials";
import { chooseTheme, readTheme, type Theme } from "../lib/theme";
import { Icon } from "./Icon";
import "./userMenu.css";

const THEMES: { value: Theme; label: string; icon: string }[] = [
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
  { value: "system", label: "System", icon: "monitor" },
];

/** Which item each key moves to, counting from the one that has focus. */
const MOVES: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_at, count) => count - 1,
};

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const move = MOVES[event.key];
  if (!move) return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button")];
  items[move(items.indexOf(document.activeElement as HTMLElement), items.length)].focus();
}

function Menu({ onClose }: { onClose: () => void }) {
  const { name, email, signOut } = useSession();
  const [theme, setTheme] = useState(readTheme);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, []);

  function choose(next: Theme) {
    chooseTheme(next);
    setTheme(next);
    onClose();
  }

  return (
    <div className="user-menu" role="menu" aria-label="Your account" tabIndex={-1} ref={ref} onKeyDown={moveFocus}>
      <div className="who" role="presentation">
        <b>{name}</b>
        {name !== email && <span>{email}</span>}
      </div>
      <div role="group" aria-label="Theme">
        {THEMES.map(({ value, label, icon }) => (
          <button
            key={value}
            type="button"
            role="menuitemradio"
            aria-checked={theme === value}
            tabIndex={-1}
            onClick={() => choose(value)}
          >
            <Icon name={icon} />
            {label}
            {theme === value && <Icon name="check" className="tick" />}
          </button>
        ))}
      </div>
      <button type="button" role="menuitem" tabIndex={-1} className="out" onClick={() => void signOut()}>
        <Icon name="signout" />
        Sign out
      </button>
    </div>
  );
}

/** The initials at the bottom of the rail, and the menu under them. */
export function UserMenu() {
  const { name } = useSession();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => !root.current?.contains(event.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() {
    button.current?.focus();
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!open || (event.key !== "Escape" && event.key !== "Tab")) return;
    // Tab carries on from the initials, so only Escape is stopped here.
    if (event.key === "Escape") event.preventDefault();
    close();
  }

  return (
    // The keys come from the button and the menu inside, which are the controls.
    <div className="account" ref={root} onKeyDown={onKeyDown} role="presentation">
      <button
        type="button"
        className="avatar"
        ref={button}
        aria-label={`Your account: ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {initials(name)}
      </button>
      {open && <Menu onClose={close} />}
    </div>
  );
}
