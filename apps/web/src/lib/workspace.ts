export const workspaceModes = ["school", "work"] as const;

export type WorkspaceMode = (typeof workspaceModes)[number];

export function workspaceTitle(mode: WorkspaceMode): string {
  return mode === "school" ? "School" : "Work";
}
