// Worker entrypoint. Only handlers may be exported from here (workerd rejects other named
// exports), so the app factory and constants live in app.ts.
import { createApp } from "./app.ts";

export default createApp();
