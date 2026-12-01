import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { put } from '../../lib/api.js';

/** Strip editor-only keys (starting with _) before sending a config to the server. */
export function cleanConfig(config) {
  return JSON.parse(JSON.stringify(config, (k, v) => (k.startsWith('_') ? undefined : v)));
}

export function useSaveConfig() {
  const { setConfig, toast } = useApp();
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const save = async (config, message = 'Saved') => {
    setSaving(true);
    setError(null);
    try {
      const r = await put('/config', { config: cleanConfig(config) });
      setConfig(r.config, r.workspace);
      toast(message);
      return r.config;
    } catch (e) {
      setError(e);
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { save, error, setError, saving };
}
