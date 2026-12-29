import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteNoteDialog } from "./delete-note-dialog";

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) { this.setAttribute("open", ""); },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) { this.removeAttribute("open"); },
  });
});

afterEach(() => cleanup());

describe("DeleteNoteDialog", () => {
  it("identifies the note and explains deletion", () => {
    render(
      <DeleteNoteDialog
        error=""
        noteTitle="Biology lecture 1"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
        pending={false}
      />,
    );

    expect(screen.getByRole("dialog", { name: 'Delete “Biology lecture 1”?' })).toBeInTheDocument();
    expect(screen.getByText(/permanently deleted/i)).toBeInTheDocument();
  });

  it("keeps the note when cancelled", () => {
    const onCancel = vi.fn();
    render(
      <DeleteNoteDialog
        error=""
        noteTitle="Biology lecture 1"
        onCancel={onCancel}
        onConfirm={vi.fn()}
        pending={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Keep note" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("confirms deletion and disables actions while pending", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <DeleteNoteDialog
        error=""
        noteTitle="Biology lecture 1"
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        pending={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    rerender(
      <DeleteNoteDialog
        error=""
        noteTitle="Biology lecture 1"
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        pending
      />,
    );
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Keep note" })).toBeDisabled();
  });
});
