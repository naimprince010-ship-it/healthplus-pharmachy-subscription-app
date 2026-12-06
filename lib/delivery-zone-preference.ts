"use client";

import { useSyncExternalStore } from "react";

export interface DeliveryZonePreference {
  id: string;
  name: string;
}

const storageKey = "halalzi-delivery-zone";
const changeEvent = "halalzi-delivery-zone-change";
let inMemory = "";

function readPreference() {
  try {
    return window.localStorage.getItem(storageKey) ?? inMemory;
  } catch {
    return inMemory;
  }
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) {
      inMemory = "";
      onChange();
    }
  }

  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function rememberDeliveryZone({ id, name }: DeliveryZonePreference) {
  inMemory = JSON.stringify({ id, name });
  try {
    window.localStorage.setItem(storageKey, inMemory);
  } catch {
    // Keep the selection available for the current page session.
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function useDeliveryZonePreference(): DeliveryZonePreference | null {
  const stored = useSyncExternalStore(subscribe, readPreference, () => "");
  try {
    const zone = JSON.parse(stored);
    return typeof zone?.id === "string" && typeof zone?.name === "string"
      ? zone
      : null;
  } catch {
    return null;
  }
}
