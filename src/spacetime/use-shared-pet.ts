"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActionType,
  SharedPetState,
  actionCostsEnergy,
  initialSharedPetState,
  reducePetAction
} from "@/lib/pet-sim";
import { DbConnection, tables } from "@/spacetime/module_bindings/index";

type ConnectionMode = "simulator" | "connecting" | "spacetimedb" | "error";

interface PetRow {
  id: bigint;
  name: string;
  hunger: number;
  happiness: number;
  energy: number;
  cleanliness: number;
  intelligence: number;
  mood: string;
  currentActivity: string;
  personalitySummary: string;
  evolutionStage: string;
  age: number;
  bornAt: unknown;
  updatedAt: unknown;
}

interface PetActionRow {
  id: bigint;
  userId: string;
  actionType: string;
  effectSummary: string;
  createdAt: unknown;
}

interface PetMemoryRow {
  id: bigint;
  memoryText: string;
  importance: number;
  createdAt: unknown;
}

interface PetThoughtRow {
  id: bigint;
  thoughtText: string;
  createdAt: unknown;
}

interface ArtStrokeRow {
  id: bigint;
  userId: string;
  strokeJson: string;
  createdAt: unknown;
}

export interface DrawPoint {
  x: number;
  y: number;
}

export interface ArtStroke {
  id: string;
  userId: string;
  points: DrawPoint[];
  color: string;
  size: number;
  createdAt: string;
}

interface DraftArtStroke {
  points: DrawPoint[];
  color: string;
  size: number;
}

export interface SharedPetClient {
  state: SharedPetState;
  mode: ConnectionMode;
  connectionMessage: string;
  displayName: string;
  setDisplayName: (name: string) => void;
  isSleeping: boolean;
  artStrokes: ArtStroke[];
  sendAction: (action: ActionType) => void;
  teachPet: (lesson: string) => void;
  saveArtStroke: (stroke: DraftArtStroke) => void;
  clearArtStrokes: () => void;
  recordThought: (thought: string, memory?: string, personalitySummary?: string) => void;
}

const names = ["Mina", "Jo", "Sunny", "Pip", "Nova", "Kai", "Rue", "Ash"];

