import { describe, expect, it } from "vitest";
import { workspaceModes, workspaceTitle } from "./workspace";

describe("workspace mode basics", () => {
  it("exposes the two workspace modes", () => {
    expect(workspaceModes).toEqual(["school", "work"]);
  });

  it("returns a readable title for each mode", () => {
    expect(workspaceTitle("school")).toBe("School");
    expect(workspaceTitle("work")).toBe("Work");
  });
});
