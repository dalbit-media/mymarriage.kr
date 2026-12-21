export const sessionChangeKey="na-ui-gyeol-session-changed";
export const localSessionChangeEvent="na-ui-gyeol:session-changed";

export function broadcastSessionChange(){
  try{localStorage.setItem(sessionChangeKey,`${Date.now()}-${Math.random()}`);}
  catch(error){console.warn("Could not notify other tabs of the session change",error);}
}

export function announceSessionChange(){
  broadcastSessionChange();
  window.dispatchEvent(new Event(localSessionChangeEvent));
}
