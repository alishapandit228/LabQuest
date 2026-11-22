import { useCallback, useEffect, useRef, useState } from "react";
import { changedSnapshots } from "./logic";

export default function useLocalIntegrity(drafts) {
  const latest = useRef(drafts);
  const previous = useRef(drafts);
  const [snapshots, setSnapshots] = useState([]);
  const [pasteEvents, setPasteEvents] = useState([]);
  useEffect(() => {
    latest.current = drafts;
  }, [drafts]);
  useEffect(() => {
    const timer = setInterval(() => {
      const result = changedSnapshots(
        previous.current,
        latest.current,
        [],
        new Date().toISOString(),
      );
      previous.current = result.previous;
      if (result.snapshots.length)
        setSnapshots((current) => [...current, ...result.snapshots].slice(-10));
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const recordPaste = useCallback((metadata) => {
    setPasteEvents((current) => [...current, metadata].slice(-20));
  }, []);
  const restore = useCallback((savedSnapshots, savedEvents, initialDrafts) => {
    previous.current = initialDrafts;
    latest.current = initialDrafts;
    setSnapshots(savedSnapshots.slice(-10));
    setPasteEvents(savedEvents.slice(-20));
  }, []);
  return { snapshots, pasteEvents, recordPaste, restore };
}
