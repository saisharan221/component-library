// @type toast
// @title Toast
// @description UNSTABLE_ToastRegion with a global UNSTABLE_ToastQueue, at the top: title, description, undo and close.
// @doc https://react-spectrum.adobe.com/react-aria/Toast.html
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  Button,
  Text,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from "react-aria-components";

interface MyToastContent {
  title: string;
  description?: string;
}

// A global queue: call queue.add() from anywhere.
const queue = new ToastQueue<MyToastContent>();

const show = (timeout?: number) =>
  queue.add(
    { title: "Event created", description: "Sunday, May 17, 2026 at 9:00 AM" },
    timeout ? { timeout } : undefined,
  );

export default function Example() {
  // Show one on load so the comparison has a toast to look at; the button shows more.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    show();
  }, []);
  return (
    <div style={{ paddingTop: 144 }}>
      <ToastRegion
        queue={queue}
        className="fixed top-4 left-1/2 z-50 flex w-[min(24rem,calc(100%-2rem))] -translate-x-1/2 flex-col gap-2 outline-none"
      >
        {({ toast }) => (
          <Toast
            toast={toast}
            className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-4 text-zinc-900 shadow-lg outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <ToastContent className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Text slot="title" className="text-sm font-semibold">
                {toast.content.title}
              </Text>
              {toast.content.description && (
                <Text slot="description" className="text-sm text-zinc-500 dark:text-zinc-400">
                  {toast.content.description}
                </Text>
              )}
            </ToastContent>
            <Button
              onPress={() => queue.close(toast.key)}
              className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white outline-none dark:bg-zinc-100 dark:text-zinc-900"
            >
              Undo
            </Button>
            <Button
              slot="close"
              aria-label="Close"
              className="rounded-md p-1 text-zinc-500 outline-none data-hovered:bg-zinc-100 dark:data-hovered:bg-zinc-800"
            >
              <X className="size-4" />
            </Button>
          </Toast>
        )}
      </ToastRegion>
      <Button
        onPress={() => show(5000)}
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-blue-600 data-pressed:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        Show toast
      </Button>
    </div>
  );
}
