// 페이지 스크립트보다 먼저 돌며, 클릭에 반응하는 요소를 기록합니다.
(() => {
  const clicks = new WeakSet();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (/^(click|mousedown|mouseup|pointerdown|pointerup)$/.test(type) && this instanceof Element) clicks.add(this);
    return add.call(this, type, ...rest);
  };
  Object.defineProperty(window, "__clicks", { value: clicks });
})();
