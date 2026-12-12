import { getApi } from "@/server/runtime";

export const POST = async (request: Request, { params }: { params: Promise<{ task: string }> }) => getApi().assist(request, (await params).task);
