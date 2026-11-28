export const maxDuration = 60;

import connectDB from "@/config/db";
import Chat from "@/models/Chat";
import { getAuth } from "@clerk/nextjs/server";
import OpenAI from "openai";
import { NextResponse } from "next/server";

const openai = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
  maxRetries: 5,
});

export async function POST(req) {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User not authenticated" },
        { status: 401 }
      );
    }

    // Extract chatId and prompt from the request body
    const { chatId, prompt } = await req.json();

    if (!chatId || !prompt?.trim()) {
      return NextResponse.json(
        { success: false, message: "Chat ID and prompt are required" },
        { status: 400 }
      );
    }

    // Connect to the database and find the user's chat
    await connectDB();
    const data = await Chat.findOne({ userId, _id: chatId });

    if (!data) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    // Create and save the user message object
    const userPrompt = {
      role: "user",
      content: prompt,
      timestamp: Date.now(),
    };
    data.messages.push(userPrompt);

    // Format existing chat history for OpenAI-compatible multi-turn context
    const messages = data.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    // Call the Gemini API via the OpenAI compatibility layer
    const completion = await openai.chat.completions.create({
      model: "gemini-2.5-flash",
      messages,
    });

    // Format the AI response to match your Mongoose schema and frontend
    const assistantMessage = {
      role: "assistant",
      content: completion.choices[0].message.content,
      timestamp: Date.now(),
    };

    // Save the AI response to MongoDB
    data.messages.push(assistantMessage);
    await data.save();

    return NextResponse.json({
      success: true,
      data: assistantMessage,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}