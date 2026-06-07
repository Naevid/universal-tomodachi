"use client";

import {
  Bath,
  Bed,
  BookOpen,
  Compass,
  Cookie,
  Gamepad2,
  HeartPulse,
  Sparkles,
  Wifi
} from "lucide-react";
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { ActionType, PetReaction, actionCostsEnergy } from "@/lib/pet-sim";
import { ArtStroke, DrawPoint, useSharedPet } from "@/spacetime/use-shared-pet";

const actionMeta: Record<ActionType, { label: string; Icon: typeof Cookie; className: string }> = {
  sleep: { label: "Sleep", Icon: Bed, className: "action-sleep" },
  feed: { label: "Feed", Icon: Cookie, className: "action-feed" },
  teach: { label: "Teach", Icon: BookOpen, className: "action-teach" },
  play: { label: "Play", Icon: Gamepad2, className: "action-play" },
  explore: { label: "Explore", Icon: Compass, className: "action-explore" },
  clean: { label: "Clean", Icon: Bath, className: "action-clean" }
};

export default function Home() {
  const {
    state,
    mode,
    connectionMessage,
    displayName,
    setDisplayName,
    artStrokes,
    sendAction,
    teachPet,
    saveArtStroke,
    clearArtStrokes,
    recordThought
  } = useSharedPet();
  const [reaction, setReaction] = useState<PetReaction>("idle");
  const [thoughtIndex, setThoughtIndex] = useState(0);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [teachOpen, setTeachOpen] = useState(false);
  const onlineUsers = mode === "spacetimedb" ? state.community.onlineUsers : 0;
  const dirtLevel = Number((1 - state.pet.cleanliness / 100).toFixed(2));
  const outOfEnergy = state.pet.energy <= 0;
  const starving = state.pet.hunger <= 0;

  useEffect(() => {
    const rotate = window.setInterval(() => {
      setThoughtIndex((current) => current + 1);
    }, 5200);
    return () => window.clearInterval(rotate);
  }, []);

  useEffect(() => {
    const generate = window.setInterval(async () => {
      const response = await fetch("/api/thought", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pet: state.pet,
          recentActions: state.actions.slice(0, 5),
          recentMemories: state.memories.slice(0, 4),
          taughtFacts: state.memories
            .map((memory) => memory.memoryText)
            .filter((text) => text.startsWith("Fact learned: "))
            .map((text) => text.replace("Fact learned: ", ""))
            .slice(0, 8),
          community: state.community
        })
      });
      const data = (await response.json()) as { thought?: string; memory?: string; personalitySummary?: string };
      if (data.thought) recordThought(data.thought, data.memory, data.personalitySummary);
    }, 26000);
    return () => window.clearInterval(generate);
  }, [recordThought, state]);

  const activeThought = state.thoughts[thoughtIndex % state.thoughts.length]?.thoughtText;

  const handleAction = (action: ActionType) => {
    if (isActionLocked(action, outOfEnergy, starving)) return;

    if (action === "teach") {
      setTeachOpen(true);
      return;
    }
    setReaction(action);
    if (action === "play") {
      setCanvasOpen(true);
    }
    sendAction(action);
    window.setTimeout(() => setReaction("idle"), 1800);
  };

  const mostCommon = useMemo(() => {
    const entries = Object.entries(state.community.todayCounts).sort((a, b) => b[1] - a[1]);
    return entries[0]?.[0] ?? "feed";
  }, [state.community.todayCounts]);

  return (
    <main className="page-shell">
      <section className="device" aria-label="Shared virtual pet device">
        <div className="device-top">
          <div className={`connection-pill mode-${mode}`}>
            <Wifi size={16} />
            {mode === "spacetimedb" ? "Connected to shared pet" : connectionMessage}
          </div>
          <div className="online-count">
            {onlineUsers} {onlineUsers === 1 ? "user" : "users"} caring for the pet
          </div>
          <label className="name-entry">
            <span>Your name</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={24}
              placeholder="Enter your name"
            />
          </label>
        </div>

        <div className="playfield">
          <ActionButton action="sleep" onClick={handleAction} disabled={isActionLocked("sleep", outOfEnergy, starving)} />
          <ActionButton action="feed" onClick={handleAction} disabled={isActionLocked("feed", outOfEnergy, starving)} />
          <ActionButton action="teach" onClick={handleAction} disabled={isActionLocked("teach", outOfEnergy, starving)} />
          <ActionButton action="play" onClick={handleAction} disabled={isActionLocked("play", outOfEnergy, starving)} />
          <ActionButton action="explore" onClick={handleAction} disabled={isActionLocked("explore", outOfEnergy, starving)} />
          <ActionButton action="clean" onClick={handleAction} disabled={isActionLocked("clean", outOfEnergy, starving)} />

          <div className="lcd">
            <div
              className={`pet-sprite reaction-${reaction}`}
              style={{ ["--dirt-level" as string]: dirtLevel }}
              aria-label={`${state.pet.name}, ${state.pet.mood}`}
            >
              <div className="ear ear-left" />
              <div className="ear ear-right" />
              <div className="face">
                <span className="eye eye-left" />
                <span className="eye eye-right" />
                <span className="mouth" />
              </div>
              <div className="belly" />
              <span className="particle particle-one">{particleFor(reaction, 0)}</span>
              <span className="particle particle-two">{particleFor(reaction, 1)}</span>
              <span className="particle particle-three">{particleFor(reaction, 2)}</span>
            </div>
            <div className="pet-label">
              <h1>{state.pet.name}</h1>
              <p>{state.pet.currentActivity} - {state.pet.mood}</p>
            </div>
            <div className="thought-bubble">{activeThought}</div>
          </div>
        </div>

        <div className="status-grid">
          <StatBar label="Hunger" value={state.pet.hunger} />
          <StatBar label="Happiness" value={state.pet.happiness} />
          <StatBar label="Energy" value={state.pet.energy} />
          <StatBar label="Cleanliness" value={state.pet.cleanliness} />
          <StatBar label="Intelligence" value={state.pet.intelligence} />
        </div>

        <div className="device-footer">
          <span>Age {state.pet.age}</span>
        </div>
      </section>

      <aside className="side-panel">
        <section>
          <h2><HeartPulse size={18} /> Community Pulse</h2>
          <div className="pulse-list">
            <p>Most common today: <strong>{labelFor(mostCommon)}</strong></p>
            <p>Mood trend: <strong>{state.community.moodTrend}</strong></p>
            <p>Evolution tendency: <strong>{state.community.evolutionTendency}</strong></p>
            <p>The community is encouraging <strong>{state.community.encouragement}</strong>.</p>
          </div>
          <div className="traits">
            {state.community.traits.map((trait) => (
              <span key={trait}>{trait}</span>
            ))}
          </div>
        </section>

        <section>
          <h2><Sparkles size={18} /> Live Activity</h2>
          <ol className="feed">
            {state.actions.slice(0, 8).map((action) => (
              <li key={action.id}>{action.effectSummary}</li>
            ))}
          </ol>
        </section>

        <section>
          <h2>Recent Memories</h2>
          <ol className="memories">
            {state.memories.slice(0, 4).map((memory) => (
              <li key={memory.id}>{memory.memoryText}</li>
            ))}
          </ol>
        </section>
      </aside>
      <CollaborativeCanvasModal
        open={canvasOpen}
        onClose={() => setCanvasOpen(false)}
        strokes={artStrokes}
        onStroke={saveArtStroke}
        onClear={clearArtStrokes}
      />
      <TeachModal
        open={teachOpen}
        onClose={() => setTeachOpen(false)}
        onTeach={(lesson) => {
          teachPet(lesson);
          setReaction("teach");
          window.setTimeout(() => setReaction("idle"), 1800);
          setTeachOpen(false);
        }}
      />
    </main>
  );
}

