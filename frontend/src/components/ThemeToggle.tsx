import { useState } from "react";
import { chooseTheme, readTheme } from "../lib/theme";
import { Icon } from "./Icon";

export function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    chooseTheme(next);
    setTheme(next);
  }

  return (
    <button type="button" className="theme-toggle" aria-pressed={theme === "dark"} onClick={toggle}>
      <Icon name="moon" />
      Dark mode
    </button>
  );
}
