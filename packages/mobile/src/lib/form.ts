import { useCallback, useRef, useState } from 'react';
import type { z } from 'zod';
import { ApiError } from '../api/client';
import { toast } from '../ui/toast';

type Errors<T> = Partial<Record<keyof T & string, string>>;

/** Formulário com a mesma validação da API: os esquemas vêm de @carona/shared. */
export function useForm<S extends z.ZodType<object>, V extends Record<string, unknown>>(schema: S, initial: V, onSubmit: (data: z.output<S>) => Promise<unknown>) {
  const [values, setValues] = useState<V>(initial);
  const [errors, setErrors] = useState<Errors<V>>({});
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const set = useCallback(<K extends keyof V & string>(key: K, value: V[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }, []);

  const submit = async () => {
    if (busy.current) return;
    const result = schema.safeParse(values);
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const i of result.error.issues) next[String(i.path[0] ?? '_')] ??= i.message;
      setErrors(next as Errors<V>);
      if (next['_']) toast.error(next['_']);
      return;
    }
    busy.current = true;
    setSubmitting(true);
    setErrors({});
    try {
      await onSubmit(result.data as z.output<S>);
    } catch (e) {
      const fields = e instanceof ApiError ? e.fields : undefined;
      if (fields && Object.keys(fields).some((k) => k in values)) setErrors(fields as Errors<V>);
      else toast.error(errorMessage(e));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const field = <K extends keyof V & string>(key: K) => ({ value: String(values[key] ?? ''), onChangeText: (t: string) => set(key, t as V[K]), error: errors[key] });
  return { values, errors, set, submit, submitting, field };
}

export const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo deu errado. Tente de novo.');
