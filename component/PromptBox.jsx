"use client";
import { assets } from "@/assets/assets";
import { useAppContext } from "@/context/AppContext";
import axios from "axios";
import Image from "next/image";
import React, { useState } from "react";
import toast from "react-hot-toast";

const PromptBox = ({ setIsLoading, isLoading }) => {
  const [prompt, setPrompt] = useState("");
  const { user, setChats, selectedChat, setSelectedChat } = useAppContext();

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrompt(e);
    }
  };

  const sendPrompt = async (e) => {
    e.preventDefault();

    const promptCopy = prompt;
    let userPrompt = null;

    try {
      if (!user) return toast.error("Login to send message");
      if (isLoading) return toast.error("Wait for the previous prompt response");
      if (!promptCopy.trim()) return;
      if (!selectedChat?._id) {
        return toast.error("No chat selected. Click New Chat first.");
      }

      setIsLoading(true);
      setPrompt("");

      userPrompt = {
        role: "user",
        content: promptCopy,
        timestamp: Date.now(),
      };

      // Optimistically add the user message
      setChats((prevChats) =>
        prevChats.map((chat) =>
          chat._id === selectedChat._id
            ? { ...chat, messages: [...chat.messages, userPrompt] }
            : chat
        )
      );

      setSelectedChat((prev) => ({
        ...prev,
        messages: [...prev.messages, userPrompt],
      }));

      console.log("Sending chatId:", selectedChat._id);

      // Send prompt to the Gemini AI route
      const { data } = await axios.post("/api/chat/ai", {
        chatId: selectedChat._id,
        prompt: promptCopy,
      });

      if (data.success) {
        setChats((prevChats) =>
          prevChats.map((chat) =>
            chat._id === selectedChat._id
              ? { ...chat, messages: [...chat.messages, data.data] }
              : chat
          )
        );

        const message = data.data.content;
        const messageTokens = message.split(" ");
        const assistantMessage = {
          role: "assistant",
          content: "",
          timestamp: Date.now(),
        };

        // Add an empty assistant message placeholder first
        setSelectedChat((prev) => ({
          ...prev,
          messages: [...prev.messages, assistantMessage],
        }));

        // Word-by-word typing effect
        for (let i = 0; i < messageTokens.length; i++) {
          setTimeout(() => {
            const partial = {
              ...assistantMessage,
              content: messageTokens.slice(0, i + 1).join(" "),
            };
            setSelectedChat((prev) => ({
              ...prev,
              messages: [...prev.messages.slice(0, -1), partial],
            }));
          }, i * 100);
        }
      } else {
        throw new Error(data.error || data.message || "Request failed");
      }
    } catch (error) {
      const serverMessage =
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message;

      console.error("Send error:", error.response?.data || error.message);
      toast.error(serverMessage);
      setPrompt(promptCopy);

      // Remove the optimistic user message since it was not saved
      if (userPrompt && selectedChat?._id) {
        const isSame = (m) => m.timestamp === userPrompt.timestamp;

        setChats((prevChats) =>
          prevChats.map((chat) =>
            chat._id === selectedChat._id
              ? { ...chat, messages: chat.messages.filter((m) => !isSame(m)) }
              : chat
          )
        );

        setSelectedChat((prev) =>
          prev
            ? { ...prev, messages: prev.messages.filter((m) => !isSame(m)) }
            : prev
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form
      onSubmit={sendPrompt}
      className={`w-full ${
        selectedChat?.messages?.length > 0 ? "max-w-3xl" : "max-w-2xl"
      } bg-[#404045] p-4 rounded-3xl mt-4 transition-all`}
    >
      <textarea
        onKeyDown={handleKeyDown}
        className="outline-none w-full resize-none overflow-hidden wrap-break-word bg-transparent text-white"
        rows={2}
        placeholder="Message DeepSeek"
        required
        onChange={(e) => setPrompt(e.target.value)}
        value={prompt}
      />

      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          <p className="flex items-center gap-2 text-xs border border-gray-300/20 px-2 py-1 rounded-full cursor-pointer hover:bg-gray-500/20 transition">
            <Image width={20} height={20} src={assets.deepthink_icon} alt="icon" />
            <span className="text-white">DeepThink (R1)</span>
          </p>
          <p className="flex items-center gap-2 text-xs border border-gray-300/20 px-2 py-1 rounded-full cursor-pointer hover:bg-gray-500/20 transition">
            <Image width={20} height={20} src={assets.search_icon} alt="icon" />
            <span className="text-white">Search</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Image
            width={16}
            height={16}
            className="cursor-pointer"
            src={assets.pin_icon}
            alt="pin"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || isLoading}
            className={`${
              prompt ? "bg-primary" : "bg-[#71717a]"
            } rounded-full p-2 cursor-pointer`}
          >
            <Image
              width={14}
              height={14}
              src={prompt ? assets.arrow_icon : assets.arrow_icon_dull}
              alt="send"
            />
          </button>
        </div>
      </div>
    </form>
  );
};

export default PromptBox;