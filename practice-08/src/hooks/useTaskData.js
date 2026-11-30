import { useCallback, useEffect, useRef, useState } from 'react';

const INITIAL_SNAPSHOT = { tasks: [], categories: [], meta: { total: 0 } };

export function useTaskData({ api, filters }) {
  const [snapshot, setSnapshot] = useState(INITIAL_SNAPSHOT);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [mutationError, setMutationError] = useState(null);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);

  // Немедленная блокировка и адрес отмены текущей мутации.
  // useState для этого не годится: два синхронных вызова увидели бы старое pending.
  const mutationRef = useRef(null);

  // Примитивы для стабильных зависимостей эффекта: объект filters — новая ссылка каждый рендер.
  const q = filters?.q ?? '';
  const completed = filters?.completed ?? '';
  const priority = filters?.priority ?? '';
  const categoryId = filters?.categoryId ?? '';

  // --- Загрузка. Свой AbortController и active-флаг на каждый запуск ---
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setStatus('loading');
    setError(null);

    async function load() {
      try {
        const result = await api.loadInitialData(
          { q, completed, priority, categoryId },
          { signal: controller.signal }
        );
        if (!active) return;                     // устаревший эффект
        setSnapshot(result);
        setStatus('ready');
      } catch (err) {
        if (!active) return;
        if (controller.signal.aborted) return;   // StrictMode/unmount
        setError(err);
        setStatus('error');
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [api, q, completed, priority, categoryId, revision]);

  // --- Отмена текущей мутации при размонтировании ---
  useEffect(() => () => {
    if (mutationRef.current) {
      mutationRef.current.abort();
      mutationRef.current = null;
    }
  }, []);

  const refresh = useCallback(() => {
    setRevision(r => r + 1);
  }, []);

  // --- Ядро мутации ---
  const mutate = useCallback(async (operation) => {
    if (mutationRef.current) return false;    // синхронная блокировка
    const controller = new AbortController();
    mutationRef.current = controller;

    setPending(true);
    setMutationError(null);

    try {
      await operation(controller.signal);
      if (controller.signal.aborted) return false; // unmount во время операции
      setRevision(r => r + 1);                     // новый GET с актуальными фильтрами
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false; // state не трогаем после unmount
      setMutationError(err);
      return false;
    } finally {
      if (mutationRef.current === controller) {    // только «свой» контроллер
        mutationRef.current = null;
        setPending(false);
      }
    }
  }, []);

  const saveTask = useCallback((id, value) => mutate(signal => (
    id == null
      ? api.createTask(value, { signal })
      : api.updateTask(id, value, { signal })
  )), [api, mutate]);

  const toggleTask = useCallback(task => (
    mutate(signal => api.setTaskCompleted(task.id, !task.completed, { signal }))
  ), [api, mutate]);

  const deleteTask = useCallback(id => (
    mutate(signal => api.deleteTask(id, { signal }))
  ), [api, mutate]);

  const resetData = useCallback(() => (
    mutate(signal => api.resetDemoData({ signal }))
  ), [api, mutate]);

  return {
    snapshot, status, error, mutationError, pending,
    refresh, saveTask, toggleTask, deleteTask, resetData,
  };
}