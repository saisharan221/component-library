// @type tabs
// @title Tabs
// @description Tabs with founding, Fellowship and Return of the King panels.
// @doc https://react-spectrum.adobe.com/react-aria/Tabs.html
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";

const tab =
  "cursor-default rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 outline-none data-hovered:text-zinc-900 data-selected:bg-white data-selected:text-zinc-900 data-selected:shadow dark:text-zinc-400 dark:data-hovered:text-zinc-100 dark:data-selected:bg-zinc-700 dark:data-selected:text-white";

export default function Example() {
  return (
    <Tabs className="w-[420px]">
      <TabList
        aria-label="History of Ancient Rome"
        className="flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
      >
        <Tab id="FoR" className={tab}>
          Founding of Rome
        </Tab>
        <Tab id="MaR" className={tab}>
          Monarchy and Republic
        </Tab>
        <Tab id="Emp" className={tab}>
          Empire
        </Tab>
      </TabList>
      <TabPanel id="FoR" className="p-3 text-sm text-zinc-700 dark:text-zinc-300">
        Arma virumque cano, Troiae qui primus ab oris.
      </TabPanel>
      <TabPanel id="MaR" className="p-3 text-sm text-zinc-700 dark:text-zinc-300">
        Senatus Populusque Romanus.
      </TabPanel>
      <TabPanel id="Emp" className="p-3 text-sm text-zinc-700 dark:text-zinc-300">
        Alea jacta est.
      </TabPanel>
    </Tabs>
  );
}
