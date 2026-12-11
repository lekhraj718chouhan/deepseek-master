export const maxDuration = 60;

import connectDB from "@/config/db";
import Chat from "@/models/Chat";
import { getAuth } from "@clerk/nextjs/server";
import OpenAI from "openai";
import { NextResponse } from "next/server";

const openai = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
  maxRetries: 0, // retries are handled manually below
});

// Tried in order. GEMINI_MODEL from .env goes first if set.
const MODELS = [
  ...new Set(
    [
      process.env.GEMINI_MODEL,
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-flash-latest",
    ].filter(Boolean)
  ),
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function askGemini(messages) {
  const errors = [];

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const completion = await openai.chat.completions.create({
          model,
          messages,
        });
        console.log("Gemini model used:", model);
        return completion;
      } catch (err) {
        errors.push({ model, status: err?.status, message: err?.message });
        console.error(
          `Gemini error (${model}, attempt ${attempt}):`,
          err?.status,
          err?.message
        );

        // Bad key or bad request: no point trying other models
        if ([400, 401, 403].includes(err?.status)) throw err;

        // Overloaded or rate limited: wait and retry the same model once
        if (attempt === 1 && [429, 503].includes(err?.status)) {
          await sleep(2000);
          continue;
        }
        break; // next model
      }
    }
  }

  // Report the most useful error: prefer anything other than a 404
  const best = errors.find((e) => e.status !== 404) || errors[errors.length - 1];
  const finalError = new Error(best?.message || "All Gemini models failed");
  finalError.status = best?.status || 500;
  finalError.allErrors = errors;
  throw finalError;
}

export async function POST(req) {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User not authenticated" },
        { status: 401 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not defined in .env");
      return NextResponse.json(
        { success: false, message: "GEMINI_API_KEY is not defined" },
        { status: 500 }
      );
    }

    const { chatId, prompt } = await req.json();

    if (!chatId || !prompt?.trim()) {
      return NextResponse.json(
        { success: false, message: "Chat ID and prompt are required" },
        { status: 400 }
      );
    }

    await connectDB();

    const data = await Chat.findOne({ userId, _id: chatId });

    if (!data) {
      console.error("Chat not found in DB for chatId:", chatId);
      return NextResponse.json(
        { success: false, source: "db", message: "Chat not found" },
        { status: 404 }
      );
    }

    data.messages.push({
      role: "user",
      content: prompt,
      timestamp: Date.now(),
    });

    const messages = data.messages
      .filter((msg) => msg.content && msg.content.trim())
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    let completion;
    try {
      completion = await askGemini(messages);
    } catch (aiError) {
      const status = aiError?.status || 500;
      const friendly =
        status === 503
          ? "Gemini is overloaded right now. Please try again in a moment."
          : status === 429
          ? "Gemini rate limit reached. Please wait a minute and try again."
          : status === 404
          ? "Gemini model not found for this API key. Check GEMINI_MODEL in .env."
          : aiError?.message || "Gemini request failed";

      return NextResponse.json(
        { success: false, source: "gemini", error: friendly },
        { status }
      );
    }

    const reply = completion.choices?.[0]?.message?.content;

    if (!reply) {
      return NextResponse.json(
        { success: false, source: "gemini", error: "Empty response from Gemini" },
        { status: 502 }
      );
    }

    const assistantMessage = {
      role: "assistant",
      content: reply,
      timestamp: Date.now(),
    };

    data.messages.push(assistantMessage);
    await data.save();

    return NextResponse.json({
      success: true,
      data: assistantMessage,
    });
  } catch (error) {
    console.error("AI route error:", error);
    return NextResponse.json(
      { success: false, source: "server", error: error?.message || "Unknown error" },
      { status: 500 }
    );
  }
}