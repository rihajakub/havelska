"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  addCleaningSupply,
  addStay,
  addSupplyTask,
  adjustCleaningSupply,
  clearTaxSettlement,
  completeSupplyTask,
  completeTaxSettlement,
  createCheckInRegistration,
  correctCheckInGuest,
  markCheckInReported,
  markStayMessageSent,
  replaceAirbnbStays,
  recordAirbnbSync,
  revokeCheckInRegistration,
  saveCommunicationTemplates,
  submitCheckInRegistration,
  toggleStayChecklist,
  updateCheckInTemplate,
  updateGuestGuideContent,
  updateLinenInventory,
  updateStayGuests,
  updateStayOperation,
  updateStayTaxExemption,
  updateTaxSettlement,
} from "@/data/repository";
import { parseAirbnbCalendarResult } from "@/data/airbnb";
import {
  normalizeTravelDocumentNumber,
  travelDocumentNumberError,
} from "@/data/document-validation";
import {
  passwordSessionToken,
  googleSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/session";
import { GuestCorrectionError, GuestSubmissionError } from "@/domain/check-in-guests";
import { ageOn } from "@/domain/tax-report";
import { STOCK_STATES } from "@/domain/inventory";
import type {
  CheckInGuest,
  CheckInTemplate,
  CommunicationTemplate,
  GuestGuideContent,
  MessageTemplateId,
  StayChecklistItem,
} from "@/domain/types";

async function assertDashboardWriteAllowed() {
  if (process.env.VERCEL && process.env.ENABLE_PRODUCTION_APP !== "true")
    throw new Error("Produkční provoz není povolen.");
  if (!process.env.VERCEL && process.env.LOCAL_DEV_BYPASS_AUTH === "true") return;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const password = process.env.APP_PASSWORD;
  const googleSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const accepted = await Promise.all([password ? passwordSessionToken(password) : undefined, googleSecret ? googleSessionToken(googleSecret) : undefined]);
  if (!token || !accepted.includes(token)) throw new Error("Tato akce vyžaduje přihlášení správce.");
}

export async function login(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const requestedPath = String(formData.get("next") ?? "/dashboard");
  const next =
    requestedPath.startsWith("/") && !requestedPath.startsWith("//")
      ? requestedPath
      : "/dashboard";
  const expected = process.env.APP_PASSWORD;

  if (!expected || password !== expected) {
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    await passwordSessionToken(expected),
    sessionCookieOptions,
  );
  redirect(next);
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/");
}

const asCount = (value: FormDataEntryValue | null) => {
  const count = Number(value ?? 0);
  if (!Number.isInteger(count) || count < 0)
    throw new Error("Množství musí být nezáporné celé číslo.");
  return count;
};

export async function saveLinenInventory(formData: FormData) {
  await assertDashboardWriteAllowed();
  const id = String(formData.get("id") ?? "");
  await updateLinenInventory(
    id,
    asCount(formData.get("ready")),
    asCount(formData.get("inUse")),
  );
  revalidatePath("/dashboard");
  revalidatePath("/inventar");
}

export async function createStay(formData: FormData) {
  await assertDashboardWriteAllowed();
  const checkIn = String(formData.get("checkIn") ?? "");
  const checkOut = String(formData.get("checkOut") ?? "");
  const guests = asCount(formData.get("guests"));
  if (!checkIn || !checkOut || checkOut <= checkIn)
    throw new Error("Odjezd musí být po příjezdu.");
  if (guests < 1 || guests > 4) throw new Error("Počet hostů musí být 1 až 4.");
  await addStay({
    id: crypto.randomUUID(),
    checkIn,
    checkOut,
    guests,
    preparationGuests: guests >= 3 ? 4 : 2,
    status: "planned",
    note: String(formData.get("note") ?? "").trim(),
    source: "manual",
  });
  revalidatePath("/dashboard");
  revalidatePath("/pobyty");
  redirect("/pobyty");
}

export async function addSupply(formData: FormData) {
  await assertDashboardWriteAllowed();
  await addCleaningSupply(
    String(formData.get("name") ?? "").trim(),
    asCount(formData.get("quantity")),
  );
  revalidatePath("/dashboard");
  revalidatePath("/inventar");
}

export async function changeSupplyQuantity(formData: FormData) {
  await assertDashboardWriteAllowed();
  const adjustment = Number(formData.get("adjustment") ?? 0);
  if (!Number.isInteger(adjustment) || adjustment === 0)
    throw new Error("Neplatná změna množství.");
  await adjustCleaningSupply(String(formData.get("id") ?? ""), adjustment);
  revalidatePath("/dashboard");
  revalidatePath("/inventar");
}

export async function createSupplyTask(formData: FormData) {
  await assertDashboardWriteAllowed();
  await addSupplyTask(
    String(formData.get("name") ?? "").trim(),
    asCount(formData.get("quantity")),
    String(formData.get("stayId") ?? ""),
    String(formData.get("note") ?? "").trim(),
  );
  revalidatePath("/dashboard");
  revalidatePath("/inventar");
}

export async function resolveSupplyTask(formData: FormData) {
  await assertDashboardWriteAllowed();
  await completeSupplyTask(String(formData.get("id") ?? ""));
  revalidatePath("/dashboard");
  revalidatePath("/inventar");
}

export async function syncAirbnbCalendar() {
  await assertDashboardWriteAllowed();
  try {
  const url = process.env.AIRBNB_ICAL_URL;
  if (!url) throw new Error("AIRBNB_ICAL_URL není nastavené.");
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error("Airbnb iCal se nepodařilo načíst.");
  }
  if (!response.ok) throw new Error("Airbnb iCal vrátil neplatnou odpověď.");
  const result = parseAirbnbCalendarResult(await response.text());
  await replaceAirbnbStays(result.stays);
  await recordAirbnbSync(undefined, result.stays.length);
  } catch (error) {
    await recordAirbnbSync(error instanceof Error ? error.message : "Synchronizace selhala.");
  }
  revalidatePath("/dashboard");
  revalidatePath("/pobyty");
  revalidatePath("/cizinecka-policie");
  redirect("/dashboard#calendar");
}

