// Ant Design setup: ConfigProvider with the dark algorithm for dark mode (https://ant.design/docs/react/customize-theme).

import { ConfigProvider, theme } from "antd";
import type { ReactNode } from "react";

const dark = document.documentElement.classList.contains("dark");

export default function Provider({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider theme={{ algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      {children}
    </ConfigProvider>
  );
}
