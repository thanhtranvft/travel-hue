function isTypingTarget(target) {
  return Boolean(target?.closest?.('input,select,textarea,[contenteditable="true"]'));
}
class CombatInput {
  constructor() {
    this.pendingAttack = false;
  }
  request(event, source) {
    if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return false;
    const accepted = source === "canvas" ? event.button === 2 && (!event.pointerType || event.pointerType === "mouse") : !event.repeat && (event.code === "KeyJ" || event.key?.toLowerCase() === "j");
    if (!accepted) return false;
    this.pendingAttack = true;
    this.requestedAt = Date.now();
    event.preventDefault?.();
    return true;
  }
  consumeAttack() {
    const pending = this.pendingAttack && Date.now() - (this.requestedAt || 0) < 220;
    this.pendingAttack = false;
    return pending;
  }
  reset() {
    this.pendingAttack = false;
  }
}
export {
  CombatInput,
  isTypingTarget
};
