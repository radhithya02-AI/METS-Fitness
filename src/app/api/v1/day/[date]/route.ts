import { getApi } from "@/server/runtime";

export const GET = async (request: Request, { params }: { params: Promise<{ date: string }> }) =>
  getApi().day(request, (await params).date);
