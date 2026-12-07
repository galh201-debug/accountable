import { useState } from "react";
import { DealFormPanel } from "../features/records/forms";
import { Icon } from "./Icon";

/** The green "Add deal" button in the page header; opens the new-deal side panel. */
export function AddDealButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        Add deal
      </button>
      {open && <DealFormPanel onClose={() => setOpen(false)} />}
    </>
  );
}
