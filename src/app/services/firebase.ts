import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import {
  getDatabase,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  set,
  type Database,
} from "firebase/database";
import type { RoomMessage, WorldPlayer } from "../world-types";

let cachedDatabase: Database | null | undefined;

function getRoomDatabase() {
  if (cachedDatabase !== undefined) return cachedDatabase;

  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };

  if (Object.values(config).some((value) => !value)) {
    cachedDatabase = null;
    return cachedDatabase;
  }

  const app = getApps().length ? getApp() : initializeApp(config);
  cachedDatabase = getDatabase(app);
  return cachedDatabase;
}

export async function connectToRoom() {
  const database = getRoomDatabase();
  if (!database) return null;
  const app = getApps().length ? getApp() : initializeApp({});
  const auth = getAuth(app);
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser?.uid ?? null;
}

export function subscribeToPlayers(
  roomId: string,
  ownId: string,
  onPlayers: (players: WorldPlayer[]) => void,
  onError?: (error: Error) => void,
) {
  const database = getRoomDatabase();
  if (!database) return () => undefined;

  const playersRef = ref(database, `rooms/${roomId}/players`);
  const unsubscribe = onValue(playersRef, (snapshot) => {
    const players = Object.entries(
      snapshot.val() as Record<string, Omit<WorldPlayer, "id">> | null ?? {},
    )
      .filter(([id]) => id !== ownId)
      .map(([id, player]) => ({ ...player, id }));
    onPlayers(players);
  }, onError);

  return unsubscribe;
}

export async function publishPlayer(roomId: string, player: WorldPlayer) {
  const database = getRoomDatabase();
  if (!database) return;

  const playerRef = ref(database, `rooms/${roomId}/players/${player.id}`);
  await set(playerRef, JSON.parse(JSON.stringify(player)) as WorldPlayer);
}

export async function registerPlayerDisconnect(roomId: string, playerId: string) {
  const database = getRoomDatabase();
  if (!database) return;
  await onDisconnect(ref(database, `rooms/${roomId}/players/${playerId}`)).remove();
}

export async function removePlayer(roomId: string, playerId: string) {
  const database = getRoomDatabase();
  if (!database) return;
  await remove(ref(database, `rooms/${roomId}/players/${playerId}`));
}

export function subscribeToMessages(
  roomId: string,
  onMessages: (messages: RoomMessage[]) => void,
  onError?: (error: Error) => void,
) {
  const database = getRoomDatabase();
  if (!database) return () => undefined;

  const messagesRef = query(
    ref(database, `rooms/${roomId}/messages`),
    orderByChild("createdAt"),
    limitToLast(40),
  );
  return onValue(messagesRef, (snapshot) => {
    const messages: RoomMessage[] = [];
    snapshot.forEach((child) => {
      const message = child.val() as Omit<RoomMessage, "id"> | null;
      if (message && child.key) messages.push({ ...message, id: child.key });
    });
    onMessages(messages);
  }, onError);
}

export async function publishMessage(roomId: string, message: Omit<RoomMessage, "id">) {
  const database = getRoomDatabase();
  if (!database) return;
  const messageRef = push(ref(database, `rooms/${roomId}/messages`));
  await set(messageRef, message);
}
