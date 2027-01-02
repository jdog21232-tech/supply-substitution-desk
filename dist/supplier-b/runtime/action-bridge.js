import { serveActionBridge } from "./action-transport.js?v=73c1146038ba";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
