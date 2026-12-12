import { getApi } from "@/server/runtime";

type Ctx = { params: Promise<{ entity: string }> };

export const GET = async (request: Request, { params }: Ctx) => getApi().list(request, (await params).entity);
export const POST = async (request: Request, { params }: Ctx) => getApi().create(request, (await params).entity);
