"use client";
import { useAuth, useUser } from "@clerk/nextjs";
import axios from "axios";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import toast from "react-hot-toast";

export const AppContext = createContext(null);

export const useAppContext = () => {
  return useContext(AppContext);
};

export const AppContextProvider = ({ children }) => {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();

  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);

  const createNewChat = useCallback(async () => {
    try {
      if (!user) return null;

      const token = await getToken();
      if (!token) return null;

      const { data } = await axios.post(
        "/api/chat/create",
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (data.success) {
        return data.data;
      }

      toast.error(data.message || "Failed to create chat");
      return null;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return null;
    }
  }, [user, getToken]);

  const fetchUsersChats = useCallback(async () => {
    try {
      if (!user) return;

      const token = await getToken();
      if (!token) return;

      const { data } = await axios.get("/api/chat/get", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!data.success) {
        toast.error(data.message || "Failed to load chats");
        return;
      }

      const sortedChats = [...(data.data || [])].sort(
        (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
      );

      if (sortedChats.length === 0) {
        const createdChat = await createNewChat();
        if (createdChat) {
          setChats([createdChat]);
          setSelectedChat(createdChat);
        }
        return;
      }

      setChats(sortedChats);
      setSelectedChat((prev) =>
        prev
          ? sortedChats.find((chat) => chat._id === prev._id) || sortedChats[0]
          : sortedChats[0]
      );
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  }, [user, getToken, createNewChat]);

  const handleCreateNewChat = useCallback(async () => {
    const createdChat = await createNewChat();
    if (createdChat) {
      await fetchUsersChats();
      setSelectedChat(createdChat);
    }
    return createdChat;
  }, [createNewChat, fetchUsersChats]);

  useEffect(() => {
    if (!isLoaded || !user) return;

    let cancelled = false;

    Promise.resolve().then(async () => {
      if (!cancelled) {
        await fetchUsersChats();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, user, fetchUsersChats]);

  // Derive empty state when signed out instead of calling setState in useEffect
  const effectiveChats = useMemo(() => (user ? chats : []), [user, chats]);
  const effectiveSelectedChat = useMemo(
    () => (user ? selectedChat : null),
    [user, selectedChat]
  );

  const value = useMemo(
    () => ({
      user,
      chats: effectiveChats,
      setChats,
      selectedChat: effectiveSelectedChat,
      setSelectedChat,
      fetchUsersChats,
      createNewChat: handleCreateNewChat,
    }),
    [
      user,
      effectiveChats,
      effectiveSelectedChat,
      fetchUsersChats,
      handleCreateNewChat,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};