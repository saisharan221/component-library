// @type data-table
// @title Table
// @description Team table from columns and a data source, with status tags and horizontal scroll.
// @doc https://ant.design/components/table

import type { TableProps } from "antd";
import { Table, Tag, Typography } from "antd";

interface Member {
  key: string;
  name: string;
  email: string;
  role: string;
  status: "Active" | "Invited" | "Suspended";
}

const statusColor = { Active: "green", Invited: "blue", Suspended: "default" } as const;

const columns: TableProps<Member>["columns"] = [
  { title: "Name", dataIndex: "name", key: "name", render: (name: string) => <b>{name}</b> },
  {
    title: "Email",
    dataIndex: "email",
    key: "email",
    render: (email: string) => <Typography.Text type="secondary">{email}</Typography.Text>,
  },
  { title: "Role", dataIndex: "role", key: "role" },
  {
    title: "Status",
    dataIndex: "status",
    key: "status",
    align: "right",
    render: (status: Member["status"]) => <Tag color={statusColor[status]}>{status}</Tag>,
  },
];

const data: Member[] = [
  { key: "1", name: "Olivia Martin", email: "olivia@acme.dev", role: "Owner", status: "Active" },
  { key: "2", name: "Jackson Lee", email: "jackson@acme.dev", role: "Admin", status: "Active" },
  {
    key: "3",
    name: "Isabella Nguyen",
    email: "isabella@acme.dev",
    role: "Member",
    status: "Invited",
  },
  { key: "4", name: "William Kim", email: "will@acme.dev", role: "Viewer", status: "Suspended" },
];

export default function App() {
  return (
    <Table<Member>
      columns={columns}
      dataSource={data}
      pagination={false}
      size="middle"
      bordered
      scroll={{ x: 520 }}
      style={{ width: "100%", maxWidth: 640 }}
    />
  );
}
