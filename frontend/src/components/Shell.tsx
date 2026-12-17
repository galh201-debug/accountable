import { useCallback, useRef } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { CopilotPanel } from "../features/copilot/CopilotPanel";
import { CopilotContext, useCopilotState } from "../features/copilot/useCopilot";
import { SearchBox } from "../features/search/SearchBox";
import { Icon } from "./Icon";
import { UserMenu } from "./UserMenu";

const NAV = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/organizations", label: "Orgs", icon: "organizations" },
  { to: "/contacts", label: "Contacts", icon: "contacts" },
  { to: "/deals", label: "Deals", icon: "deals" },
  { to: "/pipeline", label: "Pipeline", icon: "pipeline" },
];

export function Shell() {
  // Kept here, above the pages, so the conversation stays while moving between them (R-COP-1).
  const copilot = useCopilotState();
  const button = useRef<HTMLButtonElement>(null);
  const { open, setOpen } = copilot;

  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus(); // R-COP-22
  }, [setOpen]);

  return (
    <CopilotContext.Provider value={copilot}>
      <div className={`app${open ? " with-copilot" : ""}`}>
        <aside className="rail">
          <div className="logo" title="Accountable">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 13 4.5 4.5L19 7" />
            </svg>
          </div>
          <nav aria-label="Main">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end}>
                <Icon name={item.icon} />
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="spacer" />
          <UserMenu />
          <div className="tagline">Accountable</div>
        </aside>
        <main>
          <div className="topbar">
            <SearchBox />
            <button
              ref={button}
              type="button"
              className={`btn copilot-button${open ? " is-open" : ""}`}
              aria-expanded={open}
              aria-controls="copilot-panel"
              onClick={() => (open ? close() : setOpen(true))}
            >
              <Icon name="copilot" />
              Copilot
            </button>
          </div>
          <Outlet />
        </main>
        {open && <CopilotPanel onClose={close} />}
      </div>
    </CopilotContext.Provider>
  );
}

export function PageTop({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="top">
      <h1>{title}</h1>
      {sub && <span className="sub-line">{sub}</span>}
      <div className="grow" />
      {children}
    </div>
  );
}