export function useSharedPet(): SharedPetClient {
  const [displayName, setDisplayNameState] = useState(() => initialDisplayName());
  const [state, setState] = useState<SharedPetState>(() => initialClientState());
  const [conn, setConn] = useState<DbConnection | null>(null);
  const [artStrokes, setArtStrokes] = useState<ArtStroke[]>([]);
  const [mode, setMode] = useState<ConnectionMode>(() => (spacetimeEnabled() ? "connecting" : "simulator"));
  const pendingSleepCleanliness = useRef<number | null>(null);
  const pendingSleepExpiresAt = useRef(0);
  const [connectionMessage, setConnectionMessage] = useState(() =>
    spacetimeEnabled() ? "Connecting to SpaceTimeDB..." : "Local simulator mode"
  );
  const setDisplayName = (nextName: string) => {
    const normalized = normalizeDisplayName(nextName);
    setDisplayNameState(normalized);
    window.localStorage.setItem("tomodachi-display-name", normalized);
  };
  const callReducer = (promise: Promise<void>, label: string, onError?: () => void) => {
    safeReducer(
      promise,
      label,
      (message) => setConnectionMessage(message),
      onError
    );
  };

  useEffect(() => {
    if (!spacetimeEnabled()) {
      const decay = window.setInterval(() => {
        setState((current) => reducePetAction(current, "tick", "The world"));
      }, 8500);
      return () => window.clearInterval(decay);
    }

    let active = true;
    const uri = resolveClientUri();
    const database = process.env.NEXT_PUBLIC_STDB_DATABASE ?? process.env.NEXT_PUBLIC_SPACETIMEDB_DB_NAME ?? "tomodachi-pet";
    const tokenKey = `stdb-token:${database}`;
    const savedToken = window.localStorage.getItem(tokenKey) ?? undefined;
    const configuredToken = process.env.NEXT_PUBLIC_STDB_TOKEN ?? process.env.NEXT_PUBLIC_SPACETIMEDB_TOKEN;
    const initialToken = configuredToken && configuredToken.trim().length > 0 ? configuredToken : savedToken;
    let retriedWithoutToken = false;
    let activeConnection: DbConnection | null = null;

    const connect = (token?: string) => {
      const connection = DbConnection.builder()
        .withUri(uri)
        .withDatabaseName(database)
        .withLightMode(true)
        .withToken(token)
        .onConnect((connected, identity, freshToken) => {
          if (!active) return;
          window.localStorage.setItem(tokenKey, freshToken);
          setConn(connected);
          setMode("spacetimedb");
          setConnectionMessage(`Connected as ${identity.toHexString().slice(0, 8)}`);
          callReducer(connected.reducers.updateDisplayName({ displayName }), "update display name");
          callReducer(connected.reducers.initializePet({}), "initialize pet");
          connected.subscriptionBuilder()
            .onApplied(() => {
              if (!active) return;
              setState(applyPendingSleepCleanliness(fromSpacetime(connected), pendingSleepCleanliness, pendingSleepExpiresAt));
              setArtStrokes(mapArtStrokes(connected));
            })
            .onError((ctx) => {
              if (active) setConnectionMessage(`Subscription failed: ${String(ctx.event)}`);
            })
            .subscribe([
              tables.pet,
              tables.pet_action,
              tables.pet_memory,
              tables.pet_thought,
              tables.user_presence,
              tables.art_stroke
            ]);
        })
        .onConnectError((_ctx, error) => {
          if (!active) return;
          if (!retriedWithoutToken && isUnauthorizedError(error)) {
            retriedWithoutToken = true;
            window.localStorage.removeItem(tokenKey);
            setConnectionMessage("Token rejected. Retrying without token...");
            connection.disconnect();
            connect(undefined);
            return;
          }
          setMode("error");
          setConnectionMessage(`SpaceTimeDB connection failed: ${error.message}`);
        })
        .onDisconnect((_ctx, error) => {
          if (!active) return;
          setMode("error");
          setConnectionMessage(error ? `Disconnected: ${error.message}` : "Disconnected from SpaceTimeDB");
        })
        .build();

      const sync = () => {
        if (!active) return;
        setState(applyPendingSleepCleanliness(fromSpacetime(connection), pendingSleepCleanliness, pendingSleepExpiresAt));
        setArtStrokes(mapArtStrokes(connection));
      };

      connection.db.pet.onInsert(sync);
      connection.db.pet.onUpdate(sync);
      connection.db.pet_action.onInsert(sync);
      connection.db.pet_memory.onInsert(sync);
      connection.db.pet_thought.onInsert(sync);
      connection.db.user_presence.onInsert(sync);
      connection.db.user_presence.onUpdate(sync);
      connection.db.user_presence.onDelete(sync);
      connection.db.art_stroke.onInsert(sync);
      connection.db.art_stroke.onDelete(sync);
      activeConnection = connection;
    };

    connect(initialToken);

    return () => {
      active = false;
      activeConnection?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (mode !== "spacetimedb" || !conn) return;
    callReducer(conn.reducers.updateDisplayName({ displayName }), "update display name");
  }, [conn, displayName, mode]);

  const isSleeping = state.pet.currentActivity === "Sleeping" && state.pet.energy < 80;

  const sendAction = useMemo(
    () => (action: ActionType, teachLesson?: string) => {
      if (state.pet.hunger <= 0 && action !== "feed") return;
      if (state.pet.energy <= 0 && actionCostsEnergy(action)) return;

      const cleanlinessBeforeSleep = state.pet.cleanliness;
      if (action === "sleep") {
        pendingSleepCleanliness.current = cleanlinessBeforeSleep;
        pendingSleepExpiresAt.current = Date.now() + 5000;
      } else {
        pendingSleepCleanliness.current = null;
        pendingSleepExpiresAt.current = 0;
      }

      if (!spacetimeEnabled()) {
        setState((current) => reducePetAction(current, action, displayName));
        return;
      }
      if (mode !== "spacetimedb" || !conn) return;

      setState((current) => {
        const optimistic = reducePetAction(current, action, displayName);
        // Keep live community stats from SpacetimeDB during optimistic UI updates.
        return {
          ...optimistic,
          community: current.community
        };
      });
      const rollbackToShared = () => {
        setState(applyPendingSleepCleanliness(fromSpacetime(conn), pendingSleepCleanliness, pendingSleepExpiresAt));
      };

      switch (action) {
        case "feed":
          callReducer(conn.reducers.feedPet({ userId: displayName }), "feed pet", rollbackToShared);
          break;
        case "play":
          callReducer(conn.reducers.playWithPet({ userId: displayName }), "play with pet", rollbackToShared);
          break;
        case "clean":
          callReducer(conn.reducers.cleanPet({ userId: displayName }), "clean pet", rollbackToShared);
          break;
        case "teach":
          if (!teachLesson?.trim()) return;
          callReducer(
            conn.reducers.teachPet({ userId: displayName, lesson: teachLesson.trim() }),
            "teach pet",
            rollbackToShared
          );
          break;
        case "sleep":
          callReducer(
            conn.reducers.putPetToSleep({ userId: displayName, cleanlinessBeforeSleep }),
            "put pet to sleep",
            rollbackToShared
          );
          break;
        case "explore":
          callReducer(conn.reducers.exploreWithPet({ userId: displayName }), "explore with pet", rollbackToShared);
          break;
      }
    },
    [conn, displayName, mode, state.pet.cleanliness, state.pet.energy, state.pet.hunger]
  );

  const teachPet = useMemo(
    () => (lesson: string) => {
      sendAction("teach", lesson);
    },
    [sendAction]
  );

  const saveArtStroke = useMemo(
    () => (stroke: DraftArtStroke) => {
      if (stroke.points.length < 2) return;
      const payload = {
        points: stroke.points,
        color: stroke.color,
        size: stroke.size
      };
      if (mode === "spacetimedb" && conn) {
        callReducer(
          conn.reducers.addArtStroke({
            userId: displayName,
            strokeJson: JSON.stringify(payload)
          }),
          "add art stroke"
        );
        return;
      }
      if (spacetimeEnabled()) return;
      setArtStrokes((current) => [
        {
          id: crypto.randomUUID(),
          userId: displayName,
          points: stroke.points,
          color: stroke.color,
          size: stroke.size,
          createdAt: new Date().toISOString()
        },
        ...current
      ].slice(0, 500));
    },
    [conn, displayName, mode]
  );

  const clearArtStrokes = useMemo(
    () => () => {
      if (mode === "spacetimedb" && conn) {
        callReducer(conn.reducers.clearArtStrokes({}), "clear art strokes");
        return;
      }
      if (spacetimeEnabled()) return;
      setArtStrokes([]);
    },
    [conn, mode]
  );

  const recordThought = useMemo(
    () => (thought: string, memory?: string, personalitySummary?: string) => {
      if (mode === "spacetimedb" && conn) {
        callReducer(conn.reducers.generatePetThought({
          thoughtText: thought,
          personalitySummary: personalitySummary ?? state.pet.personalitySummary
        }), "generate pet thought");
        if (memory) {
          callReducer(conn.reducers.addMemory({ memoryText: memory, importance: 2 }), "add memory");
        }
        return;
      }

      if (spacetimeEnabled()) return;
      setState((current) => ({
        ...current,
        pet: {
          ...current.pet,
          personalitySummary: personalitySummary ?? current.pet.personalitySummary
        },
        thoughts: [{ id: crypto.randomUUID(), thoughtText: thought, createdAt: new Date().toISOString() }, ...current.thoughts].slice(0, 8),
        memories: memory
          ? [{ id: crypto.randomUUID(), memoryText: memory, importance: 2, createdAt: new Date().toISOString() }, ...current.memories].slice(0, 8)
          : current.memories
      }));
    },
    [conn, mode, state.pet.personalitySummary]
  );

  return {
    state,
    mode,
    connectionMessage,
    displayName,
    setDisplayName,
    isSleeping,
    artStrokes,
    sendAction,
    teachPet,
    saveArtStroke,
    clearArtStrokes,
    recordThought
  };
}

function spacetimeEnabled() {
  return process.env.NEXT_PUBLIC_STDB_ENABLED === "true" || process.env.NEXT_PUBLIC_SPACETIMEDB_ENABLED === "true";
}

function resolveClientUri() {
  const uri = process.env.NEXT_PUBLIC_STDB_URI ?? process.env.NEXT_PUBLIC_SPACETIMEDB_HOST;
  if (!uri) return "http://localhost:3002";
  if (uri.startsWith("ws://")) return `http://${uri.slice("ws://".length)}`;
  if (uri.startsWith("wss://")) return `https://${uri.slice("wss://".length)}`;
  if (uri.startsWith("http://") || uri.startsWith("https://")) return uri;
  return uri;
}

function isUnauthorizedError(error: Error) {
  return /unauthorized|forbidden|401/i.test(error.message);
}

function initialClientState(): SharedPetState {
  const base = initialSharedPetState();
  if (!spacetimeEnabled()) return base;
  return {
    ...base,
    community: {
      ...base.community,
      onlineUsers: 0
    }
  };
}

function initialDisplayName() {
  if (typeof window === "undefined") return names[Math.floor(Math.random() * names.length)];
  const saved = window.localStorage.getItem("tomodachi-display-name");
  if (!saved) return names[Math.floor(Math.random() * names.length)];
  return normalizeDisplayName(saved);
}

function normalizeDisplayName(value: string) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return "Keeper";
  return trimmed.slice(0, 24);
}

