"use client";

import { useState } from "react";
import { ENTITIES, type EntityName, type EntityValue } from "@/domain/entities";
import { fail, parseWith, type AppError, type Result } from "@/domain/result";
import { api, type EntityClient, type Saved } from "./api-client";

type SaveState = { saving: boolean; error: AppError | null };

/**
 * Validates a form value with the entity's schema, then creates it or, given the stored version,
 * updates it. Field errors come back on `error.fieldErrors` keyed by path, e.g. `items.0.kcal`.
 */
export function useSave<E extends EntityName>(entity: E) {
  const [state, setState] = useState<SaveState>({ saving: false, error: null });

  async function save(value: unknown, version?: number): Promise<Result<Saved<E>>> {
    const parsed = parseWith(ENTITIES[entity].schema, value) as Result<EntityValue<E>>;
    if (!parsed.ok) {
      setState({ saving: false, error: parsed.error });
      return parsed;
    }
    setState({ saving: true, error: null });
    const client: EntityClient<E> = api[entity];
    const r = await (version === undefined ? client.create(parsed.value) : client.update(version, parsed.value)).catch(() =>
      fail<Saved<E>>("network", "Can't reach the server. Check your connection."),
    );
    setState({ saving: false, error: r.ok ? null : r.error });
    return r;
  }

  async function remove(stored: { id: string; version: number }): Promise<boolean> {
    setState({ saving: true, error: null });
    const r = await api[entity].remove(stored);
    setState({ saving: false, error: r.ok ? null : r.error });
    return r.ok;
  }

  const fieldError = (path: string): string[] | undefined => state.error?.fieldErrors?.[path];

  return { ...state, save, remove, fieldError, clearError: () => setState((s) => ({ ...s, error: null })) };
}
