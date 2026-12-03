import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';

export function useSocket(handlers = {}) {
  const { token, user } = useAuth();
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!token || !user) return;

    const socket = io({
      auth: { token },
      withCredentials: true,
    });

    const eventNames = [
      'order:new',
      'order:ready',
      'order:status',
      'table:status',
      'menu:availability',
    ];

    for (const eventName of eventNames) {
      socket.on(eventName, (payload) => {
        handlersRef.current[eventName]?.(payload, socket);
      });
    }

    return () => {
      socket.disconnect();
    };
  }, [token, user?.id]);
}