function CollaborativeCanvasModal({
  open,
  onClose,
  strokes,
  onStroke,
  onClear
}: {
  open: boolean;
  onClose: () => void;
  strokes: ArtStroke[];
  onStroke: (stroke: { points: DrawPoint[]; color: string; size: number }) => void;
  onClear: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [color, setColor] = useState("#563b60");
  const [size, setSize] = useState(4);
  const [draft, setDraft] = useState<DrawPoint[]>([]);
  const drawing = useRef(false);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.clearRect(0, 0, canvas.width, canvas.height);
    const ordered = [...strokes].reverse();
    for (const stroke of ordered) {
      drawStroke(context, stroke.points, stroke.color, stroke.size);
    }
    if (draft.length > 1) {
      drawStroke(context, draft, color, size);
    }
  }, [color, draft, open, size, strokes]);

  if (!open) return null;

  return (
    <div className="canvas-modal-backdrop" role="dialog" aria-modal="true" aria-label="Collaborative canvas">
      <section className="canvas-modal">
        <header className="canvas-header">
          <h2>Collaborative Play Canvas</h2>
          <button onClick={onClose} type="button">Close</button>
        </header>
        <div className="canvas-controls">
          <label>
            Color
            <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
          </label>
          <label>
            Brush
            <input
              type="range"
              min={1}
              max={16}
              value={size}
              onChange={(event) => setSize(Number(event.target.value))}
            />
          </label>
          <button type="button" onClick={onClear}>Clear Board</button>
        </div>
        <canvas
          ref={canvasRef}
          className="collab-canvas"
          width={900}
          height={500}
          onPointerDown={(event) => {
            drawing.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            setDraft([pointFromEvent(event)]);
          }}
          onPointerMove={(event) => {
            if (!drawing.current) return;
            const next = pointFromEvent(event);
            setDraft((current) => [...current, next]);
          }}
          onPointerUp={() => {
            drawing.current = false;
            if (draft.length > 1) {
              onStroke({ points: draft, color, size });
            }
            setDraft([]);
          }}
          onPointerLeave={() => {
            if (!drawing.current) return;
            drawing.current = false;
            if (draft.length > 1) {
              onStroke({ points: draft, color, size });
            }
            setDraft([]);
          }}
        />
      </section>
    </div>
  );
}

