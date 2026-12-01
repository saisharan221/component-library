// @type dialog
// @title Modal dialog
// @description DialogTrigger opening a sign-up form in a Modal.
// @doc https://react-spectrum.adobe.com/react-aria/Modal.html
import {
  Button,
  Dialog,
  DialogTrigger,
  Heading,
  Input,
  Label,
  Modal,
  ModalOverlay,
  TextField,
} from "react-aria-components";

export default function Example() {
  return (
    <DialogTrigger>
      <Button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white outline-none data-pressed:bg-blue-700">
        Sign up…
      </Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 flex items-center justify-center bg-black/40 p-4"
      >
        <Modal className="w-full max-w-sm rounded-xl bg-white p-6 text-zinc-900 shadow-xl dark:bg-zinc-900 dark:text-zinc-100">
          <Dialog className="outline-none">
            {({ close }) => (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  close();
                }}
              >
                <Heading slot="title" className="text-lg font-semibold">
                  Sign up
                </Heading>
                <TextField autoFocus className="flex flex-col gap-1">
                  <Label className="text-sm">First Name</Label>
                  <Input className="rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700" />
                </TextField>
                <TextField className="flex flex-col gap-1">
                  <Label className="text-sm">Last Name</Label>
                  <Input className="rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700" />
                </TextField>
                <Button
                  type="submit"
                  className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                >
                  Submit
                </Button>
              </form>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
