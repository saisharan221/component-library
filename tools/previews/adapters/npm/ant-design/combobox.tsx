// @type combobox
// @title AutoComplete
// @description AutoComplete with options derived from the typed text.
// @doc https://ant.design/components/auto-complete

import { AutoComplete } from "antd";
import { useState } from "react";

const mockVal = (str: string, repeat = 1) => ({ value: str.repeat(repeat) });

export default function App() {
  const [options, setOptions] = useState<{ value: string }[]>([]);
  const getPanelValue = (searchText: string) =>
    !searchText ? [] : [mockVal(searchText), mockVal(searchText, 2), mockVal(searchText, 3)];
  return (
    <AutoComplete
      options={options}
      style={{ width: 240 }}
      onSearch={(text) => setOptions(getPanelValue(text))}
      placeholder="input here"
    />
  );
}