function TeachModal({
  open,
  onClose,
  onTeach
}: {
  open: boolean;
  onClose: () => void;
  onTeach: (lesson: string) => void;
}) {
  const [lesson, setLesson] = useState("");
  if (!open) return null;
  return (
    <div className="canvas-modal-backdrop" role="dialog" aria-modal="true" aria-label="Teach the pet">
      <section className="canvas-modal teach-modal">
        <header className="canvas-header">
          <h2>Teach Mochi a fact</h2>
          <button onClick={onClose} type="button">Close</button>
        </header>
        <label className="teach-label">
          <span>What fact should Mochi learn?</span>
          <textarea
            value={lesson}
            onChange={(event) => setLesson(event.target.value)}
            maxLength={140}
            placeholder="Example: Honey never spoils."
          />
        </label>
        <div className="teach-actions">
          <button className="teach-cancel" type="button" onClick={onClose}>Cancel</button>
          <button
            className="teach-submit"
            type="button"
            onClick={() => {
              const trimmed = lesson.trim();
              if (!trimmed) return;
              onTeach(trimmed);
              setLesson("");
            }}
            disabled={!lesson.trim()}
          >
            Teach Fact
          </button>
        </div>
      </section>
    </div>
  );
}

function ActionButton({
  action,
  onClick,
  disabled
}: {
  action: ActionType;
  onClick: (action: ActionType) => void;
  disabled: boolean;
}) {
  const { label, Icon, className } = actionMeta[action];
  return (
    <button className={`pet-action ${className}`} onClick={() => onClick(action)} disabled={disabled} title={label}>
      <Icon size={22} />
      <span>{label}</span>
    </button>
  );
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <div className="stat-label">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="bar">
        <span style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function particleFor(reaction: PetReaction, index: number) {
  const particles: Record<PetReaction, string[]> = {
    idle: ["", "", ""],
    feed: ["♥", "*", "♥"],
    play: ["♪", "!", "♥"],
    clean: ["o", "✦", "o"],
    teach: ["?", "book", "!"],
    sleep: ["Z", "z", "z"],
    explore: ["◇", "!", "✦"]
  };
  return particles[reaction][index];
}

function labelFor(action: string) {
  return action in actionMeta ? actionMeta[action as ActionType].label : action;
}

function pointFromEvent(event: PointerEvent<HTMLCanvasElement>): DrawPoint {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * event.currentTarget.width;
  const y = ((event.clientY - rect.top) / rect.height) * event.currentTarget.height;
  return { x, y };
}

function drawStroke(
  context: CanvasRenderingContext2D,
  points: DrawPoint[],
  color: string,
  size: number
) {
  if (points.length < 2) return;
  context.strokeStyle = color;
  context.lineWidth = size;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    context.lineTo(points[index].x, points[index].y);
  }
  context.stroke();
}

function isActionLocked(action: ActionType, outOfEnergy: boolean, starving: boolean) {
  if (starving) return action !== "feed";
  if (outOfEnergy) return actionCostsEnergy(action);
  return false;
}
