// Ant Design setup: ConfigProvider with the dark algorithm for dark mode (https://ant.design/docs/react/customize-theme).
import type { ReactNode } from "react";
import { ConfigProvider, theme } from "antd";

const dark = document.documentElement.classList.contains("dark");

export default function Provider({ children }: { children: ReactNode }) {
  return <ConfigProvider theme={{ algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm }}>{children}</ConfigProvider>;
}
