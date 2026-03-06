import { useState, useCallback } from 'react';

const MAX_HISTORY = 50;

export function useUndoRedo<T>(initial: T) {
    const [past, setPast] = useState<T[]>([]);
    const [present, setPresent] = useState<T>(initial);
    const [future, setFuture] = useState<T[]>([]);

    const setState = useCallback((newState: T | ((prev: T) => T)) => {
        setPresent((prev) => {
            const next = typeof newState === 'function'
                ? (newState as (prev: T) => T)(prev)
                : newState;
            setPast((p) => [...p.slice(-MAX_HISTORY + 1), prev]);
            setFuture([]);
            return next;
        });
    }, []);

    const undo = useCallback(() => {
        if (past.length === 0) return;
        setPast((p) => {
            const previous = p[p.length - 1];
            const newPast = p.slice(0, -1);
            setPresent((curr) => {
                setFuture((f) => [curr, ...f]);
                return previous;
            });
            return newPast;
        });
    }, [past.length]);

    const redo = useCallback(() => {
        if (future.length === 0) return;
        setFuture((f) => {
            const next = f[0];
            const newFuture = f.slice(1);
            setPresent((curr) => {
                setPast((p) => [...p, curr]);
                return next;
            });
            return newFuture;
        });
    }, [future.length]);

    const reset = useCallback((newState: T) => {
        setPast([]);
        setFuture([]);
        setPresent(newState);
    }, []);

    return {
        state: present,
        setState,
        undo,
        redo,
        reset,
        canUndo: past.length > 0,
        canRedo: future.length > 0,
    };
}
