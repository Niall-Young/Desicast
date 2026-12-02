import { test } from "node:test";
import assert from "node:assert/strict";
import {
  partitionSidebarLibraries,
  sliceCollapsedLogos,
  type SidebarLibraryGroupId,
} from "../src/renderer/sidebar-library-groups";

interface StubEntry {
  id: string;
  group: SidebarLibraryGroupId;
}

const systemEntries: StubEntry[] = [
  { id: "eva", group: "system" },
  { id: "lucide", group: "system" },
  { id: "ic", group: "system" },
  { id: "mingcute", group: "system" },
  { id: "tabler", group: "system" },
  { id: "uil", group: "system" },
];

const customEntries: StubEntry[] = [
  { id: "repo-brand", group: "custom" },
  { id: "repo-team", group: "custom" },
];

test("keeps sidebar flat when the user has only system libraries", () => {
  const result = partitionSidebarLibraries({
    entries: systemEntries,
    getId: (entry) => entry.id,
    isPinned: (id) => id === "eva",
    getGroup: (entry) => entry.group,
    hasCustomLibraries: false,
  });

  assert.equal(result.grouped, false);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(
    result.pinned.map((entry) => entry.id),
    ["eva"],
  );
  assert.deepEqual(
    result.unpinned.map((entry) => entry.id),
    ["lucide", "ic", "mingcute", "tabler", "uil"],
  );
});

test("groups unpinned libraries into 系统图标 and 自定义图标 when custom libraries exist", () => {
  const result = partitionSidebarLibraries({
    entries: [
      systemEntries[0],
      customEntries[0],
      systemEntries[1],
      customEntries[1],
    ],
    getId: (entry) => entry.id,
    isPinned: (id) => id === "repo-brand",
    getGroup: (entry) => entry.group,
    hasCustomLibraries: true,
  });

  assert.equal(result.grouped, true);
  assert.deepEqual(
    result.pinned.map((entry) => entry.id),
    ["repo-brand"],
  );
  assert.deepEqual(
    result.groups.map((group) => ({
      id: group.id,
      label: group.label,
      ids: group.entries.map((entry) => entry.id),
    })),
    [
      { id: "system", label: "系统图标", ids: ["eva", "lucide"] },
      { id: "custom", label: "自定义图标", ids: ["repo-team"] },
    ],
  );
});

test("omits empty groups when filtering or pinning leaves only one group", () => {
  const onlyCustom = partitionSidebarLibraries({
    entries: customEntries,
    getId: (entry) => entry.id,
    isPinned: () => false,
    getGroup: (entry) => entry.group,
    hasCustomLibraries: true,
  });

  assert.equal(onlyCustom.grouped, true);
  assert.deepEqual(
    onlyCustom.groups.map((group) => group.id),
    ["custom"],
  );

  const allCustomPinned = partitionSidebarLibraries({
    entries: [...systemEntries.slice(0, 2), customEntries[0]],
    getId: (entry) => entry.id,
    isPinned: (id) => id === "repo-brand",
    getGroup: (entry) => entry.group,
    hasCustomLibraries: true,
  });

  assert.equal(allCustomPinned.grouped, true);
  assert.deepEqual(
    allCustomPinned.groups.map((group) => group.id),
    ["system"],
  );
});

test("slices collapsed logo stacks without a redundant +1 overflow badge", () => {
  assert.deepEqual(sliceCollapsedLogos(["a", "b", "c"]), {
    visible: ["a", "b", "c"],
    overflowCount: 0,
  });
  assert.deepEqual(sliceCollapsedLogos(["a", "b", "c", "d", "e"]), {
    visible: ["a", "b", "c", "d", "e"],
    overflowCount: 0,
  });
  assert.deepEqual(sliceCollapsedLogos(["a", "b", "c", "d", "e", "f"]), {
    visible: ["a", "b", "c", "d"],
    overflowCount: 2,
  });
  assert.deepEqual(
    sliceCollapsedLogos(["1", "2", "3", "4", "5", "6", "7", "8"]),
    {
      visible: ["1", "2", "3", "4"],
      overflowCount: 4,
    },
  );
});
