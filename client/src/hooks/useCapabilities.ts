import { useState, useCallback, useRef } from 'react';
import { detectCapabilities } from '../analysis/capability-detector';
import type { DeviceCapabilities } from '../analysis/types';

interface UseCapabilitiesReturn {
  capabilities: DeviceCapabilities | null;
  isDetecting: boolean;
  error: string | null;
  detect: () => Promise<DeviceCapabilities>;
}

export function useCapabilities(): UseCapabilitiesReturn {
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestRequestIdRef = useRef(0);

  const detect = useCallback(async () => {
    const requestId = ++latestRequestIdRef.current;
    setIsDetecting(true);
    setError(null);
    try {
      const caps = await detectCapabilities();
      if (requestId !== latestRequestIdRef.current) {
        return caps;
      }
      setCapabilities(caps);
      return caps;
    } catch (err) {
      if (requestId === latestRequestIdRef.current) {
        const message = err instanceof Error ? err.message : 'Capability detection failed';
        setError(message);
      }
      throw err;
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setIsDetecting(false);
      }
    }
  }, []);

  return { capabilities, isDetecting, error, detect };
}
