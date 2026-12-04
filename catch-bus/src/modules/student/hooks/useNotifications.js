import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  subscribeBusStudentNotifications,
  subscribeGlobalStudentNotifications,
} from '../services/studentNotificationService';
import { getLocalDateKey } from '../../../utils/formatters';

function getStorageKey(uid) {
  return `catch_bus_read_notifs_${uid}`;
}

function getDismissedKey(uid) {
  return `catch_bus_dismissed_notifs_${uid}`;
}

function loadIdList(key) {
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function useNotifications({ uid, busId, stopId }) {
  const [globalItems, setGlobalItems] = useState([]);
  const [busItems, setBusItems] = useState([]);
  const [readIds, setReadIds] = useState(() =>
    uid ? loadIdList(getStorageKey(uid)) : []
  );
  const [dismissedIds, setDismissedIds] = useState(() =>
    uid ? loadIdList(getDismissedKey(uid)) : []
  );

  const seenIdsRef = useRef(new Set());
  const globalHydratedRef = useRef(false);
  const busHydratedRef = useRef(false);

  useEffect(() => {
    setReadIds(uid ? loadIdList(getStorageKey(uid)) : []);
    setDismissedIds(uid ? loadIdList(getDismissedKey(uid)) : []);
    seenIdsRef.current = new Set();
    globalHydratedRef.current = false;
    busHydratedRef.current = false;
  }, [uid]);

  const notifyNewItems = useCallback((items, isHydratedRef, relevantStopId) => {
    if (!isHydratedRef.current) {
      items.forEach((it) => seenIdsRef.current.add(it.id));
      isHydratedRef.current = true;
      return;
    }

    items.forEach((it) => {
      if (seenIdsRef.current.has(it.id)) return;
      seenIdsRef.current.add(it.id);

      // Skip toast if targeted to a different stop
      if (it.stopId && relevantStopId && it.stopId !== relevantStopId) return;

      toast(`${it.title}: ${it.message}`, {
        id: `notif-${it.id}`,
        icon: it.type === 'EMERGENCY' || it.type === 'CANCELLATION' ? '🚨' : '🚌',
      });
    });
  }, []);

  useEffect(() => {
    if (!uid) return;
    const unsub = subscribeGlobalStudentNotifications(
      (items) => {
        setGlobalItems(items);
        notifyNewItems(items, globalHydratedRef, stopId);
      },
      (err) => console.error('[Global Notifications Error]', err)
    );
    return () => unsub();
  }, [uid, stopId, notifyNewItems]);

  useEffect(() => {
    if (!uid || !busId) {
      setBusItems([]);
      busHydratedRef.current = false;
      return;
    }
    busHydratedRef.current = false;
    const unsub = subscribeBusStudentNotifications(
      busId,
      (items) => {
        setBusItems(items);
        notifyNewItems(items, busHydratedRef, stopId);
      },
      (err) => console.error('[Bus Notifications Error]', err)
    );
    return () => unsub();
  }, [uid, busId, stopId, notifyNewItems]);

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const notifications = useMemo(() => {
    const todayKey = getLocalDateKey(0);
    const combined = [...globalItems, ...busItems].filter((item) => {
      if (dismissedSet.has(item.id)) return false;
      // Daily bus notifications are scoped to today only (yesterday's bus alerts expire automatically)
      if (
        item.scope === 'bus' &&
        item.timestamp &&
        getLocalDateKey(0, Number(item.timestamp)) !== todayKey
      ) {
        return false;
      }
      // Filter out stop-specific notifications addressed solely to other stops
      if (item.stopId && stopId && item.stopId !== stopId) {
        return false;
      }
      return true;
    });
    combined.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return combined;
  }, [globalItems, busItems, stopId, dismissedSet]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  const markAsRead = useCallback(
    (notificationId) => {
      if (!uid || !notificationId) return;
      setReadIds((prev) => {
        if (prev.includes(notificationId)) return prev;
        const next = [...prev, notificationId].slice(-200);
        try {
          localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [uid]
  );

  const markAllRead = useCallback(() => {
    if (!uid) return;
    const allIds = notifications.map((n) => n.id).slice(-200);
    setReadIds(allIds);
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(allIds));
    } catch {
      // ignore storage quota errors
    }
  }, [uid, notifications]);

  const dismissNotification = useCallback(
    (notificationId) => {
      if (!uid || !notificationId) return;
      setDismissedIds((prev) => {
        if (prev.includes(notificationId)) return prev;
        const next = [...prev, notificationId].slice(-300);
        try {
          localStorage.setItem(getDismissedKey(uid), JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [uid]
  );

  const clearReadNotifications = useCallback(() => {
    if (!uid) return;
    const readInFeed = notifications.filter((n) => readSet.has(n.id)).map((n) => n.id);
    if (readInFeed.length === 0) return;
    setDismissedIds((prev) => {
      const merged = Array.from(new Set([...prev, ...readInFeed])).slice(-300);
      try {
        localStorage.setItem(getDismissedKey(uid), JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, [uid, notifications, readSet]);

  return {
    notifications,
    readSet,
    unreadCount,
    markAsRead,
    markAllRead,
    dismissNotification,
    clearReadNotifications,
  };
}

