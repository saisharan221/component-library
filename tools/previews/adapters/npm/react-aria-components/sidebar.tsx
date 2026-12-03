// @type sidebar
// @title Navigation tree sidebar
// @description NavigationTree as a sidebar: workspace header, a section of page links and settings, current page from the URL.
// @doc https://react-spectrum.adobe.com/react-aria/NavigationTree.html
import {
  Calendar,
  ChartColumn,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  NavigationTree,
  NavigationTreeHeader,
  NavigationTreeItem,
  NavigationTreeItemContent,
  NavigationTreeSection,
} from "react-aria-components";

const pages = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Projects", icon: FolderKanban },
  { label: "Tasks", icon: ListTodo },
  { label: "Calendar", icon: Calendar },
  { label: "Reports", icon: ChartColumn },
];
const href = (label: string) => `#${label.toLowerCase()}`;
const item =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm text-zinc-700 outline-none data-current:bg-zinc-100 data-current:font-medium data-current:text-zinc-900 data-focus-visible:outline-2 data-focus-visible:outline-blue-600 data-hovered:bg-zinc-100 dark:text-zinc-300 dark:data-current:bg-zinc-800 dark:data-current:text-zinc-50 dark:data-hovered:bg-zinc-800";

function useRoute(fallback: string) {
  const [route, setRoute] = useState(location.hash || fallback);
  useEffect(() => {
    const onChange = () => setRoute(location.hash || fallback);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, [fallback]);
  return route;
}

export default function Sidebar() {
  const route = useRoute(href("Dashboard"));
  const current = [...pages, { label: "Settings" }].find((p) => href(p.label) === route);
  return (
    <div className="flex h-[420px] w-full max-w-[720px] overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2 p-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-semibold text-white">
            A
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Acme Inc</p>
            <p className="text-xs text-zinc-500">Enterprise</p>
          </div>
        </div>
        <NavigationTree aria-label="Main" selectedRoute={route} className="flex-1 outline-none">
          <NavigationTreeSection>
            <NavigationTreeHeader className="px-2 pt-3 pb-1 text-xs font-medium text-zinc-500">
              Platform
            </NavigationTreeHeader>
            {pages.map(({ label, icon: Icon }) => (
              <NavigationTreeItem
                key={label}
                id={label}
                href={href(label)}
                textValue={label}
                className={item}
              >
                <NavigationTreeItemContent>
                  <Icon className="size-4 shrink-0" />
                  {label}
                </NavigationTreeItemContent>
              </NavigationTreeItem>
            ))}
          </NavigationTreeSection>
        </NavigationTree>
        <NavigationTree aria-label="Account" selectedRoute={route} className="outline-none">
          <NavigationTreeItem
            id="Settings"
            href={href("Settings")}
            textValue="Settings"
            className={item}
          >
            <NavigationTreeItemContent>
              <Settings className="size-4 shrink-0" />
              Settings
            </NavigationTreeItemContent>
          </NavigationTreeItem>
        </NavigationTree>
      </aside>
      <main className="min-w-0 flex-1 p-6">
        <h2 className="truncate text-lg font-semibold">{current?.label ?? "Dashboard"}</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Welcome back. Here is what is happening across your projects.
        </p>
      </main>
    </div>
  );
}
