import { serveActionBridge } from "./action-transport.js?v=a69bef946a27";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
