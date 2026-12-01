// @type dialog
// @title Dialog
// @description Dialog with a backdrop, title, description and action.
// @doc https://headlessui.com/react/dialog

import { Button, Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { useState } from "react";

export default function Example() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white focus:outline-none data-hover:bg-zinc-700 dark:bg-white/10 dark:data-hover:bg-white/20"
      >
        Open dialog
      </Button>
      <Dialog
        open={isOpen}
        as="div"
        className="relative z-10 focus:outline-none"
        onClose={() => setIsOpen(false)}
      >
        <div className="fixed inset-0 z-10 w-screen overflow-y-auto bg-black/30">
          <div className="flex min-h-full items-center justify-center p-4">
            <DialogPanel
              transition
              className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl duration-300 ease-out data-closed:transform-[scale(95%)] data-closed:opacity-0 dark:bg-zinc-800"
            >
              <DialogTitle
                as="h3"
                className="text-base/7 font-medium text-zinc-900 dark:text-white"
              >
                Payment successful
              </DialogTitle>
              <p className="mt-2 text-sm/6 text-zinc-600 dark:text-white/50">
                Your payment has been successfully submitted. We’ve sent you an email with all of
                the details of your order.
              </p>
              <div className="mt-4">
                <Button
                  className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm/6 font-semibold text-white dark:bg-zinc-700"
                  onClick={() => setIsOpen(false)}
                >
                  Got it, thanks!
                </Button>
              </div>
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </>
  );
}
