// @type tabs
// @title Tabs
// @description Tab group with recent, popular and trending posts.
// @doc https://headlessui.com/react/tabs
import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";

const categories = [
  {
    name: "Recent",
    posts: ["Does drinking coffee make you smarter?", "So you've bought coffee... now what?"],
  },
  {
    name: "Popular",
    posts: [
      "Is tech making coffee better or worse?",
      "The most innovative things happening in coffee",
    ],
  },
  {
    name: "Trending",
    posts: [
      "Ask Me Anything: 10 answers to your questions about coffee",
      "The worst advice we've ever heard about coffee",
    ],
  },
];

export default function Example() {
  return (
    <div className="w-full max-w-md">
      <TabGroup>
        <TabList className="flex gap-4">
          {categories.map(({ name }) => (
            <Tab
              key={name}
              className="rounded-full px-3 py-1 text-sm/6 font-semibold text-zinc-900 focus:outline-none data-hover:bg-zinc-100 data-selected:bg-zinc-200 dark:text-white dark:data-hover:bg-white/5 dark:data-selected:bg-white/10"
            >
              {name}
            </Tab>
          ))}
        </TabList>
        <TabPanels className="mt-3">
          {categories.map(({ name, posts }) => (
            <TabPanel key={name} className="rounded-xl bg-zinc-50 p-3 dark:bg-white/5">
              <ul>
                {posts.map((post) => (
                  <li
                    key={post}
                    className="rounded-md p-3 text-sm/6 font-semibold text-zinc-900 dark:text-white"
                  >
                    {post}
                  </li>
                ))}
              </ul>
            </TabPanel>
          ))}
        </TabPanels>
      </TabGroup>
    </div>
  );
}
