import { useEffect, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../../components/Icon";
import { useSearch } from "./useSearch";
import "./search.css";

const optionId = (index: number) => `search-option-${index}`;

/** Search every organization, contact and deal. Arrows choose, Enter opens, Escape closes. */
export function SearchBox() {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { groups, options, found, failed } = useSearch(text);
  const showing = open && text.trim() !== "";
  const current = showing ? options[active] : undefined;
  const currentIndex = current?.index;

  // A long list scrolls: keep the chosen result where it can be seen.
  useEffect(() => {
    if (currentIndex === undefined) return;
    document.getElementById(optionId(currentIndex))?.scrollIntoView?.({ block: "nearest" });
  }, [currentIndex]);

  function close() {
    setOpen(false);
    setText("");
  }

  function pick(to: string) {
    close();
    navigate(to);
  }

  function move(step: number) {
    if (options.length) setActive((active + step + options.length) % options.length);
    setOpen(true);
  }

  const keys: Record<string, () => void> = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Enter: () => current && pick(current.to),
    Escape: close,
  };

  function onKeyDown(event: KeyboardEvent) {
    if (!(event.key in keys)) return;
    event.preventDefault();
    keys[event.key]();
  }

  return (
    <div className="global-search">
      <div className="search">
        <Icon name="search" />
        <input
          type="text"
          role="combobox"
          aria-label="Search all records"
          aria-expanded={showing}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={current && optionId(current.index)}
          placeholder="Search records"
          autoComplete="off"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className="search-results" hidden={!showing || (!found && !failed)}>
        <div id="search-results" role="listbox" aria-label="Search results">
          {groups.map((group) => (
            <div key={group.key} role="group" aria-labelledby={`search-group-${group.key}`}>
              <div className="search-group" id={`search-group-${group.key}`} role="presentation">
                {group.label}
              </div>
              {group.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  id={optionId(option.index)}
                  aria-selected={option.index === active}
                  tabIndex={-1}
                  // The press must not take focus from the box, which would close the list before the click.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(option.to)}
                >
                  {option.name}
                </button>
              ))}
            </div>
          ))}
        </div>
        {found && options.length === 0 && (
          <p className="search-note" role="status">
            No matches
          </p>
        )}
        {failed && (
          <p className="search-note" role="alert">
            Search isn't working right now. Try again.
          </p>
        )}
      </div>
    </div>
  );
}
