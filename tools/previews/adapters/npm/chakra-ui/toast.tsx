// @type toast
// @title Toast
// @description Toaster from the Chakra CLI snippet, placed at the top, with a title, description and undo action.
// @doc https://chakra-ui.com/docs/components/toast
import {
  Button,
  Toaster as ChakraToaster,
  createToaster,
  Portal,
  Spinner,
  Stack,
  Toast,
} from "@chakra-ui/react";
import { useEffect, useRef } from "react";

// `npx @chakra-ui/cli snippet add toaster`, with the placement set to the top.
const toaster = createToaster({ placement: "top", pauseOnPageIdle: true });

function Toaster() {
  return (
    <Portal>
      <ChakraToaster toaster={toaster} insetInline={{ mdDown: "4" }}>
        {(toast) => (
          <Toast.Root width={{ md: "sm" }}>
            {toast.type === "loading" ? (
              <Spinner size="sm" color="blue.solid" />
            ) : (
              <Toast.Indicator />
            )}
            <Stack gap="1" flex="1" maxWidth="100%">
              {toast.title && <Toast.Title>{toast.title}</Toast.Title>}
              {toast.description && <Toast.Description>{toast.description}</Toast.Description>}
            </Stack>
            {toast.action && <Toast.ActionTrigger>{toast.action.label}</Toast.ActionTrigger>}
            {toast.closable && <Toast.CloseTrigger />}
          </Toast.Root>
        )}
      </ChakraToaster>
    </Portal>
  );
}

const show = (duration: number) =>
  toaster.create({
    title: "Event created",
    description: "Sunday, May 17, 2026 at 9:00 AM",
    duration,
    closable: true,
    action: { label: "Undo", onClick: () => {} },
  });

export default function ToastDemo() {
  // Show one on load so the comparison has a toast to look at; the button shows more. The
  // Toaster mounts through a Portal after this first render, so wait a tick for it.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    setTimeout(() => show(Number.POSITIVE_INFINITY), 50);
  }, []);
  return (
    <div style={{ paddingTop: 144 }}>
      <Toaster />
      <Button variant="outline" size="sm" onClick={() => show(5000)}>
        Show toast
      </Button>
    </div>
  );
}
