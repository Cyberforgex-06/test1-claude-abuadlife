// Device checks used to choose between the 3D campus and the 2D map (lite mode).
export function supports3D(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function isLowPower(): boolean {
  const mem = (navigator as any).deviceMemory as number | undefined;
  return (navigator.hardwareConcurrency ?? 4) <= 2 || (mem !== undefined && mem <= 2);
}
