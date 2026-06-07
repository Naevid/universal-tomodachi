import { schema, table, t } from "spacetimedb/server";

const pet = table(
  { name: "pet", public: true },
  {
    id: t.u64().primaryKey(),
    name: t.string(),
    hunger: t.i32(),
    happiness: t.i32(),
    energy: t.i32(),
    cleanliness: t.i32(),
    intelligence: t.i32(),
    mood: t.string(),
    current_activity: t.string(),
    personality_summary: t.string(),
    evolution_stage: t.string(),
    age: t.u32(),
    born_at: t.timestamp(),
    updated_at: t.timestamp()
  }
);

const pet_action = table(
  { name: "pet_action", public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    user_id: t.string().index("btree"),
    action_type: t.string().index("btree"),
    effect_summary: t.string(),
    created_at: t.timestamp()
  }
);

const pet_memory = table(
  { name: "pet_memory", public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    memory_text: t.string(),
    importance: t.i32(),
    created_at: t.timestamp()
  }
);

const pet_thought = table(
  { name: "pet_thought", public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    thought_text: t.string(),
    created_at: t.timestamp()
  }
);

const user_presence = table(
  { name: "user_presence", public: true },
  {
    user_id: t.string().primaryKey(),
    display_name: t.string(),
    connected_at: t.timestamp(),
    last_seen: t.timestamp()
  }
);

const art_stroke = table(
  { name: "art_stroke", public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    user_id: t.string().index("btree"),
    stroke_json: t.string(),
    created_at: t.timestamp()
  }
);

const spacetimedb = schema({ pet, pet_action, pet_memory, pet_thought, user_presence, art_stroke });
const explorationMemories = [
  "Discovered a shiny path that smelled faintly like strawberries.",
  "Found a pebble shaped like a tiny moon.",
  "Peeked under a digital fern and heard something humming.",
  "Followed a soft blue glow to a cozy hidden corner.",
  "Spotted a cloud that looked exactly like a snack.",
  "Brought back a little map with one mysterious X on it."
];

export default spacetimedb;

export const initialize_pet = spacetimedb.reducer({}, (ctx) => {
  const existing = ctx.db.pet.id.find(1n);
  if (existing) return;

  ctx.db.pet.insert({
    id: 1n,
    name: "Mochi",
    hunger: 68,
    happiness: 74,
    energy: 61,
    cleanliness: 72,
    intelligence: 38,
    mood: "Bright",
    current_activity: "Watching everyone",
    personality_summary: "Curious Community Bean",
    evolution_stage: "Sproutling",
    age: 1,
    born_at: ctx.timestamp,
    updated_at: ctx.timestamp
  });
});

export const feed_pet = spacetimedb.reducer({ user_id: t.string() }, (ctx, { user_id }) => {
  mutatePet(ctx, user_id, "feed", "fed the pet.", (row) => ({
    hunger: row.hunger + 14,
    happiness: row.happiness + 6,
    energy: row.energy - 3,
    current_activity: "Eating"
  }));
});

export const play_with_pet = spacetimedb.reducer({ user_id: t.string() }, (ctx, { user_id }) => {
  mutatePet(ctx, user_id, "play", "played with the pet.", (row) => ({
    hunger: row.hunger - 6,
    happiness: row.happiness + 13,
    energy: row.energy - 10,
    cleanliness: row.cleanliness - 8,
    current_activity: "Bouncing"
  }));
});

export const clean_pet = spacetimedb.reducer({ user_id: t.string() }, (ctx, { user_id }) => {
  mutatePet(ctx, user_id, "clean", "cleaned the pet.", (row) => ({
    cleanliness: row.cleanliness + 18,
    happiness: row.happiness - 3,
    current_activity: "Getting polished"
  }));
});

export const teach_pet = spacetimedb.reducer({ user_id: t.string(), lesson: t.string() }, (ctx, { user_id, lesson }) => {
  mutatePet(ctx, user_id, "teach", `taught the pet that ${lesson}.`, (row) => ({
    intelligence: row.intelligence + 1,
    energy: row.energy - 8,
    current_activity: "Studying"
  }));
  ctx.db.pet_memory.insert({
    id: 0n,
    memory_text: `Fact learned: ${lesson}`,
    importance: 4,
    created_at: ctx.timestamp
  });
});

export const put_pet_to_sleep = spacetimedb.reducer(
  { user_id: t.string(), cleanliness_before_sleep: t.i32() },
  (ctx, { user_id, cleanliness_before_sleep }) => {
    mutatePet(ctx, user_id, "sleep", "tucked the pet in for a nap.", (row) => ({
      cleanliness: cleanliness_before_sleep,
      energy: row.current_activity === "Sleeping" && row.energy >= 80 ? row.energy : row.energy + 20,
      happiness: row.happiness + 2,
      current_activity: row.current_activity === "Sleeping" && row.energy >= 80 ? "Watching everyone" : "Sleeping"
    }));
  }
);

export const explore_with_pet = spacetimedb.reducer({ user_id: t.string() }, (ctx, { user_id }) => {
  const row = mustPet(ctx);
  const memoryCount = [...ctx.db.pet_memory.iter()].length;
  mutatePet(ctx, user_id, "explore", "explored with the pet.", (row) => ({
    hunger: row.hunger - 8,
    happiness: row.happiness + 5,
    energy: row.energy - 9,
    intelligence: row.intelligence + 1,
    cleanliness: row.cleanliness - 4,
    current_activity: "Exploring"
  }));

  ctx.db.pet_memory.insert({
    id: 0n,
    memory_text: explorationMemories[memoryCount % explorationMemories.length],
    importance: 3,
    created_at: ctx.timestamp
  });
});