export async function createCheckInLink(formData: FormData) {
  await assertDashboardWriteAllowed();
  const stayId = String(formData.get("stayId") ?? "");
  await createCheckInRegistration(stayId);
  revalidatePath("/cizinecka-policie");
  revalidatePath("/dashboard");
  revalidatePath("/pobyty");
  revalidatePath(`/pobyty/${stayId}`);
}

export async function revokeCheckInLink(formData: FormData) {
  await assertDashboardWriteAllowed();
  await revokeCheckInRegistration(String(formData.get("registrationId") ?? ""));
  revalidatePath("/cizinecka-policie");
  revalidatePath("/pobyty/[id]", "page");
}

export async function updateGuests(formData: FormData) {
  await assertDashboardWriteAllowed();
  await updateStayGuests(
    String(formData.get("stayId") ?? ""),
    asCount(formData.get("guests")),
    formData.get("createLink") === "yes",
  );
  revalidatePath("/dashboard");
  revalidatePath("/pobyty");
  revalidatePath("/pobyty/[id]", "page");
  revalidatePath("/cizinecka-policie");
  revalidatePath("/poplatky");
  revalidatePath("/domovni-kniha");
  revalidatePath("/check-in/[token]", "page");
}

export async function saveStayOperation(formData: FormData) {
  await assertDashboardWriteAllowed();
  const keyMethod = String(formData.get("keyMethod") ?? "");
  const keyStatus = String(formData.get("keyStatus") ?? "");
  if (
    !["personal", "lockbox", "smart-lock"].includes(keyMethod) ||
    !["not-arranged", "instructions-sent", "handed-over"].includes(keyStatus)
  )
    throw new Error("Neplatný stav předání klíčů.");
  await updateStayOperation(String(formData.get("stayId") ?? ""), {
    guestName: String(formData.get("guestName") ?? "").trim(),
    arrivalTime: String(formData.get("arrivalTime") ?? ""),
    keyMethod: keyMethod as "personal" | "lockbox" | "smart-lock",
    keyStatus: keyStatus as
      "not-arranged" | "instructions-sent" | "handed-over",
  });
  revalidatePath("/dashboard");
  revalidatePath("/pobyty");
  revalidatePath("/pobyty/[id]", "page");
}

export async function setChecklistItem(formData: FormData) {
  await assertDashboardWriteAllowed();
  await toggleStayChecklist(
    String(formData.get("stayId") ?? ""),
    String(formData.get("item") ?? "") as StayChecklistItem,
    String(formData.get("completed") ?? "") === "true",
  );
  revalidatePath("/dashboard");
  revalidatePath("/pobyty/[id]", "page");
}

export async function logMessageSent(formData: FormData) {
  await assertDashboardWriteAllowed();
  await markStayMessageSent(
    String(formData.get("stayId") ?? ""),
    String(formData.get("templateId") ?? "") as MessageTemplateId,
  );
  revalidatePath("/pobyty/[id]", "page");
}

