/** Tiny event bus so the on-screen keyboard can drive the algebra input. */
export type MathInputEvent = 'insert' | 'backspace' | 'submit' | 'move-left' | 'move-right';

const bus = new EventTarget();

export function emitMathInput(event: MathInputEvent, detail?: string): void {
  bus.dispatchEvent(new CustomEvent(event, { detail }));
}

export function onMathInput(
  event: MathInputEvent,
  handler: (detail?: string) => void,
): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<string>).detail);
  bus.addEventListener(event, listener);
  return () => bus.removeEventListener(event, listener);
}
