"use client";

import { useCallback, useEffect, useState } from "react";

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch("/api/admin" + path, options);
  if (response.status === 401) throw new Error("Ouvrez Review depuis l’administration Shopify.");
  if (response.status === 409) throw new Error("Cet avis a changé entre-temps. Actualisez la liste et réessayez.");
  if (!response.ok) throw new Error("L’opération a échoué. Vérifiez les champs, puis réessayez.");
  return response.json() as Promise<T>;
}

export function update(input: object) {
  return request("", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

type Loader<T> = (signal: AbortSignal) => Promise<T>;
type Result<T> = { value: T; error?: never } | { value?: never; error: string };

export function useRequest<T>(load: Loader<T>, revision = 0) {
  const [result, setResult] = useState<{ load: Loader<T>; revision: number; data: Result<T> }>();
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setResult({ load, revision, data: { value } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({
          load, revision, data: { error: error instanceof Error ? error.message : "Le chargement a échoué." },
        });
      },
    );
    return () => controller.abort();
  }, [load, revision]);
  return result?.load === load && result.revision === revision ? result.data : undefined;
}

export function useApi<T>(path: string, revision = 0) {
  const load = useCallback((signal: AbortSignal) => request<T>(path, { signal }), [path]);
  return useRequest(load, revision);
}

export const displayDate = (time: number) => new Intl.DateTimeFormat("fr-CA", { dateStyle: "medium" }).format(time);
export const displayAverage = (average: number | null | undefined) => average == null ? "—" :
  new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 }).format(average) + " / 5";
