export type ActionType = "feed" | "play" | "clean" | "teach" | "sleep" | "explore";
export type PetReaction = ActionType | "idle";

type TickAction = "tick";

export interface Pet {
  id: number;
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
  bornAt: string;
  updatedAt: string;
}

export interface PetAction {
  id: string;
  userId: string;
  actionType: ActionType | TickAction;
  effectSummary: string;
  createdAt: string;
}

export interface PetMemory {
  id: string;
  memoryText: string;
  importance: number;
  createdAt: string;
}

export interface PetThought {
  id: string;
  thoughtText: string;
  createdAt: string;
}

export interface CommunityState {
  onlineUsers: number;
  todayCounts: Record<ActionType, number>;
  traits: string[];
  moodTrend: string;
  evolutionTendency: string;
  encouragement: string;
}

export interface SharedPetState {
  pet: Pet;
  actions: PetAction[];
  memories: PetMemory[];
  thoughts: PetThought[];
  community: CommunityState;
}

const baseCounts: Record<ActionType, number> = {
  feed: 42,
  play: 31,
  clean: 14,
  teach: 25,
  sleep: 8,
  explore: 29
};

const simulatedOnlineUsers = 3;
const explorationMemories = [
  "Discovered a shiny path that smelled faintly like strawberries.",
  "Found a pebble shaped like a tiny moon.",
  "Peeked under a digital fern and heard something humming.",
  "Followed a soft blue glow to a cozy hidden corner.",
  "Spotted a cloud that looked exactly like a snack.",
  "Brought back a little map with one mysterious X on it."
];

export function actionCostsEnergy(actionType: ActionType) {
  return actionType === "feed" || actionType === "play" || actionType === "teach" || actionType === "explore";
}

export function initialSharedPetState(): SharedPetState {
  const now = new Date().toISOString();
  return {
    pet: derivePet({
      id: 1,
      name: "Mochi",
      hunger: 68,
      happiness: 74,
      energy: 61,
      cleanliness: 72,
      intelligence: 38,
      mood: "Bright",
      currentActivity: "Watching everyone",
      personalitySummary: "Curious Community Bean",
      evolutionStage: "Sproutling",
      age: 1,
      bornAt: now,
      updatedAt: now
    }),
    actions: [
      action("Someone", "explore", "The pet discovered a strange rock."),
      action("Alex", "feed", "Alex fed the pet."),
      action("Mina", "teach", "Mina taught the pet about music.")
    ],
    memories: [
      { id: crypto.randomUUID(), memoryText: "Found a strange rock and decided it was probably important.", importance: 2, createdAt: now },
      { id: crypto.randomUUID(), memoryText: "Learned that music can make the whole room feel warmer.", importance: 2, createdAt: now }
    ],
    thoughts: [
      { id: crypto.randomUUID(), thoughtText: "I wonder what's beyond this screen.", createdAt: now },
      { id: crypto.randomUUID(), thoughtText: "Everyone keeps feeding me. Snacks might be the meaning of life.", createdAt: now }
    ],
    community: deriveCommunity(baseCounts, "Bright")
  };
}

