// @type accordion
// @title Disclosure
// @description Two disclosures (FAQ style), the first open.
// @doc https://headlessui.com/react/disclosure
import { Disclosure, DisclosureButton, DisclosurePanel } from "@headlessui/react";

const faqs = [
  {
    q: "What is your refund policy?",
    a: "If you're unhappy with your purchase, we'll refund you in full.",
  },
  { q: "Do you offer technical support?", a: "No." },
];

export default function Example() {
  return (
    <div className="w-full max-w-lg divide-y divide-zinc-200 rounded-xl bg-zinc-50 dark:divide-white/5 dark:bg-white/5">
      {faqs.map((f, i) => (
        <Disclosure key={f.q} as="div" className="p-6" defaultOpen={i === 0}>
          <DisclosureButton className="group flex w-full items-center justify-between">
            <span className="text-sm/6 font-medium text-zinc-900 dark:text-white">{f.q}</span>
            <span className="text-zinc-500 group-data-open:rotate-180 dark:text-white/60">▾</span>
          </DisclosureButton>
          <DisclosurePanel className="mt-2 text-sm/5 text-zinc-600 dark:text-white/50">
            {f.a}
          </DisclosurePanel>
        </Disclosure>
      ))}
    </div>
  );
}
