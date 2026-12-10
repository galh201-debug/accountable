import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockFetch, renderApp } from "../../test/utils";
import { SearchBox } from "./SearchBox";
import type { SearchResults } from "./useSearch";

afterEach(() => vi.unstubAllGlobals());

const nothing: SearchResults = { organizations: [], contacts: [], deals: [] };
const results: SearchResults = {
  organizations: [{ id: 1, name: "Northwind" }],
  contacts: [{ id: 4, name: "Wanda" }],
  deals: [{ id: 7, name: "Windows renewal" }],
};

function Address() {
  return <p data-testid="address">{useLocation().pathname}</p>;
}

/** Type into the box, with the server answering `found`. */
async function search(found: SearchResults = results) {
  const api = mockFetch({ "GET /search?q=win": () => found });
  renderApp(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <SearchBox />
            <Address />
          </>
        }
      />
    </Routes>,
  );
  const user = userEvent.setup();
  const box = screen.getByRole("combobox", { name: "Search all records" });
  await user.click(box);
  fireEvent.change(box, { target: { value: "win" } });
  return { ...api, user, box };
}

const address = () => screen.getByTestId("address").textContent;
const selected = () => screen.getByRole("option", { selected: true }).textContent;

describe("R-SRCH-2 results", () => {
  it("are grouped by type", async () => {
    await search();
    const groups = await screen.findAllByRole("group");
    expect(groups.map((g) => g.textContent)).toEqual([
      "OrganizationsNorthwind",
      "ContactsWanda",
      "DealsWindows renewal",
    ]);
    expect(within(screen.getByRole("group", { name: "Contacts" })).getByRole("option")).toHaveTextContent("Wanda");
  });

  it("say when there is nothing", async () => {
    await search(nothing);
    expect(await screen.findByRole("status")).toHaveTextContent("No matches");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("say when search fails", async () => {
    mockFetch({ "GET /search?q=win": () => new Response("{}", { status: 500 }) });
    renderApp(<SearchBox />);
    const box = screen.getByRole("combobox");
    await userEvent.setup().click(box);
    fireEvent.change(box, { target: { value: "win" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
  });

  it("R-SRCH-4 nothing is asked for a blank box", async () => {
    const { calls } = mockFetch({});
    renderApp(<SearchBox />);
    await userEvent.setup().type(screen.getByRole("combobox"), "  ");
    expect(calls).toEqual([]);
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "false");
  });
});

describe("R-SRCH-3 opening a result", () => {
  it.each([
    ["Northwind", "/organizations/1"],
    ["Wanda", "/contacts/4"],
    ["Windows renewal", "/deals/7"],
  ])("clicking %s opens its page and empties the box", async (name, page) => {
    const { user, box } = await search();
    await user.click(await screen.findByRole("option", { name }));
    expect(address()).toBe(page);
    expect(box).toHaveValue("");
  });

  it("the arrows choose, going round at the ends, and Enter opens", async () => {
    const { user, box } = await search();
    await screen.findByRole("option", { name: "Northwind" });
    expect(selected()).toBe("Northwind");
    await user.keyboard("{ArrowUp}");
    expect(selected()).toBe("Windows renewal");
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(selected()).toBe("Wanda");
    expect(box).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Wanda" }).id);
    await user.keyboard("{Enter}");
    expect(address()).toBe("/contacts/4");
  });

  it("the chosen result is scrolled into sight", async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent ?? "");
    };
    const { user } = await search();
    await screen.findByRole("option", { name: "Wanda" });
    await user.keyboard("{ArrowUp}");
    expect(scrolled.at(-1)).toBe("Windows renewal");
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("Escape closes without going anywhere", async () => {
    const { user, box } = await search();
    await screen.findByRole("option", { name: "Wanda" });
    await user.keyboard("{Escape}{Enter}");
    expect(box).toHaveValue("");
    expect(box).toHaveAttribute("aria-expanded", "false");
    expect(address()).toBe("/");
  });

  it("leaving the box closes the list, and coming back opens it", async () => {
    const { user, box } = await search();
    await screen.findByRole("option", { name: "Wanda" });
    await user.tab();
    expect(box).toHaveAttribute("aria-expanded", "false");
    await user.click(box);
    expect(box).toHaveAttribute("aria-expanded", "true");
  });
});