export function reducePetAction(state: SharedPetState, actionType: ActionType | TickAction, displayName: string): SharedPetState {
  const now = new Date().toISOString();
  const pet = { ...state.pet };
  if (actionType !== "tick" && pet.hunger <= 0 && actionType !== "feed") {
    return state;
  }
  if (actionType !== "tick" && pet.energy <= 0 && actionCostsEnergy(actionType)) {
    return state;
  }

  const counts = { ...state.community.todayCounts };
  let summary = "";
  let memory: PetMemory | undefined;

  switch (actionType) {
    case "feed":
      pet.hunger += 14;
      pet.happiness += 6;
      pet.energy -= 3;
      pet.currentActivity = "Eating";
      counts.feed += 1;
      summary = `${displayName} fed the pet.`;
      break;
    case "play":
      pet.hunger -= 6;
      pet.happiness += 13;
      pet.energy -= 10;
      pet.cleanliness -= 8;
      pet.currentActivity = "Bouncing";
      counts.play += 1;
      summary = `${displayName} played with the pet.`;
      break;
    case "clean":
      pet.cleanliness += 18;
      pet.happiness -= 3;
      pet.currentActivity = "Getting polished";
      counts.clean += 1;
      summary = `${displayName} cleaned the pet.`;
      break;
    case "teach":
      pet.intelligence += 1;
      pet.energy -= 8;
      pet.currentActivity = "Studying";
      counts.teach += 1;
      summary = `${displayName} taught the pet something new.`;
      break;
    case "sleep":
      pet.cleanliness = state.pet.cleanliness;
      pet.energy = pet.currentActivity === "Sleeping" && pet.energy >= 80 ? pet.energy : pet.energy + 20;
      pet.happiness += 2;
      pet.currentActivity = pet.currentActivity === "Sleeping" && pet.energy >= 80 ? "Watching everyone" : "Sleeping";
      counts.sleep += 1;
      summary = `${displayName} tucked the pet in for a nap.`;
      break;
    case "explore":
      pet.hunger -= 8;
      pet.energy -= 9;
      pet.happiness += 5;
      pet.intelligence += 1;
      pet.cleanliness -= 4;
      pet.currentActivity = "Exploring";
      counts.explore += 1;
      summary = `${displayName} explored with the pet.`;
      memory = {
        id: crypto.randomUUID(),
        memoryText: explorationMemories[(pet.age + counts.explore) % explorationMemories.length],
        importance: 3,
        createdAt: now
      };
      break;
    case "tick":
      pet.hunger -= 2;
      pet.happiness -= 1;
      pet.energy -= pet.currentActivity === "Sleeping" ? -8 : 1;
      pet.cleanliness -= 1;
      pet.currentActivity = pet.currentActivity === "Sleeping" && pet.energy < 92 ? "Sleeping" : "Watching everyone";
      summary = "The pet's needs drifted with time.";
      break;
  }

  pet.updatedAt = now;
  const derived = derivePet(clampPet(pet));
  const actions = actionType === "tick" ? state.actions : [action(displayName, actionType, summary), ...state.actions].slice(0, 20);
  const memories = memory ? [memory, ...state.memories].slice(0, 10) : state.memories;

  return {
    pet: derived,
    actions,
    memories,
    thoughts: state.thoughts,
    community: deriveCommunity(counts, derived.mood)
  };
}

function action(userId: string, actionType: ActionType, effectSummary: string): PetAction {
  return {
    id: crypto.randomUUID(),
    userId,
    actionType,
    effectSummary,
    createdAt: new Date().toISOString()
  };
}

function clampPet(pet: Pet): Pet {
  return {
    ...pet,
    hunger: clamp(pet.hunger),
    happiness: clamp(pet.happiness),
    energy: clamp(pet.energy),
    cleanliness: clamp(pet.cleanliness),
    intelligence: clamp(pet.intelligence)
  };
}

function derivePet(pet: Pet): Pet {
  const age = ageInDays(pet.bornAt, pet.updatedAt);
  const lowest = Math.min(pet.hunger, pet.happiness, pet.energy, pet.cleanliness);
  const mood = lowest < 25 ? "Needy" : pet.energy < 30 ? "Sleepy" : pet.intelligence > 70 ? "Thoughtful" : pet.happiness > 78 ? "Joyful" : "Bright";
  const evolutionStage = age > 45 ? "Glowmigo" : age > 24 ? "Buddybud" : "Sproutling";
  return { ...pet, age, mood, evolutionStage };
}

function deriveCommunity(todayCounts: Record<ActionType, number>, moodTrend: string): CommunityState {
  const sorted = Object.entries(todayCounts).sort((a, b) => b[1] - a[1]) as [ActionType, number][];
  const top = sorted[0][0];
  const traitMap: Record<ActionType, string> = {
    feed: "Food-Loving",
    play: "Energetic",
    clean: "Sparkly",
    teach: "Scholar",
    sleep: "Sleepy",
    explore: "Adventurous"
  };
  return {
    onlineUsers: simulatedOnlineUsers,
    todayCounts,
    traits: sorted.slice(0, 4).map(([key]) => traitMap[key]),
    moodTrend,
    evolutionTendency: top === "teach" ? "Scholar" : top === "explore" ? "Trailfinder" : top === "feed" ? "Snack Sage" : "Joy Sprite",
    encouragement: top
  };
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function ageInDays(bornAt: string, updatedAt: string) {
  const bornMs = Date.parse(bornAt);
  const updatedMs = Date.parse(updatedAt);
  if (Number.isNaN(bornMs) || Number.isNaN(updatedMs)) return 1;
  const diffDays = Math.floor(Math.max(0, updatedMs - bornMs) / 86_400_000);
  return diffDays + 1;
}
