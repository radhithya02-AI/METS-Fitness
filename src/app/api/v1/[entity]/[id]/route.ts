import { getApi } from "@/server/runtime";

type Ctx = { params: Promise<{ entity: string; id: string }> };

export const GET = async (request: Request, { params }: Ctx) => {
  const { entity, id } = await params;
  return getApi().get(request, entity, id);
};
export const PATCH = async (request: Request, { params }: Ctx) => {
  const { entity, id } = await params;
  return getApi().update(request, entity, id);
};
export const DELETE = async (request: Request, { params }: Ctx) => {
  const { entity, id } = await params;
  return getApi().remove(request, entity, id);
};
