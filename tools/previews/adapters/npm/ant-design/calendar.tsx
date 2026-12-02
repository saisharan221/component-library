// @type calendar
// @title Calendar card
// @description Card-sized Calendar (fullscreen={false}) with a selected day, in a bordered box.
// @doc https://ant.design/components/calendar
import { Calendar, theme } from "antd";
import dayjs from "dayjs";

export default function App() {
  const { token } = theme.useToken();
  return (
    <div
      style={{
        width: 320,
        maxWidth: "100%",
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
      }}
    >
      <Calendar fullscreen={false} defaultValue={dayjs("2026-05-14")} />
    </div>
  );
}
