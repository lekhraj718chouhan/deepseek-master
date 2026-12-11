
import connectDB from "@/config/db";
import Chat from "@/models/Chat";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function POST(req) {
  try {
    // 1. Authenticate user using Clerk
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: "User not authenticated",
        },
        { status: 401 }
      );
    }

    // 2. Connect to MongoDB
    await connectDB();

    // 3. Prepare chat data
    const chatData = {
      userId,
      name: "New Chat",
      messages: [],
    };

    // 4. Create chat in MongoDB
    const newChat = await Chat.create(chatData);

    // 5. Return successful response
    return NextResponse.json(
      {
        success: true,
        message: "Chat created successfully",
        data: newChat,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("CREATE CHAT API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Internal Server Error",
      },
      { status: 500 }
    );
  }
}
