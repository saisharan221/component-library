// @type toast
// @title Notification
// @description notification.useNotification at the top centre, with a title, description and undo button.
// @doc https://ant.design/components/notification
import { Button, notification } from "antd";
import { useEffect, useRef } from "react";

export default function App() {
  const [api, contextHolder] = notification.useNotification();
  const show = (duration: number) => {
    const key = `event-${Date.now()}`;
    api.open({
      key,
      title: "Event created",
      description: "Sunday, May 17, 2026 at 9:00 AM",
      placement: "top",
      duration,
      actions: (
        <Button type="primary" size="small" onClick={() => api.destroy(key)}>
          Undo
        </Button>
      ),
    });
  };
  // Show one on load so the comparison has a toast to look at; the button shows more.
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    show(0);
  });
  return (
    <div style={{ paddingTop: 144 }}>
      {contextHolder}
      <Button onClick={() => show(4.5)}>Show toast</Button>
    </div>
  );
}
