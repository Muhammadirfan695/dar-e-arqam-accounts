"use client";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { mutate } from "@/actions/manage";
import type { ActionResult } from "@/lib/validation";
import { Button } from "./ui/button";
const initial: ActionResult = { ok: false, message: "" };
export function ActionForm({
  operation,
  id,
  action = mutate,
  label = "Save changes",
  children,
  className = "form-grid",
  goTo,
  confirm,
}: {
  operation?: string;
  id?: string;
  action?: (state: ActionResult, form: FormData) => Promise<ActionResult>;
  label?: string;
  children: React.ReactNode;
  className?: string;
  goTo?: string;
  confirm?: string;
}) {
  const [state, dispatch, pending] = useActionState(action, initial);
  const router = useRouter();
  useEffect(() => {
    if (!state.message) return;
    if (state.ok) {
      toast.success(state.message);
      if (goTo) router.push(state.id ? goTo.replace(":id", state.id) : goTo);
      router.refresh();
    } else toast.error(state.message);
  }, [state, router, goTo]);
  return (
    <form
      action={dispatch}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {operation && <input type="hidden" name="operation" value={operation} />}
      {id && <input type="hidden" name="id" value={id} />}
      <fieldset disabled={pending} className="contents">
        {children}
        <div className="col-span-full flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant={operation === "delete" ? "destructive" : "default"}
            disabled={pending}
          >
            {pending ? "Saving…" : label}
          </Button>
          <p
            role="status"
            className={
              state.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"
            }
          >
            {state.message}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
export function DeleteButton({ entity, id }: { entity: string; id: string }) {
  return (
    <ActionForm
      operation="delete"
      id={id}
      label="Delete"
      className="inline-block"
      confirm="Delete this record? Records with history cannot be deleted."
    >
      <input type="hidden" name="entity" value={entity} />
    </ActionForm>
  );
}
