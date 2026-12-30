'use strict';
// Memory handed back at once instead of at the browser's next big clean-up, which a phone may not live to see. ArrayBuffer.transfer(0) does it only for
// arrays made here: the pixels of getImageData and ImageData, and decoded sound, stay until the clean-up all the same. A buffer posted to a closed
// message port is gone for all of them. Takes buffers, typed arrays or ImageData; what is given back must not be used again.
(() => {
  let port = null;
  window.giveBack = (...list) => {
    if (!port) { const c = new MessageChannel(); c.port2.close(); port = c.port1; }
    for (const a of list) { const b = a?.data?.buffer || a?.buffer || a; if (b instanceof ArrayBuffer && b.byteLength) try { port.postMessage(b, [b]); } catch { /* it goes in its own time */ } }
  };
})();
