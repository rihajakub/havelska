import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createSeedData } from "./seed";
import { readPostgresData, writePostgresData } from "./postgres";
import type {
  AppData,
  CheckInGuest,
  CheckInRegistration,
  CheckInTemplate,
  CleaningSupply,
  CommunicationTemplate,
  GuestGuideContent,
  InventoryItem,
  MessageTemplateId,
  Stay,
  StayChecklistItem,
  StockState,
  SupplyTask,
  TaxSettlement,
} from "@/domain/types";
import { appendGuestSubmission, correctGuest, updateRegistrationAfterCorrection, GuestCorrectionError, GuestSubmissionError } from "@/domain/check-in-guests";
import { stockTotal } from "@/domain/inventory";
import { decryptCheckInData, encryptCheckInData } from "./check-in-crypto";
import { defaultCheckInTemplate } from "./check-in-template";
import { defaultCommunicationTemplates } from "./communication-templates";
import { defaultGuestGuideContent } from "./guest-guide-template";

const dataDir = path.join(process.cwd(), ".data");
const dataFile = path.join(dataDir, "local.json");
const pragueTodayIso = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts();
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
};

async function readData(): Promise<AppData> {
  if (process.env.DATABASE_URL)
    return readPostgresData(process.env.DATABASE_URL);
  try {
    return JSON.parse(await fs.readFile(dataFile, "utf8")) as AppData;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const seed = createSeedData();
    await writeData(seed);
    return seed;
  }
}

