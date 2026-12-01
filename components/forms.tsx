"use client";
import { useActionState, useId, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { mutate } from "@/actions/manage";
import type { ActionResult } from "@/lib/validation";
import { Button } from "./ui/button";
import { announceDataChange } from "./data-refresh";
import { deleteMessages, type DeleteEntity } from "@/lib/delete-policy";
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
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmedOnce = useRef(false);
  const dialogTitle = useId();
  const [state, dispatch, pending] = useActionState(
    async (previous: ActionResult, form: FormData) => {
      const result = await action(previous, form);
      // Run before the deleted row/form is unmounted by the Server Action response.
      if (result.ok) {
        toast.success(result.message);
        announceDataChange();
        if (goTo)
          router.push(result.id ? goTo.replace(":id", result.id) : goTo);
        router.refresh();
      } else toast.error(result.message);
      return result;
    },
    initial,
  );
  return (
    <>
      <form
        ref={formRef}
        action={dispatch}
        className={className}
        onSubmit={(e) => {
          if (confirm && !confirmedOnce.current) {
            e.preventDefault();
            dialogRef.current?.showModal();
            return;
          }
          confirmedOnce.current = false;
        }}
      >
        {operation && (
          <input type="hidden" name="operation" value={operation} />
        )}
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
      {confirm && (
        <dialog
          ref={dialogRef}
          className="delete-dialog"
          aria-labelledby={dialogTitle}
        >
          <h2 id={dialogTitle}>Permanently delete this record?</h2>
          <p>{confirm}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                confirmedOnce.current = true;
                dialogRef.current?.close();
                formRef.current?.requestSubmit();
              }}
            >
              Delete permanently
            </Button>
          </div>
        </dialog>
      )}
    </>
  );
}
export function DeleteButton({
  entity,
  id,
  goTo,
}: {
  entity: DeleteEntity;
  id: string;
  goTo?: string;
}) {
  const destinations: Record<DeleteEntity, string> = {
    student: "/students",
    voucher: "/fees",
    staff: "/staff",
    salary: "/salaries",
    expense: "/expenses",
    book: "/inventory",
    class: "/settings?tab=classes",
    feeCategory: "/settings?tab=fees",
    expenseCategory: "/settings?tab=expenses",
  };
  return (
    <ActionForm
      operation="delete"
      id={id}
      label="Delete"
      className="inline-block"
      confirm={`Are you sure? ${deleteMessages[entity]} This cannot be undone.`}
      goTo={goTo ?? destinations[entity]}
    >
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="confirmed" value="yes" />
    </ActionForm>
  );
}
