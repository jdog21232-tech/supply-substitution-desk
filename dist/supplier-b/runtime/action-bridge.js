import { serveActionBridge } from "./action-transport.js?v=949949f71eee";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
