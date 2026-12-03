// @type toast
// @title Notification
// @description notifications.show from @mantine/notifications, top centre, with a title and message.
// @doc https://mantine.dev/x/notifications/
import { Button } from "@mantine/core";
import { Notifications, notifications } from "@mantine/notifications";
import { useEffect, useRef } from "react";

const show = (autoClose: number | false) =>
  notifications.show({
    title: "Event created",
    message: "Sunday, May 17, 2026 at 9:00 AM",
    autoClose,
  });

export default function Demo() {
  // Show one on load so the comparison has a toast to look at; the button shows more.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    show(false);
  }, []);
  return (
    <div style={{ paddingTop: 144 }}>
      <Notifications position="top-center" />
      <Button variant="default" onClick={() => show(4000)}>
        Show toast
      </Button>
    </div>
  );
}