async function writeData(data: AppData) {
  if (process.env.DATABASE_URL) {
    await writePostgresData(process.env.DATABASE_URL, data);
    return;
  }
  await fs.mkdir(dataDir, { recursive: true });
  const temporary = `${dataFile}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(
      temporary,
      JSON.stringify({ ...data, updatedAt: new Date().toISOString() }, null, 2),
    );
    await fs.rename(temporary, dataFile);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

export async function getAppData() {
  return readData();
}

export async function recordAirbnbSync(error?: string, reservations?: number) {
  const data = await readData();
  const now = new Date().toISOString();
  data.airbnbSync = { ...data.airbnbSync, lastAttemptAt: now, error,
    ...(error ? {} : { lastSuccessAt: now, reservations }) };
  await writeData(data);
}

export async function getCheckInTemplate() {
  const data = await readData();
  return {
    ...defaultCheckInTemplate,
    ...data.checkInTemplate,
    purposes: data.checkInTemplate?.purposes?.length
      ? data.checkInTemplate.purposes
      : defaultCheckInTemplate.purposes,
  };
}

export async function updateCheckInTemplate(template: CheckInTemplate) {
  const data = await readData();
  data.checkInTemplate = template;
  await writeData(data);
}

export async function getGuestGuideContent() {
  const data = await readData();
  return { ...defaultGuestGuideContent, ...data.guestGuideContent };
}

export async function updateGuestGuideContent(content: GuestGuideContent) {
  const data = await readData();
  data.guestGuideContent = content;
  await writeData(data);
}

export async function updateInventory(
  id: string,
  stock: Record<StockState, number>,
) {
  const data = await readData();
  const item = data.inventory.find((candidate) => candidate.id === id);
  if (!item) throw new Error("Položka nebyla nalezena.");
  const next: InventoryItem = { ...item, stock };
  if (stockTotal(next) !== item.owned) {
    throw new Error(`Součet stavů musí být ${item.owned} ${item.unit}.`);
  }
  item.stock = stock;
  await writeData(data);
}

export async function updateLinenInventory(
  id: string,
  ready: number,
  inUse: number,
) {
  const data = await readData();
  const item = data.inventory.find((candidate) => candidate.id === id);
  if (!item) throw new Error("Položka nebyla nalezena.");
  if (
    !Number.isInteger(ready) ||
    !Number.isInteger(inUse) ||
    ready < 0 ||
    inUse < 0 ||
    ready + inUse > item.owned
  ) {
    throw new Error(
      `Součet připravených a používaných kusů nesmí překročit ${item.owned} ${item.unit}.`,
    );
  }
  item.stock = {
    apartmentClean: ready,
    apartmentPrepared: 0,
    apartmentInUse: inUse,
    apartmentDirty: 0,
    homeClean: 0,
    homeDirty: 0,
    inTransit: 0,
    unusable: 0,
    unassigned: item.owned - ready - inUse,
  };
  await writeData(data);
}

export async function addCleaningSupply(name: string, quantity: number) {
  if (!name || !Number.isInteger(quantity) || quantity < 1)
    throw new Error("Zadej název a kladný počet kusů.");
  const data = await readData();
  const now = new Date().toISOString();
  const existing = (data.cleaningSupplies ?? []).find(
    (item) =>
      item.name.toLocaleLowerCase("cs") === name.toLocaleLowerCase("cs"),
  );
  if (existing) {
    existing.quantity += quantity;
    existing.updatedAt = now;
  } else
    data.cleaningSupplies = [
      ...(data.cleaningSupplies ?? []),
      {
        id: randomUUID(),
        name,
        quantity,
        unit: "ks",
        updatedAt: now,
      } satisfies CleaningSupply,
    ];
  await writeData(data);
}

export async function adjustCleaningSupply(id: string, adjustment: number) {
  const data = await readData();
  const supply = (data.cleaningSupplies ?? []).find((item) => item.id === id);
  if (!supply) throw new Error("Prostředek nebyl nalezen.");
  if (!Number.isInteger(adjustment) || supply.quantity + adjustment < 0)
    throw new Error("Počet kusů nemůže být záporný.");
  supply.quantity += adjustment;
  supply.updatedAt = new Date().toISOString();
  await writeData(data);
}

export async function addSupplyTask(
  name: string,
  quantity: number,
  stayId?: string,
  note?: string,
) {
  if (!name || !Number.isInteger(quantity) || quantity < 1)
    throw new Error("Zadej položku a kladný počet kusů.");
  const data = await readData();
  const task: SupplyTask = {
    id: randomUUID(),
    name,
    quantity,
    stayId: stayId || undefined,
    note: note || undefined,
    createdAt: new Date().toISOString(),
  };
  data.supplyTasks = [...(data.supplyTasks ?? []), task];
  await writeData(data);
}

export async function completeSupplyTask(id: string) {
  const data = await readData();
  const task = (data.supplyTasks ?? []).find((item) => item.id === id);
  if (!task) throw new Error("Položka nebyla nalezena.");
  task.completedAt = new Date().toISOString();
  await writeData(data);
}

export async function addStay(stay: Stay) {
  const data = await readData();
  data.stays.push(stay);
  data.stays.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  await writeData(data);
}

export async function replaceAirbnbStays(stays: Stay[]) {
  const data = await readData();
  const currentById = new Map(
    data.stays
      .filter((stay) => stay.source === "airbnb")
      .map((stay) => [stay.id, stay]),
  );
  const merged = stays.map((stay) => {
    const current = currentById.get(stay.id);
    if (!current) return stay;
    const operational = {
      guestName: current.guestName,
      arrivalTime: current.arrivalTime,
      keyMethod: current.keyMethod,
      keyStatus: current.keyStatus,
      checklist: current.checklist,
      messageLog: current.messageLog,
      taxExemptGuests: current.taxExemptGuests,
    };
    return current.guestCountManuallySet
      ? {
          ...stay,
          ...operational,
          guests: current.guests,
          preparationGuests: current.preparationGuests,
          guestCountManuallySet: true,
          note: current.note,
        }
      : { ...stay, ...operational };
  });
  // Airbnb's iCal only exposes a rolling window. Keep past stays once they have
  // finished, otherwise their check-in and UbyPort reporting history vanishes on
  // the next sync. Reservations that disappear before checkout still drop out.
  const incomingIds = new Set(stays.map((stay) => stay.id));
  const retainedHistory = data.stays.filter(
    (stay) =>
      stay.source === "airbnb" &&
      stay.checkOut < pragueTodayIso() &&
      !incomingIds.has(stay.id),
  );
  data.stays = [
    ...data.stays.filter((stay) => stay.source !== "airbnb"),
    ...retainedHistory,
    ...merged,
  ].sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  await writeData(data);
}

export async function updateStayGuests(id: string, guests: number, createLink = false) {
  if (!Number.isInteger(guests) || guests < 1 || guests > 4)
    throw new Error("Počet hostů musí být 1 až 4.");
  const data = await readData();
  const stay = data.stays.find((candidate) => candidate.id === id);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  const registration = (data.checkInRegistrations ?? []).find(item => item.stayId === id);
  const recordedGuests = registration?.encryptedGuests
    ? (JSON.parse(decryptCheckInData(registration.encryptedGuests)) as CheckInGuest[]).length
    : 0;
  if (guests < recordedGuests)
    throw new Error("Počet hostů nemůže být nižší než počet uložených záznamů v domovní knize.");
  stay.guests = guests;
  stay.preparationGuests = guests >= 3 ? 4 : 2;
  stay.guestCountManuallySet = true;
  if (stay.note === "Výchozí příprava pro 4 – ověřit v Airbnb") stay.note = "";
  if (registration) {
    registration.expectedGuestCount = guests;
    if (recordedGuests === guests) {
      registration.submittedAt ??= new Date().toISOString();
    } else {
      registration.submittedAt = undefined;
      if (registration.reportedAt) registration.reportCorrectionRequired = true;
      registration.reportedAt = undefined;
    }
  } else if (createLink) {
    data.checkInRegistrations = [...(data.checkInRegistrations ?? []), newCheckInRegistration(stay)];
  }
  await writeData(data);
}

export async function updateStayOperation(
  id: string,
  values: Pick<Stay, "guestName" | "arrivalTime" | "keyMethod" | "keyStatus">,
) {
  const data = await readData();
  const stay = data.stays.find((item) => item.id === id);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  Object.assign(stay, values);
  await writeData(data);
}

export async function toggleStayChecklist(
  id: string,
  item: StayChecklistItem,
  completed: boolean,
) {
  const data = await readData();
  const stay = data.stays.find((candidate) => candidate.id === id);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  stay.checklist = { ...stay.checklist, [item]: completed };
  await writeData(data);
}

export async function markStayMessageSent(
  id: string,
  templateId: MessageTemplateId,
) {
  const data = await readData();
  const stay = data.stays.find((candidate) => candidate.id === id);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  stay.messageLog = {
    ...stay.messageLog,
    [templateId]: new Date().toISOString(),
  };
  await writeData(data);
}

export async function getCommunicationTemplates() {
  const data = await readData();
  const saved = data.communicationTemplates ?? [];
  return defaultCommunicationTemplates.map(
    (template) => saved.find((item) => item.id === template.id) ?? template,
  );
}

export async function saveCommunicationTemplates(
  templates: CommunicationTemplate[],
) {
  const data = await readData();
  data.communicationTemplates = templates;
  await writeData(data);
}

export async function updateTaxSettlement(
  month: string,
  action: "reported" | "paid",
  note?: string,
) {
  const data = await readData();
  const current = data.taxSettlements ?? [];
  const settlement =
    current.find((item) => item.month === month) ??
    ({ month } satisfies TaxSettlement);
  settlement[action === "reported" ? "reportedAt" : "paidAt"] =
    new Date().toISOString();
  if (note) settlement.note = note;
  data.taxSettlements = [
    ...current.filter((item) => item.month !== month),
    settlement,
  ].sort((a, b) => b.month.localeCompare(a.month));
  await writeData(data);
}

export async function completeTaxSettlement(month: string) {
  const data = await readData();
  const current = data.taxSettlements ?? [];
  const settlement =
    current.find((item) => item.month === month) ??
    ({ month } satisfies TaxSettlement);
  const completedAt = new Date().toISOString();
  settlement.reportedAt = settlement.reportedAt ?? completedAt;
  settlement.paidAt = settlement.paidAt ?? completedAt;
  data.taxSettlements = [
    ...current.filter((item) => item.month !== month),
    settlement,
  ].sort((a, b) => b.month.localeCompare(a.month));
  await writeData(data);
}

export async function clearTaxSettlement(month: string, action: "reported" | "paid") {
  const data = await readData(); const current = data.taxSettlements ?? [];
  const settlement = current.find((item) => item.month === month);
  if (!settlement) return;
  delete settlement[action === "reported" ? "reportedAt" : "paidAt"];
  data.taxSettlements = settlement.reportedAt || settlement.paidAt || settlement.note
    ? [...current.filter((item) => item.month !== month), settlement].sort((a, b) => b.month.localeCompare(a.month))
    : current.filter((item) => item.month !== month);
  await writeData(data);
}

export async function updateStayTaxExemption(id: string, exemptGuests: number) {
  const data = await readData();
  const stay = data.stays.find((item) => item.id === id);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  if (
    !Number.isInteger(exemptGuests) ||
    exemptGuests < 0 ||
    exemptGuests > stay.guests
  )
    throw new Error("Počet osvobozených hostů není platný.");
  stay.taxExemptGuests = exemptGuests;
  await writeData(data);
}

const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

function newCheckInRegistration(stay: Stay): CheckInRegistration {
  const token = randomBytes(32).toString("base64url");
  return {
    id: randomUUID(),
    stayId: stay.id,
    tokenHash: tokenHash(token),
    encryptedToken: encryptCheckInData(token),
    createdAt: new Date().toISOString(),
    expiresAt: `${stay.checkOut}T23:59:59.999Z`,
    expectedGuestCount: Math.min(4, Math.max(1, stay.guests)),
  };
}

export async function createCheckInRegistration(stayId: string) {
  const data = await readData();
  const stay = data.stays.find((candidate) => candidate.id === stayId);
  if (!stay) throw new Error("Pobyt nebyl nalezen.");
  const existing = (data.checkInRegistrations ?? []).find(item => item.stayId === stayId);
  if (existing) return existing;
  const registration = newCheckInRegistration(stay);
  data.checkInRegistrations = [...(data.checkInRegistrations ?? []), registration];
  await writeData(data);
  return registration;
}

export async function revokeCheckInRegistration(id: string) {
  const data = await readData();
  const registration = (data.checkInRegistrations ?? []).find(
    (item) => item.id === id,
  );
  if (!registration) throw new Error("Check-in odkaz nebyl nalezen.");
  if (registration.submittedAt || registration.encryptedGuests)
    throw new Error(
      "Vyplněný formulář nelze zneplatnit, aby zůstala zachovaná domovní kniha.",
    );
  data.checkInRegistrations = (data.checkInRegistrations ?? []).filter(
    (item) => item.id !== id,
  );
  await writeData(data);
}

export async function getCheckInRegistrationByToken(token: string) {
  const data = await readData();
  const registration = (data.checkInRegistrations ?? []).find(
    (item) => item.tokenHash === tokenHash(token),
  );
  if (!registration) return undefined;
  const stay = data.stays.find(
    (candidate) => candidate.id === registration.stayId,
  );
  if (!stay) return undefined;
  const guests = registration.encryptedGuests
    ? (JSON.parse(
        decryptCheckInData(registration.encryptedGuests),
      ) as CheckInGuest[])
    : [];
  return {
    registration,
    stay,
    completedGuestCount: guests.length,
    expectedGuestCount:
      registration.expectedGuestCount ?? Math.min(4, Math.max(1, stay.guests)),
  };
}

export async function submitCheckInRegistration(
  token: string,
  guests: CheckInGuest[],
  submittedCheckIn: string,
  submittedCheckOut: string,
  mode: "group" | "individual",
  documentConfirmed: boolean,
) {
  const data = await readData();
  const registration = (data.checkInRegistrations ?? []).find(
    (item) => item.tokenHash === tokenHash(token),
  );
  if (!registration || new Date(registration.expiresAt) < new Date())
    throw new GuestSubmissionError("This check-in link is no longer valid.");
  if (
    !submittedCheckIn ||
    !submittedCheckOut ||
    submittedCheckOut <= submittedCheckIn
  )
    throw new GuestSubmissionError("Departure date must be after arrival date.");
  if (!documentConfirmed)
    throw new GuestSubmissionError(
      "Please confirm that the document details match a valid identity document.",
    );
  const stay = data.stays.find((item) => item.id === registration.stayId);
  if (!stay) throw new GuestSubmissionError("This stay no longer exists.");
  const expectedGuestCount = registration.expectedGuestCount ?? Math.min(4, Math.max(1, stay.guests));
  const currentGuests = registration.encryptedGuests
    ? (JSON.parse(decryptCheckInData(registration.encryptedGuests)) as CheckInGuest[])
    : [];
  const nextGuests = appendGuestSubmission(currentGuests, guests, expectedGuestCount, Boolean(registration.submittedAt), mode);
  // Shared dates cannot be changed by later guests (including after a host correction).
  if (registration.submittedCheckIn && registration.submittedCheckOut &&
      (submittedCheckIn !== registration.submittedCheckIn || submittedCheckOut !== registration.submittedCheckOut))
    throw new GuestSubmissionError("The stay dates have already been confirmed. Please reload the form or contact your host.");
  registration.encryptedGuests = encryptCheckInData(JSON.stringify(nextGuests));
  registration.submittedCheckIn = submittedCheckIn;
  registration.submittedCheckOut = submittedCheckOut;
  registration.expectedGuestCount = expectedGuestCount;
  registration.documentConfirmedAt = new Date().toISOString();
  registration.submittedAt =
    nextGuests.length >= expectedGuestCount
      ? new Date().toISOString()
      : undefined;
  await writeData(data);
  return {
    completedGuestCount: nextGuests.length,
    expectedGuestCount,
    complete: Boolean(registration.submittedAt),
  };
}

// An opaque version of the encrypted guest list prevents editing a shifted row from a stale screen.
export const guestListRevision = (registration: CheckInRegistration) =>
  createHash("sha256").update(registration.encryptedGuests ?? "").digest("hex");

export async function correctCheckInGuest(id: string, index: number, revision: string, replacement?: CheckInGuest) {
  const data = await readData();
  const registration = (data.checkInRegistrations ?? []).find(item => item.id === id);
  const stay = data.stays.find(item => item.id === registration?.stayId);
  if (!registration || !stay || !registration.encryptedGuests)
    throw new GuestCorrectionError("Záznam nebyl nalezen. Obnov stránku.");
  if (revision !== guestListRevision(registration))
    throw new GuestCorrectionError("Záznam se mezitím změnil. Obnov stránku a zkus to znovu.");
  const guests = JSON.parse(decryptCheckInData(registration.encryptedGuests)) as CheckInGuest[];
  const expected = registration.expectedGuestCount ?? Math.min(4, Math.max(1, stay.guests));
  const next = correctGuest(guests, index, replacement);
  registration.encryptedGuests = encryptCheckInData(JSON.stringify(next));
  updateRegistrationAfterCorrection(registration, next.length, expected, !replacement, new Date());
  await writeData(data);
}

export async function getCheckInRegistrations() {
  const data = await readData();
  return (data.checkInRegistrations ?? [])
    .flatMap((registration) => {
      const stay = data.stays.find(
        (candidate) => candidate.id === registration.stayId,
      );
      if (!stay) return [];
      return [
        {
          registration,
          stay,
          token: decryptCheckInData(registration.encryptedToken),
          guests: registration.encryptedGuests
            ? (JSON.parse(
                decryptCheckInData(registration.encryptedGuests),
              ) as CheckInGuest[])
            : undefined,
        },
      ];
    })
    .sort((a, b) => a.stay.checkIn.localeCompare(b.stay.checkIn));
}

export async function markCheckInReported(id: string) {
  const data = await readData();
  const registration = (data.checkInRegistrations ?? []).find(
    (item) => item.id === id,
  );
  if (!registration) throw new Error("Záznam nebyl nalezen.");
  if (!registration.submittedAt) throw new Error("Check-in není dokončený.");
  registration.reportedAt = new Date().toISOString();
  registration.reportCorrectionRequired = undefined;
  await writeData(data);
}