function fromSpacetime(conn: DbConnection): SharedPetState {
  const fallback = initialSharedPetState();
  const petRow = latest([...conn.db.pet.iter()]);
  const actions = [...conn.db.pet_action.iter()].sort(sortNewestFirst).slice(0, 20);
  const memories = uniqueMemories([...conn.db.pet_memory.iter()].sort(sortNewestFirst)).slice(0, 10);
  const thoughts = [...conn.db.pet_thought.iter()].sort(sortNewestFirst).slice(0, 8);
  const presence = [...conn.db.user_presence.iter()];
  const todayCounts = actionCounts(actions);
  const pet = petRow ? mapPet(petRow) : fallback.pet;
  const top = Object.entries(todayCounts).sort((a, b) => b[1] - a[1])[0]?.[0] as ActionType | undefined;

  return {
    pet,
    actions: actions.map(mapAction),
    memories: memories.map(mapMemory),
    thoughts: thoughts.length > 0 ? thoughts.map(mapThought) : fallback.thoughts,
    community: {
      onlineUsers: presence.length,
      todayCounts,
      traits: traitsFromCounts(todayCounts),
      moodTrend: pet.mood,
      evolutionTendency: top === "teach" ? "Scholar" : top === "explore" ? "Trailfinder" : top === "feed" ? "Snack Sage" : "Joy Sprite",
      encouragement: top ?? "care"
    }
  };
}

