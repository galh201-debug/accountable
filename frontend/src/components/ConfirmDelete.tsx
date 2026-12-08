import { useState } from "react";
import { useDeleteImpact, useRemove, type Resource } from "../api/hooks";
import { impactMessage } from "../lib/impact";
import { Dialog } from "./Overlays";

interface Props {
  resource: Resource;
  id: number;
  name: string;
  onClose: () => void;
  onDeleted?: () => void;
}

/** Asks first, and says what will happen to the linked records, using the server's own counts. */
export function ConfirmDelete({ resource, id, name, onClose, onDeleted }: Props) {
  const impact = useDeleteImpact(resource, id);
  const remove = useRemove(resource);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    try {
      await remove.mutateAsync(id);
      onDeleted?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete. Try again.");
    }
  };

  return (
    <Dialog title={`Delete ${name}?`} onClose={onClose}>
      <p>
        {impact.isLoading
          ? "Checking what is linked…"
          : impact.isError
            ? "Could not check the linked records."
            : impactMessage(resource, impact.data ?? {})}
      </p>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="footer">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={confirm}
          disabled={remove.isPending || impact.isLoading}
        >
          Delete
        </button>
      </div>
    </Dialog>
  );
}
