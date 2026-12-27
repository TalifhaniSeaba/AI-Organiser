import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteWorkspaceDialog } from "./delete-workspace-dialog";

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
});

afterEach(() => cleanup());

describe("DeleteWorkspaceDialog", () => {
  it("shows the workspace name and deletion impact", () => {
    render(
      <DeleteWorkspaceDialog
        error=""
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
        pending={false}
        workspaceName="Biology semester"
      />,
    );

    expect(screen.getByRole("dialog", { name: 'Delete “Biology semester”?' })).toBeInTheDocument();
    expect(screen.getByText(/saved progress and notes will be permanently deleted/i)).toBeInTheDocument();
  });

  it("closes when the user keeps the workspace", () => {
    const onCancel = vi.fn();
    render(
      <DeleteWorkspaceDialog
        error=""
        onCancel={onCancel}
        onConfirm={vi.fn()}
        pending={false}
        workspaceName="Biology semester"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Keep workspace" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("confirms deletion", () => {
    const onConfirm = vi.fn();
    render(
      <DeleteWorkspaceDialog
        error=""
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        pending={false}
        workspaceName="Biology semester"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete workspace" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("disables both actions while deletion is pending", () => {
    render(
      <DeleteWorkspaceDialog
        error=""
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
        pending
        workspaceName="Biology semester"
      />,
    );

    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Keep workspace" })).toBeDisabled();
  });

  it("lets Escape cancel the dialog", () => {
    const onCancel = vi.fn();
    render(
      <DeleteWorkspaceDialog
        error=""
        onCancel={onCancel}
        onConfirm={vi.fn()}
        pending={false}
        workspaceName="Biology semester"
      />,
    );
    const dialog = screen.getByRole("dialog");

    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
