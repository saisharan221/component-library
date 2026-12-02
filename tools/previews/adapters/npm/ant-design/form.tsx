// @type form
// @title Form
// @description Vertical invite form with built-in validation rules, a role select and a checkbox.
// @doc https://ant.design/components/form
import { Button, Checkbox, Flex, Form, Input, Select, Typography } from "antd";
import { useState } from "react";

interface Values {
  name: string;
  email: string;
  role: string;
  notify: boolean;
}

export default function App() {
  const [form] = Form.useForm<Values>();
  const [sent, setSent] = useState(false);
  return (
    <Form<Values>
      form={form}
      layout="vertical"
      requiredMark
      initialValues={{ name: "Ada Lovelace", role: "member", notify: true }}
      onFinish={() => setSent(true)}
      onFinishFailed={() => setSent(false)}
      style={{ width: "100%", maxWidth: 380 }}
    >
      <Typography.Title level={4} style={{ marginTop: 0, marginBottom: 4 }}>
        Invite a teammate
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        They will get an email with a link to join the workspace.
      </Typography.Paragraph>
      <Form.Item
        label="Full name"
        name="name"
        rules={[{ required: true, message: "Name is required" }]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label="Email"
        name="email"
        rules={[
          { required: true, message: "Email is required" },
          { type: "email", message: "Enter a valid email address" },
        ]}
      >
        <Input placeholder="ada@example.com" />
      </Form.Item>
      <Form.Item label="Role" name="role">
        <Select
          options={[
            { value: "admin", label: "Admin" },
            { value: "member", label: "Member" },
            { value: "viewer", label: "Viewer" },
          ]}
        />
      </Form.Item>
      <Form.Item name="notify" valuePropName="checked">
        <Checkbox>Send me a copy of the invite</Checkbox>
      </Form.Item>
      <Flex gap={8} justify="flex-end">
        <Button htmlType="button" onClick={() => form.resetFields()}>
          Cancel
        </Button>
        <Button type="primary" htmlType="submit">
          {sent ? "Invite sent" : "Send invite"}
        </Button>
      </Flex>
    </Form>
  );
}
