import { getApi } from "@/server/runtime";

export const GET = (request: Request) => getApi().assistStatus(request);