export async function saveMessageTemplates(formData: FormData) {
  await assertDashboardWriteAllowed();
  const ids: MessageTemplateId[] = [
    "booking",
    "checkin",
    "arrival",
    "departure",
    "review",
  ];
  const templates = ids.map((id) => ({
    id,
    name: String(formData.get(`${id}-name`) ?? "").trim(),
    body: String(formData.get(`${id}-body`) ?? "").trim(),
  })) as CommunicationTemplate[];
  if (templates.some((item) => !item.name || !item.body))
    throw new Error("Každá šablona potřebuje název i text.");
  await saveCommunicationTemplates(templates);
  revalidatePath("/komunikace");
  revalidatePath("/pobyty/[id]", "page");
}

export async function saveTaxExemption(formData: FormData) {
  await assertDashboardWriteAllowed();
  await updateStayTaxExemption(
    String(formData.get("stayId") ?? ""),
    asCount(formData.get("exemptGuests")),
  );
  revalidatePath("/poplatky");
  revalidatePath("/dashboard");
}

export async function markTaxSettlement(formData: FormData) {
  await assertDashboardWriteAllowed();
  const action = String(formData.get("action") ?? "");
  if (action !== "reported" && action !== "paid")
    throw new Error("Neplatná akce.");
  await updateTaxSettlement(
    String(formData.get("month") ?? ""),
    action,
    String(formData.get("note") ?? "").trim(),
  );
  revalidatePath("/poplatky");
  revalidatePath("/dashboard");
}

export async function completeTaxMonth(formData: FormData) {
  await assertDashboardWriteAllowed();
  await completeTaxSettlement(String(formData.get("month") ?? ""));
  revalidatePath("/poplatky");
  revalidatePath("/dashboard");
}

export async function clearTaxSettlementStatus(formData: FormData) {
  await assertDashboardWriteAllowed();
  const action = String(formData.get("action") ?? "");
  if (action !== "reported" && action !== "paid")
    throw new Error("Neplatná akce.");
  await clearTaxSettlement(String(formData.get("month") ?? ""), action);
  revalidatePath("/poplatky");
  revalidatePath("/dashboard");
}

export async function saveCheckInTemplate(formData: FormData) {
  await assertDashboardWriteAllowed();
  const fields = [
    "title",
    "introduction",
    "stayLabel",
    "documentNotice",
    "arrivalLabel",
    "departureLabel",
    "guestLabel",
    "firstNameLabel",
    "lastNameLabel",
    "birthDateLabel",
    "nationalityLabel",
    "travelDocumentTypeLabel",
    "travelDocumentLabel",
    "visaLabel",
    "addressCountryLabel",
    "addressLabel",
    "addressHelp",
    "purposeLabel",
    "purposeOtherLabel",
    "addGuestLabel",
    "removeGuestLabel",
    "submitLabel",
  ] as const;
  const template = Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "").trim()]),
  ) as Omit<CheckInTemplate, "purposes">;
  const purposes = String(formData.get("purposes") ?? "")
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean);
  if (Object.values(template).some((value) => !value) || !purposes.length)
    throw new Error(
      "Šablona musí obsahovat všechny texty a alespoň jeden účel cesty.",
    );
  await updateCheckInTemplate({ ...template, purposes });
  revalidatePath("/cizinecka-policie/template");
  revalidatePath("/check-in/[token]", "page");
}

export async function saveGuestGuide(formData: FormData) {
  await assertDashboardWriteAllowed();
  const fields = [
    "title",
    "subtitle",
    "welcome",
    "arrival",
    "keys",
    "wifiName",
    "wifiPassword",
    "apartmentCare",
    "utilities",
    "recycling",
    "appliances",
    "pragueTips",
    "checkout",
    "help",
  ] as const;
  const content = Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "").trim()]),
  ) as unknown as GuestGuideContent;
  if (Object.values(content).some((value) => !value))
    throw new Error("Vyplň všechny části průvodce.");
  await updateGuestGuideContent(content);
  revalidatePath("/guest-info");
  revalidatePath("/pruvodce");
}

export async function markReported(formData: FormData) {
  await assertDashboardWriteAllowed();
  const registrationId = String(formData.get("registrationId") ?? "");
  const stayId = String(formData.get("stayId") ?? "");
  await markCheckInReported(registrationId);
  revalidatePath("/cizinecka-policie");
  revalidatePath("/dashboard");
  revalidatePath("/domovni-kniha");
  if (stayId) revalidatePath(`/pobyty/${stayId}`);
}

