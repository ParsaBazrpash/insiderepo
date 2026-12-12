export function logEvent(name: string, detail: Record<string, unknown> = {}) {
  console.info(JSON.stringify({ name, at: Date.now(), ...detail }));
}