function mapArtStrokes(conn: DbConnection): ArtStroke[] {
  return [...conn.db.art_stroke.iter()]
    .sort(sortNewestFirst)
    .map(mapArtStroke)
    .slice(0, 500);
}

function mapPet(row: PetRow): SharedPetState["pet"] {
  return {
    id: Number(row.id),
    name: row.name,
    hunger: row.hunger,
    happiness: row.happiness,
    energy: row.energy,
    cleanliness: row.cleanliness,
    intelligence: row.intelligence,
    mood: row.mood,
    currentActivity: row.currentActivity,
    personalitySummary: row.personalitySummary,
    evolutionStage: row.evolutionStage,
    age: row.age,
    bornAt: toIso(row.bornAt),
    updatedAt: toIso(row.updatedAt)
  };
}

function mapAction(row: PetActionRow): SharedPetState["actions"][number] {
  return {
    id: String(row.id),
    userId: row.userId,
    actionType: row.actionType as ActionType,
    effectSummary: row.effectSummary,
    createdAt: toIso(row.createdAt)
  };
}

function mapMemory(row: PetMemoryRow): SharedPetState["memories"][number] {
  return {
    id: String(row.id),
    memoryText: row.memoryText,
    importance: row.importance,
    createdAt: toIso(row.createdAt)
  };
}

function mapThought(row: PetThoughtRow): SharedPetState["thoughts"][number] {
  return {
    id: String(row.id),
    thoughtText: row.thoughtText,
    createdAt: toIso(row.createdAt)
  };
}