export const update_pet_mood = spacetimedb.reducer({}, (ctx) => {
  const row = mustPet(ctx);
  ctx.db.pet.id.update(withDerivedFields({ ...row, updated_at: ctx.timestamp }));
});

export const generate_pet_thought = spacetimedb.reducer({ thought_text: t.string(), personality_summary: t.string() }, (ctx, args) => {
  const row = mustPet(ctx);
  ctx.db.pet.id.update({ ...row, personality_summary: args.personality_summary, updated_at: ctx.timestamp });
  ctx.db.pet_thought.insert({
    id: 0n,
    thought_text: args.thought_text,
    created_at: ctx.timestamp
  });
});

export const add_memory = spacetimedb.reducer({ memory_text: t.string(), importance: t.i32() }, (ctx, args) => {
  ctx.db.pet_memory.insert({
    id: 0n,
    memory_text: args.memory_text,
    importance: clamp(args.importance),
    created_at: ctx.timestamp
  });
});

export const update_display_name = spacetimedb.reducer({ display_name: t.string() }, (ctx, { display_name }) => {
  const userId = ctx.sender.toHexString();
  const existing = ctx.db.user_presence.user_id.find(userId);
  if (existing) {
    ctx.db.user_presence.user_id.update({
      ...existing,
      display_name,
      last_seen: ctx.timestamp
    });
    return;
  }

  ctx.db.user_presence.insert({
    user_id: userId,
    display_name,
    connected_at: ctx.timestamp,
    last_seen: ctx.timestamp
  });
});

export const add_art_stroke = spacetimedb.reducer({ user_id: t.string(), stroke_json: t.string() }, (ctx, args) => {
  ctx.db.art_stroke.insert({
    id: 0n,
    user_id: args.user_id,
    stroke_json: args.stroke_json,
    created_at: ctx.timestamp
  });
});

export const clear_art_strokes = spacetimedb.reducer({}, (ctx) => {
  for (const stroke of ctx.db.art_stroke.iter()) {
    ctx.db.art_stroke.id.delete(stroke.id);
  }
});

export const on_connect = spacetimedb.clientConnected((ctx) => {
  const userId = ctx.sender.toHexString();
  const existing = ctx.db.user_presence.user_id.find(userId);
  if (existing) {
    ctx.db.user_presence.user_id.update({
      ...existing,
      last_seen: ctx.timestamp
    });
    return;
  }

  ctx.db.user_presence.insert({
    user_id: userId,
    display_name: `Keeper ${userId.slice(0, 5)}`,
    connected_at: ctx.timestamp,
    last_seen: ctx.timestamp
  });
});

export const on_disconnect = spacetimedb.clientDisconnected((ctx) => {
  const userId = ctx.sender.toHexString();
  ctx.db.user_presence.user_id.delete(userId);
});

function mutatePet(
  ctx: any,
  userId: string,
  actionType: string,
  effect: string,
  patcher: (row: any) => Partial<any>
) {
  const row = mustPet(ctx);
  if (row.hunger <= 0 && actionType !== "feed") {
    throw new Error("The pet is too hungry. Feed it first.");
  }
  if (row.energy <= 0 && actionCostsEnergy(actionType)) {
    throw new Error("The pet is too tired for that.");
  }

  const next = withDerivedFields({
    ...row,
    ...patcher(row),
    updated_at: ctx.timestamp
  });

  ctx.db.pet.id.update(next);
  ctx.db.pet_action.insert({
    id: 0n,
    user_id: userId,
    action_type: actionType,
    effect_summary: `${userId} ${effect}`,
    created_at: ctx.timestamp
  });
}

function mustPet(ctx: any) {
  const row = ctx.db.pet.id.find(1n);
  if (!row) throw new Error("Pet has not been initialized.");
  return row;
}

function withDerivedFields(row: any) {
  const hunger = clamp(row.hunger);
  const happiness = clamp(row.happiness);
  const energy = clamp(row.energy);
  const cleanliness = clamp(row.cleanliness);
  const intelligence = clamp(row.intelligence);
  const lowest = Math.min(hunger, happiness, energy, cleanliness);
  const mood = lowest < 25 ? "Needy" : energy < 30 ? "Sleepy" : intelligence > 70 ? "Thoughtful" : happiness > 78 ? "Joyful" : "Bright";
  const age = ageInDays(row.born_at, row.updated_at);
  const evolution_stage = age > 45 ? "Glowmigo" : age > 24 ? "Buddybud" : "Sproutling";

  return {
    ...row,
    hunger,
    happiness,
    energy,
    cleanliness,
    intelligence,
    age,
    mood,
    evolution_stage
  };
}

function actionCostsEnergy(actionType: string) {
  return actionType === "feed" || actionType === "play" || actionType === "teach" || actionType === "explore";
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function ageInDays(bornAt: any, current: any) {
  const bornMs = toMillis(bornAt);
  const currentMs = Math.max(bornMs, toMillis(current));
  const diffDays = Math.floor((currentMs - bornMs) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

function toMillis(value: any) {
  if (value instanceof Date) return value.getTime();
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? Date.now() : parsed;
}
