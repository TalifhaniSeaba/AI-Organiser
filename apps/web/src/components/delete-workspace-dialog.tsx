"use client";

import { useEffect, useRef } from "react";

type DeleteWorkspaceDialogProps = {
  workspaceName: string;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteWorkspaceDialog({
  workspaceName,
  pending,
  error,
  onCancel,
  onConfirm,
}: DeleteWorkspaceDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      aria-describedby="delete-workspace-description"
      aria-labelledby="delete-workspace-title"
      className="delete-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !pending) onCancel();
      }}
      ref={dialogRef}
    >
      <div className="delete-dialog-content">
        <div className="auth-eyebrow">Remove workspace</div>
        <h2 id="delete-workspace-title">Delete “{workspaceName}”?</h2>
        <p id="delete-workspace-description">
          Its saved progress and notes will be permanently deleted. This can’t be undone.
        </p>
        {error && <p className="form-message form-error" role="alert">{error}</p>}
        <div className="delete-dialog-actions">
          <button className="delete-cancel-button" disabled={pending} onClick={onCancel} type="button">
            Keep workspace
          </button>
          <button className="delete-confirm-button" disabled={pending} onClick={onConfirm} type="button">
            {pending ? "Deleting…" : "Delete workspace"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
