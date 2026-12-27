"use client";

import { useEffect, useRef } from "react";

type DeleteNoteDialogProps = {
  noteTitle: string;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteNoteDialog({
  noteTitle,
  pending,
  error,
  onCancel,
  onConfirm,
}: DeleteNoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      aria-describedby="delete-note-description"
      aria-labelledby="delete-note-title"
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
        <div className="auth-eyebrow">Remove saved note</div>
        <h2 id="delete-note-title">Delete “{noteTitle}”?</h2>
        <p id="delete-note-description">This note and its saved content will be permanently deleted. This can’t be undone.</p>
        {error && <p className="form-message form-error" role="alert">{error}</p>}
        <div className="delete-dialog-actions">
          <button className="delete-cancel-button" disabled={pending} onClick={onCancel} type="button">Keep note</button>
          <button className="delete-confirm-button" disabled={pending} onClick={onConfirm} type="button">
            {pending ? "Deleting…" : "Delete note"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
