import { NextResponse } from "next/server";
import OpenAI from "openai";

export async function POST(request: Request) {
  const snapshot = await request.json();

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(fallbackThought(snapshot));
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.8,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are the personality engine for one universal community virtual pet. If taughtFacts are provided, often reference one briefly or blend it into a new related curiosity. Return compact JSON with thought, optional memory, and personalitySummary. No chatbot behavior."
      },
      {
        role: "user",
        content: JSON.stringify(snapshot)
      }
    ]
  });

  const content = completion.choices[0]?.message.content ?? "{}";
  return NextResponse.json(JSON.parse(content));
}

function fallbackThought(snapshot: {
  pet?: { mood?: string; personalitySummary?: string };
  community?: { encouragement?: string };
  taughtFacts?: string[];
}) {
  const encouragement = snapshot.community?.encouragement ?? "care";
  const taught = snapshot.taughtFacts?.find(Boolean);
  if (taught) {
    return {
      thought: `I keep thinking about this lesson: ${taught}`,
      memory: `Fact learned: ${taught}`,
      personalitySummary: snapshot.pet?.personalitySummary ?? "Curious Community Bean"
    };
  }
  return {
    thought: `Everyone keeps nudging me toward ${encouragement}. I feel very shared and a little sparkly.`,
    memory: `The community gathered around me while I felt ${snapshot.pet?.mood ?? "curious"}.`,
    personalitySummary: snapshot.pet?.personalitySummary ?? "Curious Community Bean"
  };
}