export async function saveGuestCorrection(_previous: { error: string; success?: boolean }, formData: FormData) {
  // Authorize the mutation itself; a public check-in URL is not an admin session.
  try { await assertDashboardWriteAllowed(); } catch { return { error: "Tato akce vyžaduje přihlášení správce." }; }
  try {
    const id = String(formData.get("registrationId") ?? "");
    const index = Number(formData.get("index") ?? -1);
    const revision = String(formData.get("revision") ?? "");
    const operation = formData.get("operation");
    if (operation !== "edit" && operation !== "delete") throw new GuestCorrectionError("Neplatná akce.");
    let replacement: CheckInGuest | undefined;
    if (operation === "edit") {
      const fields = ["firstName", "lastName", "birthDate", "nationality", "travelDocumentType", "travelDocumentNumber", "visaOrResidence", "foreignAddress", "purposeOfStay"] as const;
      replacement = Object.fromEntries(fields.map(field => [field, String(formData.get(field) ?? "").trim()])) as unknown as CheckInGuest;
      if (Object.values(replacement).some(value => !value || value.length > 1000)) throw new GuestCorrectionError("Vyplň všechny údaje hosta (pokud vízum není potřeba, zadej N/A).");
      const today = new Date().toISOString().slice(0, 10);
      if (!Number.isFinite(ageOn(replacement.birthDate, today))) throw new GuestCorrectionError("Zadej platné datum narození.");
      replacement.travelDocumentNumber = normalizeTravelDocumentNumber(replacement.travelDocumentNumber);
      if (travelDocumentNumberError(replacement.travelDocumentNumber)) throw new GuestCorrectionError("Zadej platné číslo cestovního dokladu.");
    }
    await correctCheckInGuest(id, index, revision, replacement);
    for (const path of ["/domovni-kniha", "/dashboard", "/poplatky", "/cizinecka-policie"]) revalidatePath(path);
    revalidatePath("/check-in/[token]", "page");
    return { error: "", success: true };
  } catch (error) {
    return { error: error instanceof GuestCorrectionError ? error.message : "Záznam se nepodařilo uložit. Obnov stránku a zkus to znovu." };
  }
}

const guestField = (
  formData: FormData,
  index: number,
  field: keyof CheckInGuest,
  required = true,
) => {
  const value = String(formData.get(`guest-${index}-${field}`) ?? "").trim();
  if (required && !value)
    throw new GuestSubmissionError("Please complete all required details for every guest.");
  return value;
};

export async function submitCheckInForm(formData: FormData) {
  try {
  const token = String(formData.get("token") ?? "");
  const submittedCheckIn = String(formData.get("submittedCheckIn") ?? "");
  const submittedCheckOut = String(formData.get("submittedCheckOut") ?? "");
  const count = Number(formData.get("guestCount") ?? 0);
  const mode = String(formData.get("completionMode") ?? "group");
  if (!token || !Number.isInteger(count) || count < 1 || count > 4)
    throw new GuestSubmissionError("The number of guests is invalid.");
  if (mode !== "group" && mode !== "individual")
    throw new GuestSubmissionError("The submission mode is invalid.");
  if (formData.get("documentConfirmed") !== "yes")
    throw new GuestSubmissionError(
      "Please confirm that the document details match a valid identity document.",
    );
  const guests = Array.from({ length: count }, (_, index): CheckInGuest => ({
    firstName: guestField(formData, index, "firstName"),
    lastName: guestField(formData, index, "lastName"),
    birthDate: guestField(formData, index, "birthDate"),
    nationality: guestField(formData, index, "nationality"),
    travelDocumentType: guestField(formData, index, "travelDocumentType"),
    travelDocumentNumber: normalizeTravelDocumentNumber(
      guestField(formData, index, "travelDocumentNumber"),
    ),
    visaOrResidence: guestField(formData, index, "visaOrResidence"),
    foreignAddress: guestField(formData, index, "foreignAddress"),
    purposeOfStay: guestField(formData, index, "purposeOfStay"),
  }));
  for (const guest of guests) {
    if (!Number.isFinite(ageOn(guest.birthDate, new Date().toISOString().slice(0, 10)))) throw new GuestSubmissionError("Please enter a valid date of birth.");
    const error = travelDocumentNumberError(guest.travelDocumentNumber);
    if (error) throw new GuestSubmissionError(error);
  }
  return await submitCheckInRegistration(
    token,
    guests,
    submittedCheckIn,
    submittedCheckOut,
    mode,
    true,
  );
  } catch (error) {
    return { error: error instanceof GuestSubmissionError ? error.message : "We could not save your details. Please reload the form or contact your host." };
  }
}
