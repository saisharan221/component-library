// @type toast
// @title Message
// @description Global success message via message.useMessage.
// @doc https://ant.design/components/message
import { Button, message } from "antd";

export default function App() {
  const [messageApi, contextHolder] = message.useMessage();
  return (
    <>
      {contextHolder}
      <Button onClick={() => messageApi.info("Hello, Ant Design!")}>Display normal message</Button>
    </>
  );
}
