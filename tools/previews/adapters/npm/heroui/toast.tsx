// @type toast
// @title Toast
// @description toast() with Toast.Provider at the top: a title, description and undo action.
// @doc https://heroui.com/docs/react/components/toast
import { Button, Toast, toast } from "@heroui/react";
import { useEffect, useRef } from "react";

const show = (timeout: number) => {
  const id = toast("Event created", {
    description: "Sunday, May 17, 2026 at 9:00 AM",
    actionProps: { children: "Undo", onPress: () => toast.close(id), variant: "tertiary" },
    timeout,
  });
};

export default function Default() {
  // Show one on load so the comparison has a toast to look at; the button shows more.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    show(0);
  }, []);
  return (
    <div style={{ paddingTop: 144 }}>
      <Toast.Provider placement="top" />
      <Button variant="secondary" onPress={() => show(5000)}>
        Show toast
      </Button>
    </div>
  );
}
