"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveGuestCorrection } from "@/app/actions";
import { FormSubmitButton } from "./form-submit-button";
import { PencilIcon, TrashIcon } from "./icons";
import type { CheckInGuest } from "@/domain/types";

const fields: Array<{ key: keyof CheckInGuest; label: string; type?: string; wide?: boolean }> = [
  { key: "firstName", label: "Jméno" }, { key: "lastName", label: "Příjmení" },
  { key: "birthDate", label: "Datum narození", type: "date" }, { key: "nationality", label: "Státní občanství" },
  { key: "travelDocumentType", label: "Typ dokladu" }, { key: "travelDocumentNumber", label: "Číslo dokladu" },
  { key: "visaOrResidence", label: "Vízum / pobytové oprávnění", wide: true },
  { key: "foreignAddress", label: "Úplná adresa bydliště", wide: true }, { key: "purposeOfStay", label: "Účel pobytu", wide: true },
];

export function GuestRowActions({ guest, index, registrationId, revision, reported, placement = "desktop" }: {
  guest: CheckInGuest; index: number; registrationId: string; revision: string; reported: boolean; placement?: "mobile" | "desktop";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [operation, setOperation] = useState<"edit" | "delete">("edit");
  const [state, action, pending] = useActionState(saveGuestCorrection, { error: "", success: false });
  useEffect(() => { if (state.success) dialog.current?.close(); }, [state.success]);
  const open = (mode: "edit" | "delete") => { setOperation(mode); dialog.current?.showModal(); };
  return <div className={`guest-row-actions guest-row-actions-${placement} print-hide`}>
    <button className="guest-action-edit" type="button" title="Upravit údaje" aria-label="Upravit údaje hosta" onClick={() => open("edit")}><PencilIcon/></button>
    <button className="guest-action-delete" type="button" title="Smazat hosta" aria-label="Smazat hosta" onClick={() => open("delete")}><TrashIcon/></button>
    <dialog ref={dialog} className="guest-correction-dialog" onCancel={event => { if (pending) event.preventDefault(); }}>
      <form action={action} key={operation}>
        <input type="hidden" name="registrationId" value={registrationId}/><input type="hidden" name="revision" value={revision}/><input type="hidden" name="index" value={index}/><input type="hidden" name="operation" value={operation}/>
        <header><div><h2>{operation === "edit" ? "Upravit údaje hosta" : "Smazat hosta?"}</h2><p>{guest.firstName} {guest.lastName}</p></div><button className="guest-dialog-close" type="button" aria-label="Zavřít" disabled={pending} onClick={() => dialog.current?.close()}>×</button></header>
        {operation === "edit" ? <div className="guest-correction-fields">{fields.map(field => <label className={field.wide ? "wide" : undefined} key={field.key}><span>{field.label}</span><input name={field.key} type={field.type ?? "text"} defaultValue={guest[field.key]} maxLength={1000} required/></label>)}</div> : <p className="guest-delete-warning">Tento záznam bude odstraněn z domovní knihy. Počet rezervovaných osob se nezmění; původní check-in odkaz se znovu otevře pro chybějící údaje. Ostatní hosté zůstanou beze změny.</p>}
        {reported && <p className="guest-delete-warning">Pobyt už byl hlášen do UbyPortu. Po změně bude nutné opravit hlášení i tam.</p>}
        {state.error && <p className="guest-correction-error" role="alert">{state.error}</p>}
        <footer><button className="button secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Zrušit</button><FormSubmitButton pendingText={operation === "edit" ? "Ukládám…" : "Mažu…"} className={operation === "delete" ? "button guest-delete-confirm" : "button"}>{operation === "edit" ? "Uložit změny" : "Smazat záznam"}</FormSubmitButton></footer>
      </form>
    </dialog>
  </div>;
}
