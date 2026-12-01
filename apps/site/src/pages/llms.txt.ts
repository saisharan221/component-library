import { llms } from "@/lib/llms";
export const GET = () => new Response(llms(false), { headers: { "content-type": "text/plain; charset=utf-8" } });
