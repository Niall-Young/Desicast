import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import { PinFilled } from "@mingcute/react/core-filled";
import { RightRegular } from "@mingcute/react/core-regular";
import { IconButton } from "@/components/ui/icon-button";
import {
  partitionSidebarLibraries,
  sliceCollapsedLogos,
  type SidebarLibraryGroupId,
} from "./sidebar-library-groups";
import "./sidebar-library-navigation.css";

const COLLAPSED_STORAGE_KEY = "desicast.sidebar.collapsedGroups";

function readCollapsedGroups(): Record<SidebarLibraryGroupId, boolean> {
  const initial: Record<SidebarLibraryGroupId, boolean> = {
    system: false,
    custom: false,
  };
  try {
    const raw = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (!raw) return initial;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return initial;
    for (const item of parsed as unknown[]) {
      if (item === "system" || item === "custom") {
        initial[item] = true;
      }
    }
  } catch {
    return initial;
  }
  return initial;
}

function writeCollapsedGroups(
  state: Record<SidebarLibraryGroupId, boolean>,
): void {
  try {
    const collapsedIds = (
      Object.keys(state) as SidebarLibraryGroupId[]
    ).filter((id) => state[id]);
    window.localStorage.setItem(
      COLLAPSED_STORAGE_KEY,
      JSON.stringify(collapsedIds),
    );
  } catch {
    // Ignore storage unavailability in restricted environments.
  }
}

export function SidebarLibraryNavigation<Entry>({
  entries,
  getId,
  isPinned,
  onUnpin,
  hasCustomLibraries,
  getGroup,
  renderLogo,
  forceExpanded = false,
  pinnedLabel,
  unpinLabel,
  emptyLabel,
  heading,
  children,
}: {
  entries: readonly Entry[];
  getId: (entry: Entry) => string;
  isPinned: (id: string) => boolean;
  onUnpin: (id: string) => void;
  hasCustomLibraries: boolean;
  getGroup: (entry: Entry) => SidebarLibraryGroupId;
  renderLogo: (entry: Entry) => ReactNode;
  forceExpanded?: boolean;
  pinnedLabel: string;
  unpinLabel: string;
  emptyLabel: string;
  heading: ReactNode;
  children: (entry: Entry) => ReactNode;
}) {
  const [collapsedGroups, setCollapsedGroups] =
    useState<Record<SidebarLibraryGroupId, boolean>>(readCollapsedGroups);
  const [searchCollapsed, setSearchCollapsed] = useState<
    Partial<Record<SidebarLibraryGroupId, boolean>>
  >({});
  const groupsRef = useRef<HTMLDivElement>(null);

  // Width adaptation: as soon as one row cannot show its name in full beside the
  // count, the whole sidebar drops the counts so every name keeps the room.
  useLayoutEffect(() => {
    const root = groupsRef.current;
    if (!root) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      root.dataset.countsHidden = "false";
      const crowded = Array.from(
        root.querySelectorAll<HTMLElement>(".nav-item"),
      ).some((row) => {
        const name = row.querySelector<HTMLElement>(
          ":scope > span:nth-child(2)",
        );
        return name ? name.scrollWidth > name.clientWidth + 1 : false;
      });
      root.dataset.countsHidden = crowded ? "true" : "false";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    void document.fonts?.ready.then(measure);
    return () => {
      disposed = true;
      observer.disconnect();
    };
  });

  useEffect(() => {
    if (!forceExpanded) {
      setSearchCollapsed({});
    }
  }, [forceExpanded]);

  const { pinned, unpinned, grouped, groups } = partitionSidebarLibraries({
    entries,
    getId,
    isPinned,
    getGroup,
    hasCustomLibraries,
  });

  function setGroupOpen(id: SidebarLibraryGroupId, nextOpen: boolean) {
    if (forceExpanded) {
      setSearchCollapsed((previous) => ({ ...previous, [id]: !nextOpen }));
      return;
    }
    setCollapsedGroups((previous) => {
      const next = { ...previous, [id]: !nextOpen };
      writeCollapsedGroups(next);
      return next;
    });
  }

  return (
    <div className="sidebar-library-groups" ref={groupsRef}>
      {pinned.length > 0 && (
        <section aria-label={pinnedLabel}>
          <div className="library-heading">
            <span className="library-heading-title">{pinnedLabel}</span>
          </div>
          <div className="library-navigation">
            {pinned.map((entry) => {
              const id = getId(entry);
              return (
                <div className="pinned-library-row" key={id}>
                  {children(entry)}
                  <IconButton
                    className="pinned-library-unpin"
                    kind="plain"
                    size="sm"
                    aria-label={unpinLabel}
                    title={unpinLabel}
                    onClick={() => onUnpin(id)}
                  >
                    <PinFilled size={16} aria-hidden="true" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {heading}
      <div className="library-navigation">
        {grouped
          ? groups.map((group) => {
              const open = forceExpanded
                ? !searchCollapsed[group.id]
                : !collapsedGroups[group.id];
              const { visible, overflowCount } = sliceCollapsedLogos(
                group.entries,
              );
              return (
                <Collapsible.Root
                  key={group.id}
                  className="library-group"
                  data-testid={`library-group-${group.id}`}
                  open={open}
                  onOpenChange={(nextOpen) => setGroupOpen(group.id, nextOpen)}
                >
                  <Collapsible.Trigger
                    className="library-group-trigger"
                    data-testid={`library-group-trigger-${group.id}`}
                  >
                    <span className="library-group-leading">
                      <span
                        className="library-group-chevron-slot"
                        aria-hidden="true"
                      >
                        <RightRegular
                          size={16}
                          className="library-group-chevron"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="library-group-title">{group.label}</span>
                    </span>
                    <span
                      className="library-group-logos"
                      data-testid={`library-group-logos-${group.id}`}
                      data-visible={!open ? "true" : undefined}
                      aria-hidden="true"
                    >
                      {visible.map((entry) => (
                        <span
                          className="library-group-logo-item"
                          key={getId(entry)}
                        >
                          {renderLogo(entry)}
                        </span>
                      ))}
                      {overflowCount > 0 && (
                        <span className="library-group-logo-item library-group-logo-overflow">
                          +{overflowCount}
                        </span>
                      )}
                    </span>
                  </Collapsible.Trigger>
                  <Collapsible.Panel className="library-group-panel">
                    <div className="library-group-items">
                      {group.entries.map((entry) => (
                        <Fragment key={getId(entry)}>{children(entry)}</Fragment>
                      ))}
                    </div>
                  </Collapsible.Panel>
                </Collapsible.Root>
              );
            })
          : unpinned.map((entry) => (
              <Fragment key={getId(entry)}>{children(entry)}</Fragment>
            ))}
        {entries.length === 0 && (
          <p className="library-filter-empty">{emptyLabel}</p>
        )}
      </div>
    </div>
  );
}
