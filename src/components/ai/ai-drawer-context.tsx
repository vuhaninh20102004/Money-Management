"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

interface AiDrawerContextValue {
  isOpen: boolean;
  initialPrompt: string | null;
  openDrawer: (prompt?: string) => void;
  closeDrawer: () => void;
  setIsOpen: (open: boolean) => void;
  clearInitialPrompt: () => void;
}

const AiDrawerContext = createContext<AiDrawerContextValue | null>(null);

export function AiDrawerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const openDrawer = (prompt?: string) => {
    if (prompt) {
      setInitialPrompt(prompt);
    }
    setIsOpen(true);
  };

  const closeDrawer = () => {
    setIsOpen(false);
  };

  const clearInitialPrompt = () => {
    setInitialPrompt(null);
  };

  return (
    <AiDrawerContext.Provider
      value={{
        isOpen,
        initialPrompt,
        openDrawer,
        closeDrawer,
        setIsOpen,
        clearInitialPrompt,
      }}
    >
      {children}
    </AiDrawerContext.Provider>
  );
}

export function useAiDrawer() {
  const ctx = useContext(AiDrawerContext);
  if (!ctx) {
    throw new Error("useAiDrawer must be used inside AiDrawerProvider");
  }
  return ctx;
}
