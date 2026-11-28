import connectDB from "@/config/db";
import Chat from "@/models/Chat";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function POST(req) {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User not authenticated" },
        { status: 401 }
      );
    }

    const { chatId, name } = await req.json();

    if (!chatId || !name?.trim()) {
      return NextResponse.json(
        { success: false, message: "Chat ID and name are required" },
        { status: 400 }
      );
    }

    // Connect to the database and update the chat name
    await connectDB();
    const updatedChat = await Chat.findOneAndUpdate(
      { _id: chatId, userId },
      { name: name.trim() },
      { new: true }
    );

    if (!updatedChat) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Chat renamed",
      data: updatedChat,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}