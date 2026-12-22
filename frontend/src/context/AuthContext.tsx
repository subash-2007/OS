import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiClient, tokenStorage } from '../api/client';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  socket: Socket | null;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);

  const connectSocket = useCallback((accessToken: string) => {
    const socketUrl = import.meta.env.VITE_API_URL
      ? String(import.meta.env.VITE_API_URL).replace(/\/$/, '')
      : '/';
    const newSocket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    setSocket(newSocket);
    return newSocket;
  }, []);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccess();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await apiClient.get<{ success: boolean; data: User }>('/auth/me');
      setUser(data.data);
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = tokenStorage.getAccess();
    let activeSocket: Socket | null = null;
    if (token) {
      activeSocket = connectSocket(token);
    }
    void refreshUser();

    return () => {
      activeSocket?.disconnect();
    };
  }, [connectSocket, refreshUser]);

  const login = async (email: string, password: string): Promise<User> => {
    const { data } = await apiClient.post<{
      success: boolean;
      data: { user: User; accessToken: string; refreshToken: string };
    }>('/auth/login', { email, password });

    tokenStorage.setTokens(data.data.accessToken, data.data.refreshToken);
    setUser(data.data.user);
    socket?.disconnect();
    connectSocket(data.data.accessToken);
    return data.data.user;
  };

  const logout = async () => {
    try {
      const refreshToken = tokenStorage.getRefresh();
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // Ignore network errors during logout
    } finally {
      tokenStorage.clear();
      socket?.disconnect();
      setSocket(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, socket, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