function mapArtStroke(row: ArtStrokeRow): ArtStroke {
  const parsed = parseStrokeJson(row.strokeJson);
  return {
    id: String(row.id),
    userId: row.userId,
    points: parsed.points,
    color: parsed.color,
    size: parsed.size,
    createdAt: toIso(row.createdAt)
  };
}

function parseStrokeJson(raw: string): DraftArtStroke {
  try {
    const value = JSON.parse(raw) as Partial<DraftArtStroke>;
    const points = Array.isArray(value.points)
      ? value.points.filter((point): point is DrawPoint =>
        typeof point === "object" &&
        point !== null &&
        typeof (point as DrawPoint).x === "number" &&
        typeof (point as DrawPoint).y === "number"
      )
      : [];
    return {
      points,
      color: typeof value.color === "string" ? value.color : "#563b60",
      size: typeof value.size === "number" && value.size > 0 ? value.size : 4
    };
  } catch {
    return { points: [], color: "#563b60", size: 4 };
  }
}

function actionCounts(actions: PetActionRow[]): Record<ActionType, number> {
  return actions.reduce(
    (counts, action) => {
      const key = action.actionType as ActionType;
      if (key in counts) counts[key] += 1;
      return counts;
    },
    { feed: 0, play: 0, clean: 0, teach: 0, sleep: 0, explore: 0 }
  );
}

function traitsFromCounts(counts: Record<ActionType, number>) {
  const traitMap: Record<ActionType, string> = {
    feed: "Food-Loving",
    play: "Energetic",
    clean: "Sparkly",
    teach: "Scholar",
    sleep: "Sleepy",
    explore: "Adventurous"
  };
  return (Object.entries(counts).sort((a, b) => b[1] - a[1]) as [ActionType, number][])
    .filter(([, count]) => count > 0)
    .slice(0, 4)
    .map(([action]) => traitMap[action]);
}

function applyPendingSleepCleanliness(
  next: SharedPetState,
  pendingCleanliness: { current: number | null },
  expiresAt: { current: number }
) {
  const value = pendingCleanliness.current;
  if (value === null) return next;

  if (Date.now() > expiresAt.current) {
    pendingCleanliness.current = null;
    expiresAt.current = 0;
    return next;
  }

  if (next.pet.currentActivity !== "Sleeping") return next;

  if (next.pet.cleanliness === value) {
    pendingCleanliness.current = null;
    expiresAt.current = 0;
    return next;
  }

  return {
    ...next,
    pet: {
      ...next.pet,
      cleanliness: value
    }
  };
}

function latest<T>(rows: T[]): T | undefined {
  return rows[0];
}

function sortCreatedDesc(a: { createdAt: unknown }, b: { createdAt: unknown }) {
  return toIso(b.createdAt).localeCompare(toIso(a.createdAt));
}

function sortNewestFirst(a: { id: bigint; createdAt: unknown }, b: { id: bigint; createdAt: unknown }) {
  if (a.id === b.id) return sortCreatedDesc(a, b);
  return a.id > b.id ? -1 : 1;
}

function uniqueMemories(memories: PetMemoryRow[]) {
  const seen = new Set<string>();
  return memories.filter((memory) => {
    const key = memory.memoryText.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function toIso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  if (typeof value === "number") return new Date(value).toISOString();
  if (typeof value === "bigint") return new Date(Number(value)).toISOString();
  if (value && typeof value === "object") {
    const candidate = value as { toDate?: () => Date; toISOString?: () => string };
    if (typeof candidate.toISOString === "function") return candidate.toISOString();
    if (typeof candidate.toDate === "function") return candidate.toDate().toISOString();
  }
  return String(value);
}

function safeReducer(
  promise: Promise<void>,
  label: string,
  onError?: (message: string) => void,
  onFailure?: () => void
) {
  promise.catch((error) => {
    const detail = error instanceof Error ? `: ${error.message}` : "";
    const message = `Reducer failed: ${label}${detail}`;
    onError?.(message);
    onFailure?.();
    console.warn(`SpaceTimeDB reducer failed (${label}).`, error);
  });
}
