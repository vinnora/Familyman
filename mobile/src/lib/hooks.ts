import { useFocusEffect } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/**
 * Loads data each time the screen gains focus (so lists update after
 * returning from a form). Changes to `deps` re-trigger the load while focused.
 */
export function useFocusData<T>(load: () => Promise<T>, deps: unknown[], initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  useLayoutEffect(() => {
    loadRef.current = load;
  });

  const run = useCallback(async (isRefresh: boolean) => {
    if (isRefresh) setRefreshing(true);
    try {
      setData(await loadRef.current());
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const key = JSON.stringify(deps);
  useFocusEffect(
    useCallback(() => {
      run(false);
      // `key` is intentional: reload when the caller's deps change.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [run, key]),
  );

  return { data, setData, loading, refreshing, reload: () => run(true) };
}
