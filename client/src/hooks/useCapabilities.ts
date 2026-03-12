import { useState, useCallback } from 'react';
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

  const detect = useCallback(async () => {
    setIsDetecting(true);
    setError(null);
    try {
      const caps = await detectCapabilities();
      setCapabilities(caps);
      return caps;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Capability detection failed';
      setError(message);
      throw err;
    } finally {
      setIsDetecting(false);
    }
  }, []);

  return { capabilities, isDetecting, error, detect };
}
