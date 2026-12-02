// @type data-table
// @title Table
// @description Accessible Table with row selection, a row header column and status pills.
// @doc https://react-spectrum.adobe.com/react-aria/Table.html
import { Cell, Column, Row, Table, TableBody, TableHeader } from "react-aria-components";

const rows = [
  {
    id: "olivia",
    name: "Olivia Martin",
    email: "olivia@acme.dev",
    role: "Owner",
    status: "Active",
  },
  {
    id: "jackson",
    name: "Jackson Lee",
    email: "jackson@acme.dev",
    role: "Admin",
    status: "Active",
  },
  {
    id: "isabella",
    name: "Isabella Nguyen",
    email: "isabella@acme.dev",
    role: "Member",
    status: "Invited",
  },
  {
    id: "william",
    name: "William Kim",
    email: "will@acme.dev",
    role: "Viewer",
    status: "Suspended",
  },
] as const;

const pill = {
  Active:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
  Invited: "bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400",
  Suspended: "bg-zinc-100 text-zinc-600 ring-zinc-500/20 dark:bg-zinc-500/10 dark:text-zinc-400",
} as const;

const column =
  "px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 outline-none dark:text-zinc-400";
const cell = "px-4 py-3 outline-none";

export default function Example() {
  return (
    <div className="w-full max-w-[640px] overflow-x-auto rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
      <Table
        aria-label="Team members"
        selectionMode="multiple"
        defaultSelectedKeys={["jackson"]}
        className="w-full min-w-[520px] border-collapse"
      >
        <TableHeader className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
          <Column isRowHeader className={column}>
            Name
          </Column>
          <Column className={column}>Email</Column>
          <Column className={column}>Role</Column>
          <Column className={`${column} text-right`}>Status</Column>
        </TableHeader>
        <TableBody items={rows}>
          {(row) => (
            <Row
              id={row.id}
              className="cursor-default border-b border-zinc-100 outline-none last:border-0 data-hovered:bg-zinc-50 data-selected:bg-blue-50 dark:border-zinc-800 dark:data-hovered:bg-zinc-800/60 dark:data-selected:bg-blue-500/10"
            >
              <Cell className={`${cell} font-medium`}>{row.name}</Cell>
              <Cell className={`${cell} text-zinc-500 dark:text-zinc-400`}>{row.email}</Cell>
              <Cell className={cell}>{row.role}</Cell>
              <Cell className={`${cell} text-right`}>
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${pill[row.status]}`}
                >
                  {row.status}
                </span>
              </Cell>
            </Row>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
