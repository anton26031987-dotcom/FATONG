import type { FamilyMember, RepositoryState, Trip, TripMemberSnapshot, UserAccount } from "@/domain/types";

const ENCRYPTION_PREFIX = "enc:v2:";
const LOCAL_ENCRYPTION_KEY = "family-trip-planner-local-dev-key";
const IV_LENGTH = 12;

export interface FieldEncryptionAdapter {
  encryptField: (value: string, keyMaterial: string) => Promise<string>;
  decryptField: (value: string, keyMaterial: string) => Promise<string>;
  isEncrypted: (value: string) => boolean;
}

export const fieldEncryption: FieldEncryptionAdapter = {
  encryptField,
  decryptField,
  isEncrypted
};

export async function encryptField(value: string, keyMaterial: string): Promise<string> {
  if (!keyMaterial) {
    throw new Error("缺少加密材料");
  }
  if (isEncrypted(value)) return value;
  const crypto = getCrypto();
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const key = await deriveAesKey(keyMaterial);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(iv) }, key, toArrayBuffer(textToBytes(value))));
  return `${ENCRYPTION_PREFIX}${bytesToHex(iv)}:${bytesToHex(encrypted)}`;
}

export async function decryptField(value: string, keyMaterial: string): Promise<string> {
  if (!isEncrypted(value)) return value;
  if (!keyMaterial) {
    throw new Error("缺少解密材料");
  }
  const [ivHex, encryptedHex] = value.slice(ENCRYPTION_PREFIX.length).split(":");
  if (!ivHex || !encryptedHex) {
    throw new Error("加密字段格式无效");
  }
  const key = await deriveAesKey(keyMaterial);
  const decrypted = await getCrypto().subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(hexToBytes(ivHex)) },
    key,
    toArrayBuffer(hexToBytes(encryptedHex))
  );
  return bytesToText(new Uint8Array(decrypted));
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(ENCRYPTION_PREFIX);
}

export async function encryptRepositoryState(state: RepositoryState, keyMaterial = LOCAL_ENCRYPTION_KEY): Promise<RepositoryState> {
  return {
    ...state,
    userAccounts: await Promise.all(state.userAccounts.map((account) => encryptAccount(account, keyMaterial))),
    familyMembers: await Promise.all(state.familyMembers.map((member) => encryptMember(member, keyMaterial))),
    trips: await Promise.all(state.trips.map((trip) => encryptTrip(trip, keyMaterial))),
    tripMemberSnapshots: await Promise.all(state.tripMemberSnapshots.map((snapshot) => encryptSnapshot(snapshot, keyMaterial)))
  };
}

export async function decryptRepositoryState(state: RepositoryState, keyMaterial = LOCAL_ENCRYPTION_KEY): Promise<RepositoryState> {
  return {
    ...state,
    userAccounts: await Promise.all(state.userAccounts.map((account) => decryptAccount(account, keyMaterial))),
    familyMembers: await Promise.all(state.familyMembers.map((member) => decryptMember(member, keyMaterial))),
    trips: await Promise.all(state.trips.map((trip) => decryptTrip(trip, keyMaterial))),
    tripMemberSnapshots: await Promise.all(state.tripMemberSnapshots.map((snapshot) => decryptSnapshot(snapshot, keyMaterial)))
  };
}

async function encryptAccount(account: UserAccount, keyMaterial: string): Promise<UserAccount> {
  return {
    ...account,
    wechatOpenId: await encryptField(account.wechatOpenId, keyMaterial)
  };
}

async function decryptAccount(account: UserAccount, keyMaterial: string): Promise<UserAccount> {
  return {
    ...account,
    wechatOpenId: await decryptField(account.wechatOpenId, keyMaterial)
  };
}

async function encryptMember(member: FamilyMember, keyMaterial: string): Promise<FamilyMember> {
  return {
    ...member,
    name: await encryptField(member.name, keyMaterial),
    birthDate: member.birthDate ? await encryptField(member.birthDate, keyMaterial) : undefined,
    allergies: await mapEncrypted(member.allergies, keyMaterial),
    dietaryRestrictions: await mapEncrypted(member.dietaryRestrictions, keyMaterial),
    dislikedFoods: await mapEncrypted(member.dislikedFoods, keyMaterial),
    dislikedCuisines: await mapEncrypted(member.dislikedCuisines, keyMaterial)
  };
}

async function decryptMember(member: FamilyMember, keyMaterial: string): Promise<FamilyMember> {
  return {
    ...member,
    name: await decryptField(member.name, keyMaterial),
    birthDate: member.birthDate ? await decryptField(member.birthDate, keyMaterial) : undefined,
    allergies: await mapDecrypted(member.allergies, keyMaterial),
    dietaryRestrictions: await mapDecrypted(member.dietaryRestrictions, keyMaterial),
    dislikedFoods: await mapDecrypted(member.dislikedFoods, keyMaterial),
    dislikedCuisines: await mapDecrypted(member.dislikedCuisines, keyMaterial)
  };
}

async function encryptTrip(trip: Trip, keyMaterial: string): Promise<Trip> {
  return {
    ...trip,
    citySegments: await Promise.all(
      trip.citySegments.map(async (city) => ({
        ...city,
        hotelName: city.hotelName ? await encryptField(city.hotelName, keyMaterial) : undefined,
        hotelAddress: city.hotelAddress ? await encryptField(city.hotelAddress, keyMaterial) : undefined
      }))
    ),
    members: await Promise.all(trip.members.map((member) => encryptMember(member, keyMaterial)))
  };
}

async function decryptTrip(trip: Trip, keyMaterial: string): Promise<Trip> {
  return {
    ...trip,
    citySegments: await Promise.all(
      trip.citySegments.map(async (city) => ({
        ...city,
        hotelName: city.hotelName ? await decryptField(city.hotelName, keyMaterial) : undefined,
        hotelAddress: city.hotelAddress ? await decryptField(city.hotelAddress, keyMaterial) : undefined
      }))
    ),
    members: await Promise.all(trip.members.map((member) => decryptMember(member, keyMaterial)))
  };
}

async function encryptSnapshot(snapshot: TripMemberSnapshot, keyMaterial: string): Promise<TripMemberSnapshot> {
  return {
    ...snapshot,
    snapshotData: await encryptMember(snapshot.snapshotData, keyMaterial)
  };
}

async function decryptSnapshot(snapshot: TripMemberSnapshot, keyMaterial: string): Promise<TripMemberSnapshot> {
  return {
    ...snapshot,
    snapshotData: await decryptMember(snapshot.snapshotData, keyMaterial)
  };
}

async function mapEncrypted(values: string[], keyMaterial: string): Promise<string[]> {
  return Promise.all(values.map((value) => encryptField(value, keyMaterial)));
}

async function mapDecrypted(values: string[], keyMaterial: string): Promise<string[]> {
  return Promise.all(values.map((value) => decryptField(value, keyMaterial)));
}

async function deriveAesKey(keyMaterial: string): Promise<CryptoKey> {
  const digest = await getCrypto().subtle.digest("SHA-256", toArrayBuffer(textToBytes(keyMaterial)));
  return getCrypto().subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function getCrypto(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("当前环境缺少 WebCrypto AES-GCM 能力");
  }
  return globalThis.crypto;
}

function textToBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function bytesToText(value: Uint8Array): string {
  return new TextDecoder().decode(value);
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}
